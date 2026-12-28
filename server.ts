import 'dotenv/config';
import crypto from 'crypto';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { and, count, desc, eq, inArray, sql } from 'drizzle-orm';
import QRCode from 'qrcode';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  interests,
  learningJourneys,
  mainAdmins,
  notifications,
  opportunities,
  publicInquiries,
  resources,
  schoolAssignments,
  schools,
  schoolVisits,
  studentInterests,
  students,
  teamMembers,
} from './src/db/schema.ts';
import {
  createNotification,
  createStudentRecord,
  generateUniqueSchoolCode,
  getAllInterestsWithCounts,
  getDashboardOverview,
  getModulesOverviewData,
  getPublicInterests,
  getSchoolProfileDetail,
  getStudentDetail,
  listSchools,
  listStudents,
  logAudit,
} from './src/db/queries.ts';
import { ensureSeeded } from './src/db/seed.ts';
import {
  requireAuth,
  requireMainAdmin,
  requireRoles,
  type AuthRequest,
} from './src/middleware/auth.ts';
import { safeEqualString, signAdminToken } from './src/lib/adminToken.ts';
import {
  extractGroundedSources,
  getGeminiClient,
  safeHttpUrl,
  safeJsonFromText,
  type GroundedSource,
} from './src/lib/gemini.ts';
import { ownerRouter } from './src/server/ownerRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// Strict caps: central admins + max 3 school admins per visited school
const MAX_MAIN_ADMINS = 5;
const MAX_SCHOOL_ADMINS_PER_SCHOOL = 3;
const MAIN_ADMIN_ROLES = ['super_admin'] as const;
const SCHOOL_ADMIN_ROLES = ['super_admin', 'school_coordinator'] as const;

// In-memory HMAC secret for short-lived Student Portal session tokens
const STUDENT_SESSION_SECRET =
  process.env['STUDENT_SESSION_SECRET']?.trim() || crypto.randomBytes(32).toString('hex');

function signStudentToken(studentId: number, studentCode: string): string {
  const payload = Buffer.from(
    JSON.stringify({ sid: studentId, code: studentCode, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', STUDENT_SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyStudentToken(token: string): { sid: number; code: string } | null {
  try {
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return null;
    const expected = crypto
      .createHmac('sha256', STUDENT_SESSION_SECRET)
      .update(payload)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!decoded?.sid || typeof decoded.exp !== 'number' || decoded.exp < Date.now()) {
      return null;
    }
    return { sid: Number(decoded.sid), code: String(decoded.code) };
  } catch {
    return null;
  }
}

interface StudentAuthRequest extends Request {
  studentSession?: { sid: number; code: string };
}

function requireStudentAuth(req: StudentAuthRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Please sign in with your Student ID to continue.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const session = verifyStudentToken(token);
  if (!session) {
    res.status(401).json({ error: 'Your session expired. Please sign in again.' });
    return;
  }
  req.studentSession = session;
  next();
}

function csvCell(value: unknown): string {
  const str = String(value ?? '').replace(/\r?\n/g, ' ');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

// Separate ARVORA Owner Portal API (Supabase-backed; completely independent of Cloud SQL)
app.use('/api/owner', ownerRouter);

// Lazily seed anonymized sample data on first API call
app.use('/api', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    await ensureSeeded();
    next();
  } catch (err) {
    console.error('Lazy seed error:', err);
    res.status(503).json({ error: 'Database is warming up. Please refresh in a moment.' });
  }
});

// Helper returning a safe, strictly scoped student profile (never exposing counts or other learners)
async function buildStudentPortalPayload(studentId: number) {
  const [st] = await db
    .select({
      id: students.id,
      studentCode: students.studentCode,
      fullName: students.fullName,
      email: students.email,
      grade: students.grade,
      primaryInterestId: students.primaryInterestId,
      primaryInterestName: interests.name,
      enjoymentNote: students.enjoymentNote,
      exploreNote: students.exploreNote,
      aspirations: students.aspirations,
      journeyStage: students.journeyStage,
      schoolName: schools.name,
      schoolCityVillage: schools.cityVillage,
      schoolDistrict: schools.district,
      schoolState: schools.state,
    })
    .from(students)
    .innerJoin(schools, eq(students.schoolId, schools.id))
    .leftJoin(interests, eq(students.primaryInterestId, interests.id))
    .where(eq(students.id, studentId))
    .limit(1);

  if (!st) return null;

  const selectedRows = await db
    .select({
      interestId: studentInterests.interestId,
      isPrimary: studentInterests.isPrimary,
      name: interests.name,
      slug: interests.slug,
    })
    .from(studentInterests)
    .innerJoin(interests, eq(studentInterests.interestId, interests.id))
    .where(eq(studentInterests.studentId, studentId));

  return {
    id: st.id,
    studentCode: st.studentCode,
    fullName: st.fullName,
    email: st.email ?? '',
    grade: st.grade,
    schoolName: st.schoolName,
    schoolCityVillage: st.schoolCityVillage,
    schoolDistrict: st.schoolDistrict,
    schoolState: st.schoolState,
    primaryInterestId: st.primaryInterestId,
    primaryInterestName: st.primaryInterestName ?? 'Exploring',
    interestIds: selectedRows.map((r) => r.interestId),
    selectedInterestNames: selectedRows.map((r) => r.name),
    selectedInterestSlugs: selectedRows.map((r) => r.slug),
    enjoymentNote: st.enjoymentNote,
    exploreNote: st.exploreNote,
    aspirations: st.aspirations,
    journeyStage: st.journeyStage,
  };
}

// =====================================================================
// PUBLIC DISCOVERY & WELCOME ENDPOINTS (Non-PII)
// =====================================================================

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'ARVORA.20' });
});

app.get('/api/public/interests', async (_req, res) => {
  try {
    const items = await getPublicInterests();
    res.json({ interests: items });
  } catch (err) {
    console.error('Error fetching public interests:', err);
    res.status(500).json({ error: 'Unable to load interest categories.' });
  }
});

// Minimal school names ONLY for student registration dropdown (no counts, no contact info)
app.get('/api/public/schools-list', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: schools.id,
        schoolCode: schools.schoolCode,
        name: schools.name,
        cityVillage: schools.cityVillage,
        district: schools.district,
        state: schools.state,
      })
      .from(schools)
      .orderBy(schools.district, schools.name);
    res.json({ schools: rows });
  } catch (err) {
    console.error('Error fetching schools list:', err);
    res.status(500).json({ error: 'Unable to load school list.' });
  }
});

// Contact directory for the 5 Main Admins ONLY (strictly capped at 5)
app.get('/api/public/admins', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: teamMembers.id,
        fullName: teamMembers.fullName,
        email: teamMembers.email,
        assignedRegion: teamMembers.assignedRegion,
      })
      .from(teamMembers)
      .where(and(eq(teamMembers.role, 'super_admin'), eq(teamMembers.status, 'Active')))
      .orderBy(teamMembers.id)
      .limit(MAX_MAIN_ADMINS);
    res.json({ admins: rows });
  } catch (err) {
    console.error('Error fetching 5 main admins:', err);
    res.status(500).json({ error: 'Unable to load admin contact list.' });
  }
});

// Student-safe verified opportunities
app.get('/api/public/opportunities', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: opportunities.id,
        name: opportunities.name,
        category: opportunities.category,
        description: opportunities.description,
        interestId: opportunities.interestId,
        interestName: interests.name,
        eligibility: opportunities.eligibility,
        ageRequirement: opportunities.ageRequirement,
        location: opportunities.location,
        deadline: opportunities.deadline,
      })
      .from(opportunities)
      .leftJoin(interests, eq(opportunities.interestId, interests.id))
      .where(eq(opportunities.isVerified, true))
      .orderBy(desc(opportunities.createdAt));
    res.json({ opportunities: rows });
  } catch (err) {
    console.error('Error fetching opportunities:', err);
    res.status(500).json({ error: 'Unable to load opportunities.' });
  }
});

// Student-safe pathway starter guides
app.get('/api/public/resources', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: resources.id,
        title: resources.title,
        description: resources.description,
        interestId: resources.interestId,
        interestName: interests.name,
        gradeRange: resources.gradeRange,
        difficultyLevel: resources.difficultyLevel,
        language: resources.language,
        resourceType: resources.resourceType,
        instructions: resources.instructions,
      })
      .from(resources)
      .leftJoin(interests, eq(resources.interestId, interests.id))
      .where(eq(resources.isActive, true))
      .orderBy(resources.id);
    res.json({ resources: rows });
  } catch (err) {
    console.error('Error fetching resources:', err);
    res.status(500).json({ error: 'Unable to load learning guides.' });
  }
});

// Student Registration from Welcome screen (creates real DB record with Email + returns scoped student session)
const welcomeStudentSignupSchema = z.object({
  fullName: z.string().trim().min(2, 'Please write your name.').max(120),
  email: z.string().trim().email('Please enter a valid email address.').max(160),
  schoolId: z.coerce.number().int().positive('Please pick your school.'),
  grade: z.coerce.number().int().min(5).max(9),
  primaryInterestId: z.coerce.number().int().positive().nullable().optional(),
  enjoymentNote: z.string().trim().max(400).optional(),
  guardianName: z.string().trim().max(120).optional(),
  consentGranted: z.boolean().refine((v) => v === true, {
    message: 'Please ask a parent or teacher to tick permission.',
  }),
});

app.post('/api/public/student-signup', async (req, res) => {
  try {
    const parsed = welcomeStudentSignupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Please check your registration details.',
      });
      return;
    }

    const [school] = await db
      .select({ id: schools.id, name: schools.name })
      .from(schools)
      .where(eq(schools.id, parsed.data.schoolId))
      .limit(1);

    if (!school) {
      res.status(404).json({ error: 'Selected school was not found.' });
      return;
    }

    const created = await createStudentRecord({
      schoolId: school.id,
      fullName: parsed.data.fullName,
      email: parsed.data.email,
      grade: parsed.data.grade,
      primaryInterestId: parsed.data.primaryInterestId,
      enjoymentNote: parsed.data.enjoymentNote,
      guardianName: parsed.data.guardianName,
      consentGranted: parsed.data.consentGranted,
      method: 'Welcome Registration',
      actorEmail: parsed.data.email.toLowerCase(),
    });

    const studentProfile = await buildStudentPortalPayload(created.id);
    const studentToken = signStudentToken(created.id, created.studentCode);

    res.status(201).json({
      studentToken,
      student: studentProfile,
    });
  } catch (err) {
    console.error('Welcome student signup failed:', err);
    res.status(500).json({ error: 'Could not register right now. Please try again.' });
  }
});

// Returning Student Login via Email + Student ID (e.g. ARV-STU-2001)
const studentLoginSchema = z.object({
  email: z.string().trim().email('Please enter your email address.').max(160),
  studentCode: z.string().trim().min(4, 'Please enter your Student ID (like ARV-STU-2001).').max(40),
});

app.post('/api/public/student-login', async (req, res) => {
  try {
    const parsed = studentLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Enter a valid email and Student ID.',
      });
      return;
    }
    const email = parsed.data.email.trim().toLowerCase();
    const code = parsed.data.studentCode.trim().toUpperCase();
    const [found] = await db
      .select({
        id: students.id,
        studentCode: students.studentCode,
        email: students.email,
        status: students.status,
      })
      .from(students)
      .where(sql`upper(${students.studentCode}) = ${code}`)
      .limit(1);

    if (!found || (found.email && found.email.trim().toLowerCase() !== email)) {
      res.status(401).json({
        error: 'Email and Student ID did not match. Please check both or register as a new student.',
      });
      return;
    }

    if (found.status === 'Archived') {
      res.status(403).json({
        error: 'This student account is currently suspended. Please contact your school coordinator or ARVORA admin.',
      });
      return;
    }

    if (!found.email) {
      await db.update(students).set({ email }).where(eq(students.id, found.id));
    }

    const studentProfile = await buildStudentPortalPayload(found.id);
    const studentToken = signStudentToken(found.id, found.studentCode);
    res.json({ studentToken, student: studentProfile });
  } catch (err) {
    console.error('Student login error:', err);
    res.status(500).json({ error: 'Unable to sign in right now.' });
  }
});

// Student-scoped endpoints (CANNOT access schools, counts, reports, or other learners)
app.get('/api/student/me', requireStudentAuth, async (req: StudentAuthRequest, res) => {
  try {
    const student = await buildStudentPortalPayload(req.studentSession!.sid);
    if (!student) {
      res.status(404).json({ error: 'Student profile not found.' });
      return;
    }
    res.json({ student });
  } catch (err) {
    console.error('Student profile error:', err);
    res.status(500).json({ error: 'Unable to load your profile.' });
  }
});

const updateStudentInterestsSchema = z.object({
  primaryInterestId: z.coerce.number().int().positive(),
  interestIds: z.array(z.coerce.number().int().positive()).min(1).max(8),
});

app.patch('/api/student/interests', requireStudentAuth, async (req: StudentAuthRequest, res) => {
  try {
    const parsed = updateStudentInterestsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please pick at least one interest.' });
      return;
    }
    const sid = req.studentSession!.sid;
    const uniqueIds = Array.from(
      new Set([parsed.data.primaryInterestId, ...parsed.data.interestIds])
    );

    await db
      .update(students)
      .set({ primaryInterestId: parsed.data.primaryInterestId, updatedAt: new Date() })
      .where(eq(students.id, sid));

    await db.delete(studentInterests).where(eq(studentInterests.studentId, sid));
    await db.insert(studentInterests).values(
      uniqueIds.map((interestId) => ({
        studentId: sid,
        interestId,
        isPrimary: interestId === parsed.data.primaryInterestId,
      }))
    );

    // Update student's active learning journey focus cleanly
    await db
      .update(learningJourneys)
      .set({ interestId: parsed.data.primaryInterestId, updatedAt: new Date() })
      .where(eq(learningJourneys.studentId, sid));

    const updated = await buildStudentPortalPayload(sid);
    res.json({ student: updated });
  } catch (err) {
    console.error('Update student interests error:', err);
    res.status(500).json({ error: 'Could not update your interests.' });
  }
});

const contactAdminSchema = z.object({
  adminName: z.string().trim().max(120).optional(),
  message: z.string().trim().min(5, 'Please write a short message.').max(1000),
});

app.post('/api/student/contact-admin', requireStudentAuth, async (req: StudentAuthRequest, res) => {
  try {
    const parsed = contactAdminSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Message is too short.' });
      return;
    }
    const student = await buildStudentPortalPayload(req.studentSession!.sid);
    if (!student) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    await db.insert(publicInquiries).values({
      inquiryType: 'Student Help Request',
      fullName: `${student.fullName} (${student.studentCode})`,
      email: `${student.studentCode.toLowerCase()}@student.arvora`,
      organization: student.schoolName,
      message: parsed.data.adminName
        ? `To ${parsed.data.adminName}: ${parsed.data.message}`
        : parsed.data.message,
      status: 'New',
    });

    await createNotification({
      title: `Message from student ${student.fullName}`,
      message: parsed.data.adminName
        ? `For ${parsed.data.adminName} — "${parsed.data.message.slice(0, 120)}"`
        : parsed.data.message.slice(0, 140),
      category: 'Inquiry',
      relatedEntityType: 'student',
      relatedEntityId: student.id,
    });

    res.status(201).json({
      message: 'Your message has been sent to our 5 Main Admins! They will help you soon.',
    });
  } catch (err) {
    console.error('Student contact admin error:', err);
    res.status(500).json({ error: 'Could not send your message right now.' });
  }
});

// In-memory TTL caches for live web search results
const learnCache = new Map<
  string,
  {
    expiresAt: number;
    payload: {
      interest: string;
      summary: string;
      channels: Array<{
        name: string;
        type: string;
        description: string;
        url: string;
        whyBest: string;
      }>;
      sources: GroundedSource[];
      updatedAt: string;
    };
  }
>();

const localEventsCache = new Map<
  string,
  {
    expiresAt: number;
    payload: {
      locationLabel: string;
      summary: string;
      events: Array<{
        title: string;
        category: string;
        dateOrSchedule: string;
        venue: string;
        description: string;
        url: string;
      }>;
      sources: GroundedSource[];
      updatedAt: string;
    };
  }
>();

// Live YouTube channels & online learning resources for a chosen interest
app.get('/api/student/learn', requireStudentAuth, async (req: StudentAuthRequest, res) => {
  try {
    const rawInterest = String(req.query['interest'] ?? '').trim().slice(0, 80);
    if (!rawInterest) {
      res.status(400).json({ error: 'Please pick an interest to learn about.' });
      return;
    }
    const student = await buildStudentPortalPayload(req.studentSession!.sid);
    if (!student) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    const forceRefresh = req.query['refresh'] === '1';
    const cacheKey = `${rawInterest.toLowerCase()}::g${student.grade}`;
    const cached = learnCache.get(cacheKey);
    if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
      res.json(cached.payload);
      return;
    }

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      tools: [{ type: 'google_search' }],
      store: false,
      system_instruction:
        'You help Class 5 to 9 students (especially in India) learn their interests safely online. Use Google Search to find REAL, popular, kid-safe YouTube channels and free learning websites. Keep language very simple so even a 5th-class student can understand. Return ONLY a valid JSON object matching the exact requested keys.',
      input: `Find the 4 best, real, kid-safe YouTube channels and 2 free websites for a Class ${student.grade} student who wants to learn "${rawInterest}". Use Google Search so every channel name and link is real. Return strictly JSON in this format:
{
  "summary": "1-2 simple encouraging sentences about learning ${rawInterest}",
  "channels": [
    {
      "name": "Channel or Website Name",
      "type": "YouTube Channel",
      "description": "Simple 1-sentence description for a 5th grader",
      "url": "https://www.youtube.com/...",
      "whyBest": "Short reason why kids love it"
    }
  ]
}`,
    });

    const sources = extractGroundedSources(interaction as Parameters<typeof extractGroundedSources>[0]);
    const parsed = safeJsonFromText<{
      summary?: string;
      channels?: Array<{
        name?: string;
        type?: string;
        description?: string;
        url?: string;
        whyBest?: string;
      }>;
    }>(interaction.output_text);

    const channels = Array.isArray(parsed?.channels)
      ? parsed!.channels
          .map((c) => {
            const name = String(c?.name ?? '').trim();
            if (!name) return null;
            const validUrl =
              safeHttpUrl(c?.url) ||
              `https://www.youtube.com/results?search_query=${encodeURIComponent(
                `${name} ${rawInterest} for kids beginners`
              )}`;
            return {
              name,
              type: String(c?.type ?? 'YouTube Channel').trim(),
              description: String(c?.description ?? `Great beginner lessons on ${rawInterest}.`).trim(),
              url: validUrl,
              whyBest: String(c?.whyBest ?? 'Easy and fun for students').trim(),
            };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null)
          .slice(0, 6)
      : [];

    const payload = {
      interest: rawInterest,
      summary:
        parsed?.summary?.trim() ||
        interaction.output_text?.trim().slice(0, 320) ||
        `Explore the best YouTube channels and free guides to practice ${rawInterest}!`,
      channels,
      sources,
      updatedAt: new Date().toISOString(),
    };

    learnCache.set(cacheKey, {
      expiresAt: Date.now() + 6 * 60 * 60 * 1000,
      payload,
    });
    res.json(payload);
  } catch (err) {
    console.error('Student live learn error:', err);
    res.status(502).json({
      error:
        err instanceof Error
          ? err.message
          : 'Could not search YouTube channels right now. Please try again.',
    });
  }
});

// Live local events around the student's school location using Google Search grounding
app.get('/api/student/local-events', requireStudentAuth, async (req: StudentAuthRequest, res) => {
  try {
    const student = await buildStudentPortalPayload(req.studentSession!.sid);
    if (!student) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    const locationLabel = [student.schoolCityVillage, student.schoolDistrict, student.schoolState]
      .filter(Boolean)
      .join(', ');
    const interestList = student.selectedInterestNames.length
      ? student.selectedInterestNames.slice(0, 4).join(', ')
      : student.primaryInterestName;

    const forceRefresh = req.query['refresh'] === '1';
    const cacheKey = `${student.schoolDistrict.toLowerCase()}::${student.schoolState.toLowerCase()}::${interestList.toLowerCase()}`;
    const cached = localEventsCache.get(cacheKey);
    if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
      res.json(cached.payload);
      return;
    }

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      tools: [{ type: 'google_search' }],
      store: false,
      system_instruction:
        'You find real upcoming or recurring school/youth events, workshops, science fairs, sports tournaments, art competitions, libraries, and free community learning programs near a student school location in India. Never invent fake event dates or fake URLs. Use Google Search results only.',
      input: `Search the web for real student events, competitions, workshops, science fairs, cultural festivals, sports meets, or youth learning opportunities happening in or around "${locationLabel}, India" (including nearby major city if rural) for Class ${student.grade} students interested in: ${interestList}. Also include national online student competitions open to them. Return strictly JSON:
{
  "summary": "1-2 simple sentences summarizing what students near ${locationLabel} can join",
  "events": [
    {
      "title": "Event or Program Name",
      "category": "Competition | Workshop | Science Fair | Cultural | Sports | Online Contest",
      "dateOrSchedule": "Date, month, or recurring schedule found in search",
      "venue": "Place / City or Online",
      "description": "Simple 1-2 sentence explanation for a Class 5-9 student",
      "url": "https://... (verified link from search, or empty string if none)"
    }
  ]
}`,
    });

    const sources = extractGroundedSources(interaction as Parameters<typeof extractGroundedSources>[0]);
    const parsed = safeJsonFromText<{
      summary?: string;
      events?: Array<{
        title?: string;
        category?: string;
        dateOrSchedule?: string;
        venue?: string;
        description?: string;
        url?: string;
      }>;
    }>(interaction.output_text);

    const events = Array.isArray(parsed?.events)
      ? parsed!.events
          .map((e) => {
            const title = String(e?.title ?? '').trim();
            if (!title) return null;
            return {
              title,
              category: String(e?.category ?? 'Learning Event').trim(),
              dateOrSchedule: String(e?.dateOrSchedule ?? 'Check official page for dates').trim(),
              venue: String(e?.venue ?? locationLabel).trim(),
              description: String(e?.description ?? 'Student-friendly local opportunity.').trim(),
              url: safeHttpUrl(e?.url) || sources[0]?.url || '',
            };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null)
          .slice(0, 6)
      : [];

    const payload = {
      locationLabel,
      summary:
        parsed?.summary?.trim() ||
        interaction.output_text?.trim().slice(0, 320) ||
        `Here are real student events and programs found near ${locationLabel}.`,
      events,
      sources,
      updatedAt: new Date().toISOString(),
    };

    localEventsCache.set(cacheKey, {
      expiresAt: Date.now() + 3 * 60 * 60 * 1000,
      payload,
    });
    res.json(payload);
  } catch (err) {
    console.error('Local events live search error:', err);
    res.status(502).json({
      error:
        err instanceof Error
          ? err.message
          : 'Could not update local events from web search right now.',
    });
  }
});

// QR school lookup & registration
app.get('/api/public/schools/:slug', async (req, res) => {
  try {
    const slug = String(req.params['slug'] ?? '').trim().toLowerCase();
    const [school] = await db
      .select({
        id: schools.id,
        schoolCode: schools.schoolCode,
        registrationSlug: schools.registrationSlug,
        name: schools.name,
        state: schools.state,
        district: schools.district,
        cityVillage: schools.cityVillage,
        gradesCovered: schools.gradesCovered,
        status: schools.status,
      })
      .from(schools)
      .where(
        sql`lower(${schools.registrationSlug}) = ${slug} OR lower(${schools.schoolCode}) = ${slug}`
      )
      .limit(1);

    if (!school) {
      res.status(404).json({ error: 'School registration link not found.' });
      return;
    }
    res.json({ school });
  } catch (err) {
    console.error('Error looking up public school link:', err);
    res.status(500).json({ error: 'Unable to load school registration details.' });
  }
});

const publicStudentRegisterSchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter the student name.').max(120),
  grade: z.coerce.number().int().min(5).max(9),
  age: z.coerce.number().int().min(8).max(17).optional().nullable(),
  primaryInterestId: z.coerce.number().int().positive('Please select a primary interest.'),
  additionalInterestIds: z.array(z.coerce.number().int().positive()).max(8).optional(),
  enjoymentNote: z.string().trim().max(500).optional(),
  exploreNote: z.string().trim().max(500).optional(),
  aspirations: z.string().trim().max(500).optional(),
  guardianName: z.string().trim().max(120).optional(),
  guardianPhone: z.string().trim().max(30).optional(),
  consentGranted: z.boolean().refine((v) => v === true, {
    message: 'Guardian consent confirmation is required to register a student.',
  }),
});

app.post('/api/public/register/:slug', async (req, res) => {
  try {
    const slug = String(req.params['slug'] ?? '').trim().toLowerCase();
    const parsed = publicStudentRegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Please check the registration fields.',
      });
      return;
    }

    const [school] = await db
      .select({ id: schools.id, name: schools.name, schoolCode: schools.schoolCode })
      .from(schools)
      .where(
        sql`lower(${schools.registrationSlug}) = ${slug} OR lower(${schools.schoolCode}) = ${slug}`
      )
      .limit(1);

    if (!school) {
      res.status(404).json({ error: 'This school registration link is no longer valid.' });
      return;
    }

    const created = await createStudentRecord({
      schoolId: school.id,
      fullName: parsed.data.fullName,
      grade: parsed.data.grade,
      age: parsed.data.age ?? null,
      primaryInterestId: parsed.data.primaryInterestId,
      additionalInterestIds: parsed.data.additionalInterestIds,
      enjoymentNote: parsed.data.enjoymentNote,
      exploreNote: parsed.data.exploreNote,
      aspirations: parsed.data.aspirations,
      guardianName: parsed.data.guardianName,
      guardianPhone: parsed.data.guardianPhone,
      consentGranted: parsed.data.consentGranted,
      method: 'School QR Link',
      actorEmail: 'public-qr-registration',
    });

    res.status(201).json({
      studentCode: created.studentCode,
      schoolName: school.name,
      schoolCode: school.schoolCode,
      message: 'Registration saved successfully.',
    });
  } catch (err) {
    console.error('Public student registration failed:', err);
    res.status(500).json({ error: 'Could not complete registration right now.' });
  }
});

const inquirySchema = z.object({
  inquiryType: z.enum([
    'School Partnership',
    'Parent Question',
    'Volunteer / Join Us',
    'General Contact',
  ]),
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  phone: z.string().trim().max(30).optional(),
  organization: z.string().trim().max(160).optional(),
  stateDistrict: z.string().trim().max(120).optional(),
  message: z.string().trim().min(6).max(2000),
});

app.post('/api/public/inquiries', async (req, res) => {
  try {
    const parsed = inquirySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Please review the form details.',
      });
      return;
    }

    const [created] = await db
      .insert(publicInquiries)
      .values({
        inquiryType: parsed.data.inquiryType,
        fullName: parsed.data.fullName,
        email: parsed.data.email.toLowerCase(),
        phone: parsed.data.phone || null,
        organization: parsed.data.organization || null,
        stateDistrict: parsed.data.stateDistrict || null,
        message: parsed.data.message,
      })
      .returning();

    await createNotification({
      title: `New ${parsed.data.inquiryType} inquiry`,
      message: `${parsed.data.fullName} submitted a message.`,
      category: 'Inquiry',
      relatedEntityType: 'public_inquiry',
      relatedEntityId: created.id,
    });

    res.status(201).json({
      id: created.id,
      message: 'Thank you for reaching out to our 5 Main Admins.',
    });
  } catch (err) {
    console.error('Failed to save public inquiry:', err);
    res.status(500).json({ error: 'Unable to submit your inquiry right now.' });
  }
});

// =====================================================================
// AUTHENTICATED — STRICTLY RESTRICTED TO THE 5 MAIN ADMINS
// =====================================================================

// Admin Login via Email + Permanent Access ID (for the 2 Main Admins & 5 Admins)
const adminIdLoginSchema = z.object({
  email: z.string().trim().email('Please enter your admin email address.').max(160),
  accessId: z.string().trim().min(4, 'Please enter your Admin Access ID.').max(60),
});

app.post('/api/auth/admin-login', async (req, res) => {
  try {
    const parsed = adminIdLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Please enter both email and Access ID.',
      });
      return;
    }
    const email = parsed.data.email.trim().toLowerCase();
    const accessId = parsed.data.accessId.trim().toUpperCase();

    // Check the 2 Permanent Main Admins first
    const [mainRow] = await db
      .select()
      .from(mainAdmins)
      .where(sql`lower(${mainAdmins.email}) = ${email}`)
      .limit(1);

    if (mainRow && safeEqualString(mainRow.accessId.toUpperCase(), accessId)) {
      const token = signAdminToken({
        email,
        fullName: mainRow.fullName,
        role: 'super_admin',
        isMainAdmin: true,
        mainAdminSlot: mainRow.slotNumber,
      });
      res.json({
        adminToken: token,
        profile: {
          id: mainRow.id,
          uid: `admin-id:${email}`,
          email,
          fullName: mainRow.fullName,
          role: 'super_admin',
          status: 'Active',
          avatarUrl: null,
          isMainAdmin: true,
          mainAdminSlot: mainRow.slotNumber,
        },
      });
      return;
    }

    // Check the 5 Central Admins OR School Admins (2-3 per visited school)
    const [teamRow] = await db
      .select()
      .from(teamMembers)
      .where(and(sql`lower(${teamMembers.email}) = ${email}`, eq(teamMembers.status, 'Active')))
      .limit(1);

    if (
      teamRow &&
      teamRow.role === 'super_admin' &&
      teamRow.accessCode &&
      safeEqualString(teamRow.accessCode.toUpperCase(), accessId)
    ) {
      const [mainMatch] = await db
        .select({ slotNumber: mainAdmins.slotNumber })
        .from(mainAdmins)
        .where(sql`lower(${mainAdmins.email}) = ${email}`)
        .limit(1);
      const isMain = Boolean(mainMatch);
      const token = signAdminToken({
        email,
        fullName: teamRow.fullName,
        role: 'super_admin',
        isMainAdmin: isMain,
        mainAdminSlot: mainMatch?.slotNumber ?? null,
      });
      res.json({
        adminToken: token,
        profile: {
          id: teamRow.id,
          uid: `admin-id:${email}`,
          email,
          fullName: teamRow.fullName,
          role: 'super_admin',
          status: 'Active',
          avatarUrl: null,
          isMainAdmin: isMain,
          mainAdminSlot: mainMatch?.slotNumber ?? null,
        },
      });
      return;
    }

    if (
      teamRow &&
      teamRow.role === 'school_coordinator' &&
      teamRow.accessCode &&
      safeEqualString(teamRow.accessCode.toUpperCase(), accessId)
    ) {
      const [assignment] = await db
        .select({
          schoolId: schools.id,
          schoolName: schools.name,
        })
        .from(schoolAssignments)
        .innerJoin(schools, eq(schoolAssignments.schoolId, schools.id))
        .where(eq(schoolAssignments.teamMemberId, teamRow.id))
        .limit(1);

      if (!assignment) {
        res.status(403).json({
          error: 'No school is currently assigned to this School Admin account.',
        });
        return;
      }

      const token = signAdminToken({
        email,
        fullName: teamRow.fullName,
        role: 'school_coordinator',
        isMainAdmin: false,
        mainAdminSlot: null,
        assignedSchoolId: assignment.schoolId,
        assignedSchoolName: assignment.schoolName,
      });
      res.json({
        adminToken: token,
        profile: {
          id: teamRow.id,
          uid: `admin-id:${email}`,
          email,
          fullName: teamRow.fullName,
          role: 'school_coordinator',
          status: 'Active',
          avatarUrl: null,
          isMainAdmin: false,
          mainAdminSlot: null,
          assignedSchoolId: assignment.schoolId,
          assignedSchoolName: assignment.schoolName,
        },
      });
      return;
    }

    res.status(401).json({
      error: 'Email or Admin Access ID did not match an authorized admin account.',
    });
  } catch (err) {
    console.error('Admin ID login error:', err);
    res.status(500).json({ error: 'Unable to sign in right now.' });
  }
});

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  res.json({
    profile: {
      id: req.profile!.id,
      uid: req.profile!.uid,
      email: req.profile!.email,
      fullName: req.profile!.fullName,
      role: req.profile!.role,
      status: req.profile!.status,
      avatarUrl: req.profile!.avatarUrl,
      isMainAdmin: Boolean(req.isMainAdmin),
      mainAdminSlot: req.mainAdminSlot ?? null,
      assignedSchoolId: req.assignedSchoolId ?? null,
      assignedSchoolName: req.assignedSchoolName ?? null,
    },
  });
});

// =====================================================================
// 2 PERMANENT MAIN ADMINS GOVERNANCE (Manages the 5 Admins)
// =====================================================================

app.get('/api/main-admins', requireAuth, requireRoles(MAIN_ADMIN_ROLES), async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        id: mainAdmins.id,
        slotNumber: mainAdmins.slotNumber,
        accessId: mainAdmins.accessId,
        fullName: mainAdmins.fullName,
        email: mainAdmins.email,
        isLocked: mainAdmins.isLocked,
        updatedAt: mainAdmins.updatedAt,
      })
      .from(mainAdmins)
      .orderBy(mainAdmins.slotNumber);
    res.json({
      mainAdmins: rows.map((r) => ({
        id: r.id,
        slotNumber: r.slotNumber,
        fullName: r.fullName,
        email: r.email,
        isLocked: r.isLocked,
        // Only reveal the permanent Access IDs to the 2 Main Admins
        accessId: req.isMainAdmin ? r.accessId : null,
        updatedAt: r.updatedAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('Load main admins error:', err);
    res.status(500).json({ error: 'Could not load Main Admin slots.' });
  }
});

const mainAdminSaveSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email('Please enter a valid email address.').max(160),
  lockPermanently: z.boolean().default(true),
});

app.patch('/api/main-admins/:slotNumber', requireAuth, requireMainAdmin, async (req: AuthRequest, res) => {
  try {
    const slotNumber = Number(req.params['slotNumber']);
    if (slotNumber !== 1 && slotNumber !== 2) {
      res.status(400).json({ error: 'Only Main Admin slot 1 or 2 exists.' });
      return;
    }
    const parsed = mainAdminSaveSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid details.' });
      return;
    }

    const [existing] = await db
      .select()
      .from(mainAdmins)
      .where(eq(mainAdmins.slotNumber, slotNumber))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Main Admin slot not found.' });
      return;
    }
    if (existing.isLocked) {
      res.status(409).json({
        error: `Main Admin ${slotNumber} is already permanently saved and locked.`,
      });
      return;
    }

    const [updated] = await db
      .update(mainAdmins)
      .set({
        fullName: parsed.data.fullName,
        email: parsed.data.email.toLowerCase(),
        isLocked: parsed.data.lockPermanently,
        updatedAt: new Date(),
      })
      .where(eq(mainAdmins.slotNumber, slotNumber))
      .returning();

    await logAudit({
      actorProfileId: req.profile!.id,
      actorEmail: req.profile!.email,
      action: 'MAIN_ADMIN_SLOT_SAVED',
      entityType: 'main_admin',
      entityId: slotNumber,
      summary: `Saved Main Admin ${slotNumber} (${updated.email})${updated.isLocked ? ' permanently' : ''}`,
    });

    res.json({ mainAdmin: { ...updated, updatedAt: updated.updatedAt.toISOString() } });
  } catch (err) {
    console.error('Save main admin error:', err);
    res.status(500).json({ error: 'Could not save Main Admin email (may already be used in the other slot).' });
  }
});

app.get(
  '/api/dashboard/overview',
  requireAuth,
  requireRoles(MAIN_ADMIN_ROLES),
  async (_req, res) => {
    try {
      const overview = await getDashboardOverview();
      res.json(overview);
    } catch (err) {
      console.error('Dashboard overview error:', err);
      res.status(500).json({ error: 'Unable to load dashboard metrics.' });
    }
  }
);

app.get('/api/schools', requireAuth, requireRoles(SCHOOL_ADMIN_ROLES), async (req: AuthRequest, res) => {
  try {
    const list = await listSchools({
      search: typeof req.query['search'] === 'string' ? req.query['search'] : undefined,
      state: typeof req.query['state'] === 'string' ? req.query['state'] : undefined,
      district: typeof req.query['district'] === 'string' ? req.query['district'] : undefined,
      status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined,
    });
    const scoped =
      req.profile!.role === 'school_coordinator' && req.assignedSchoolId
        ? list.filter((s) => s.id === req.assignedSchoolId)
        : list;
    res.json({ schools: scoped });
  } catch (err) {
    console.error('Schools list error:', err);
    res.status(500).json({ error: 'Unable to load schools directory.' });
  }
});

const createSchoolSchema = z.object({
  name: z.string().trim().min(2).max(180),
  address: z.string().trim().min(4).max(300),
  state: z.string().trim().min(2).max(80),
  district: z.string().trim().min(2).max(80),
  cityVillage: z.string().trim().min(2).max(100),
  schoolType: z.enum(['Government', 'Government Aided', 'Rural Private', 'Community']),
  contactPerson: z.string().trim().min(2).max(120),
  contactPhone: z.string().trim().max(30).optional(),
  contactEmail: z.string().trim().email().max(160).optional().or(z.literal('')),
  gradesCovered: z.string().trim().min(1).max(30).default('5–9'),
  approxStrength: z.coerce.number().int().min(1).max(5000),
  firstVisitDate: z.string().trim().max(20).optional(),
  status: z.enum(['Active', 'Onboarding', 'Follow-up Required', 'Paused']).default('Onboarding'),
  followUpRequired: z.boolean().optional(),
  followUpNotes: z.string().trim().max(500).optional(),
  notes: z.string().trim().max(1000).optional(),
});

app.post('/api/schools', requireAuth, requireRoles(MAIN_ADMIN_ROLES), async (req: AuthRequest, res) => {
  try {
    const parsed = createSchoolSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid school details.' });
      return;
    }

    const { schoolCode, registrationSlug } = await generateUniqueSchoolCode();
    const [created] = await db
      .insert(schools)
      .values({
        schoolCode,
        registrationSlug,
        name: parsed.data.name,
        address: parsed.data.address,
        state: parsed.data.state,
        district: parsed.data.district,
        cityVillage: parsed.data.cityVillage,
        schoolType: parsed.data.schoolType,
        contactPerson: parsed.data.contactPerson,
        contactPhone: parsed.data.contactPhone || null,
        contactEmail: parsed.data.contactEmail || null,
        gradesCovered: parsed.data.gradesCovered,
        approxStrength: parsed.data.approxStrength,
        firstVisitDate: parsed.data.firstVisitDate || null,
        status: parsed.data.status,
        followUpRequired:
          parsed.data.followUpRequired ?? parsed.data.status === 'Follow-up Required',
        followUpNotes: parsed.data.followUpNotes || null,
        notes: parsed.data.notes || null,
        createdByProfileId: req.profile!.id,
        isSample: false,
      })
      .returning();

    await logAudit({
      actorProfileId: req.profile!.id,
      actorEmail: req.profile!.email,
      action: 'SCHOOL_CREATED',
      entityType: 'school',
      entityId: created.id,
      summary: `Added school ${created.schoolCode} — ${created.name}`,
    });

    await createNotification({
      title: 'New school registered',
      message: `${created.name} (${created.schoolCode}) added in ${created.district}, ${created.state}.`,
      category: 'Registration',
      relatedEntityType: 'school',
      relatedEntityId: created.id,
    });

    res.status(201).json({
      school: {
        ...created,
        createdAt: created.createdAt.toISOString(),
        studentCount: 0,
        visitCount: 0,
      },
    });
  } catch (err) {
    console.error('Create school error:', err);
    res.status(500).json({ error: 'Unable to save the school record.' });
  }
});

app.get('/api/schools/:id', requireAuth, requireRoles(SCHOOL_ADMIN_ROLES), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid school ID.' });
      return;
    }
    if (req.profile!.role === 'school_coordinator' && req.assignedSchoolId !== id) {
      res.status(403).json({ error: 'You can only view your assigned school.' });
      return;
    }
    const detail = await getSchoolProfileDetail(id);
    if (!detail) {
      res.status(404).json({ error: 'School not found.' });
      return;
    }
    res.json(detail);
  } catch (err) {
    console.error('School detail error:', err);
    res.status(500).json({ error: 'Unable to load school profile.' });
  }
});

const patchSchoolSchema = z.object({
  status: z.enum(['Active', 'Onboarding', 'Follow-up Required', 'Paused']).optional(),
  followUpRequired: z.boolean().optional(),
  followUpNotes: z.string().trim().max(500).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

app.patch('/api/schools/:id', requireAuth, requireRoles(MAIN_ADMIN_ROLES), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const parsed = patchSchoolSchema.safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Invalid update values.' });
      return;
    }
    const [updated] = await db
      .update(schools)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(schools.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'School not found.' });
      return;
    }
    await logAudit({
      actorProfileId: req.profile!.id,
      actorEmail: req.profile!.email,
      action: 'SCHOOL_UPDATED',
      entityType: 'school',
      entityId: id,
      summary: `Updated status/follow-up for ${updated.name}`,
    });
    res.json({ school: updated });
  } catch (err) {
    console.error('Update school error:', err);
    res.status(500).json({ error: 'Unable to update school.' });
  }
});

const createVisitSchema = z.object({
  visitDate: z.string().trim().min(4).max(20),
  purpose: z.string().trim().min(2).max(140),
  coordinatorName: z.string().trim().min(2).max(120),
  studentsMet: z.coerce.number().int().min(0).max(2000),
  summary: z.string().trim().min(4).max(1200),
  followUpNeeded: z.boolean().default(false),
  followUpNotes: z.string().trim().max(500).optional(),
  nextVisitDate: z.string().trim().max(20).optional(),
});

app.post(
  '/api/schools/:id/visits',
  requireAuth,
  requireRoles(MAIN_ADMIN_ROLES),
  async (req: AuthRequest, res) => {
    try {
      const schoolId = Number(req.params['id']);
      const parsed = createVisitSchema.safeParse(req.body);
      if (!Number.isInteger(schoolId) || schoolId <= 0 || !parsed.success) {
        res.status(400).json({ error: 'Invalid visit details.' });
        return;
      }
      const [visit] = await db
        .insert(schoolVisits)
        .values({
          schoolId,
          visitDate: parsed.data.visitDate,
          purpose: parsed.data.purpose,
          coordinatorName: parsed.data.coordinatorName,
          studentsMet: parsed.data.studentsMet,
          summary: parsed.data.summary,
          followUpNeeded: parsed.data.followUpNeeded,
          followUpNotes: parsed.data.followUpNotes || null,
          nextVisitDate: parsed.data.nextVisitDate || null,
          createdByProfileId: req.profile!.id,
        })
        .returning();
      if (parsed.data.followUpNeeded) {
        await db
          .update(schools)
          .set({
            followUpRequired: true,
            followUpNotes: parsed.data.followUpNotes || 'Follow-up requested after school visit.',
            updatedAt: new Date(),
          })
          .where(eq(schools.id, schoolId));
      }
      await logAudit({
        actorProfileId: req.profile!.id,
        actorEmail: req.profile!.email,
        action: 'VISIT_LOGGED',
        entityType: 'school',
        entityId: schoolId,
        summary: `Logged visit "${parsed.data.purpose}"`,
      });
      res.status(201).json({ visit: { ...visit, createdAt: visit.createdAt.toISOString() } });
    } catch (err) {
      console.error('Log visit error:', err);
      res.status(500).json({ error: 'Unable to log school visit.' });
    }
  }
);

app.get('/api/schools/:id/qr', requireAuth, requireRoles(MAIN_ADMIN_ROLES), async (req, res) => {
  try {
    const schoolId = Number(req.params['id']);
    const [school] = await db
      .select({
        id: schools.id,
        name: schools.name,
        schoolCode: schools.schoolCode,
        registrationSlug: schools.registrationSlug,
      })
      .from(schools)
      .where(eq(schools.id, schoolId))
      .limit(1);
    if (!school) {
      res.status(404).json({ error: 'School not found.' });
      return;
    }
    const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
    const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || 'localhost:3000';
    const configuredAppUrl = process.env['APP_URL']?.trim().replace(/\/$/, '');
    const baseUrl =
      configuredAppUrl && configuredAppUrl.startsWith('http')
        ? configuredAppUrl
        : `${proto}://${host}`;
    const registrationUrl = `${baseUrl}/register/${school.registrationSlug}`;
    const svg = await QRCode.toString(registrationUrl, {
      type: 'svg',
      margin: 2,
      color: { dark: '#3A7D5C', light: '#FFFFFF' },
    });
    res.json({ registrationUrl, schoolCode: school.schoolCode, schoolName: school.name, svg });
  } catch (err) {
    console.error('QR generation error:', err);
    res.status(500).json({ error: 'Unable to generate QR code.' });
  }
});

app.get('/api/students', requireAuth, requireRoles(SCHOOL_ADMIN_ROLES), async (req: AuthRequest, res) => {
  try {
    const isSchoolAdmin = req.profile!.role === 'school_coordinator';
    const scopedSchoolId = isSchoolAdmin
      ? req.assignedSchoolId ?? -1
      : req.query['schoolId']
        ? Number(req.query['schoolId'])
        : undefined;
    const list = await listStudents({
      search: typeof req.query['search'] === 'string' ? req.query['search'] : undefined,
      schoolId: scopedSchoolId,
      grade: req.query['grade'] ? Number(req.query['grade']) : undefined,
      interestId: req.query['interestId'] ? Number(req.query['interestId']) : undefined,
      status: typeof req.query['status'] === 'string' ? req.query['status'] : undefined,
    });
    res.json({ students: list });
  } catch (err) {
    console.error('Students list error:', err);
    res.status(500).json({ error: 'Unable to load students.' });
  }
});

const adminStudentSchema = z.object({
  schoolId: z.coerce.number().int().positive(),
  fullName: z.string().trim().min(2).max(120),
  grade: z.coerce.number().int().min(5).max(9),
  age: z.coerce.number().int().min(8).max(17).optional().nullable(),
  primaryInterestId: z.coerce.number().int().positive(),
  enjoymentNote: z.string().trim().max(500).optional(),
  exploreNote: z.string().trim().max(500).optional(),
  aspirations: z.string().trim().max(500).optional(),
  guardianName: z.string().trim().max(120).optional(),
  guardianPhone: z.string().trim().max(30).optional(),
  consentGranted: z.boolean().default(false),
});

app.post('/api/students', requireAuth, requireRoles(SCHOOL_ADMIN_ROLES), async (req: AuthRequest, res) => {
  try {
    const parsed = adminStudentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid student details.' });
      return;
    }
    const targetSchoolId =
      req.profile!.role === 'school_coordinator' && req.assignedSchoolId
        ? req.assignedSchoolId
        : parsed.data.schoolId;
    const created = await createStudentRecord({
      ...parsed.data,
      schoolId: targetSchoolId,
      method: 'Admin Registration',
      actorEmail: req.profile!.email,
      actorProfileId: req.profile!.id,
    });
    res.status(201).json({ student: created });
  } catch (err) {
    console.error('Create student error:', err);
    res.status(500).json({ error: 'Unable to register student.' });
  }
});

app.get('/api/students/:id', requireAuth, requireRoles(SCHOOL_ADMIN_ROLES), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid student ID.' });
      return;
    }
    const detail = await getStudentDetail(id);
    if (!detail) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }
    if (
      req.profile!.role === 'school_coordinator' &&
      detail.student.schoolId !== req.assignedSchoolId
    ) {
      res.status(403).json({ error: 'You can only view students from your assigned school.' });
      return;
    }
    res.json(detail);
  } catch (err) {
    console.error('Student detail error:', err);
    res.status(500).json({ error: 'Unable to load student profile.' });
  }
});

app.get('/api/interests', requireAuth, requireRoles(MAIN_ADMIN_ROLES), async (_req, res) => {
  try {
    const items = await getAllInterestsWithCounts();
    res.json({ interests: items });
  } catch (err) {
    console.error('Interests error:', err);
    res.status(500).json({ error: 'Unable to load interest categories.' });
  }
});

const interestSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().min(4).max(300),
  domainGroup: z.string().trim().min(2).max(60),
});

app.post('/api/interests', requireAuth, requireRoles(MAIN_ADMIN_ROLES), async (req: AuthRequest, res) => {
  try {
    const parsed = interestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid category data.' });
      return;
    }
    const slug = parsed.data.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const [created] = await db
      .insert(interests)
      .values({
        name: parsed.data.name,
        slug,
        description: parsed.data.description,
        domainGroup: parsed.data.domainGroup,
        sortOrder: 50,
        isActive: true,
      })
      .returning();
    await logAudit({
      actorProfileId: req.profile!.id,
      actorEmail: req.profile!.email,
      action: 'INTEREST_CREATED',
      entityType: 'interest',
      entityId: created.id,
      summary: `Added interest category "${created.name}"`,
    });
    res.status(201).json({ interest: created });
  } catch (err) {
    console.error('Create interest error:', err);
    res.status(500).json({ error: 'Category name may already exist.' });
  }
});

app.get('/api/modules/overview', requireAuth, requireRoles(SCHOOL_ADMIN_ROLES), async (_req, res) => {
  try {
    const data = await getModulesOverviewData();
    res.json(data);
  } catch (err) {
    console.error('Modules overview error:', err);
    res.status(500).json({ error: 'Unable to load workspace module data.' });
  }
});

// ==================== SCHOOL ADMINS (2–3 PER VISITED SCHOOL) ====================
app.get('/api/school-admins', requireAuth, requireRoles(MAIN_ADMIN_ROLES), async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: teamMembers.id,
        fullName: teamMembers.fullName,
        email: teamMembers.email,
        accessCode: teamMembers.accessCode,
        status: teamMembers.status,
        schoolId: schools.id,
        schoolCode: schools.schoolCode,
        schoolName: schools.name,
        cityVillage: schools.cityVillage,
      })
      .from(schoolAssignments)
      .innerJoin(teamMembers, eq(schoolAssignments.teamMemberId, teamMembers.id))
      .innerJoin(schools, eq(schoolAssignments.schoolId, schools.id))
      .where(eq(teamMembers.role, 'school_coordinator'))
      .orderBy(schools.name, teamMembers.id);

    res.json({ maxPerSchool: MAX_SCHOOL_ADMINS_PER_SCHOOL, schoolAdmins: rows });
  } catch (err) {
    console.error('List school admins error:', err);
    res.status(500).json({ error: 'Unable to load school admins.' });
  }
});

const createSchoolAdminSchema = z.object({
  schoolId: z.coerce.number().int().positive('Select a school.'),
  fullName: z.string().trim().min(2, 'Enter the school admin name.').max(120),
  email: z.string().trim().email('Enter a valid email address.').max(160),
});

app.post('/api/school-admins', requireAuth, requireMainAdmin, async (req: AuthRequest, res) => {
  const parsed = createSchoolAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid details.' });
    return;
  }

  try {
    const [school] = await db
      .select({ id: schools.id, name: schools.name, schoolCode: schools.schoolCode })
      .from(schools)
      .where(eq(schools.id, parsed.data.schoolId))
      .limit(1);

    if (!school) {
      res.status(404).json({ error: 'Selected school was not found.' });
      return;
    }

    const [activeCount] = await db
      .select({ total: count() })
      .from(schoolAssignments)
      .innerJoin(teamMembers, eq(schoolAssignments.teamMemberId, teamMembers.id))
      .where(
        and(
          eq(schoolAssignments.schoolId, school.id),
          eq(teamMembers.role, 'school_coordinator'),
          eq(teamMembers.status, 'Active')
        )
      );

    if (Number(activeCount?.total ?? 0) >= MAX_SCHOOL_ADMINS_PER_SCHOOL) {
      res.status(400).json({
        error: `Each school can have at most ${MAX_SCHOOL_ADMINS_PER_SCHOOL} active school admins.`,
      });
      return;
    }

    const accessCode = `SCH-${school.id}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const [member] = await db
      .insert(teamMembers)
      .values({
        fullName: parsed.data.fullName,
        email: parsed.data.email.toLowerCase(),
        role: 'school_coordinator',
        accessCode,
        assignedRegion: school.name,
        status: 'Active',
      })
      .returning();

    await db.insert(schoolAssignments).values({
      teamMemberId: member.id,
      schoolId: school.id,
      assignmentRole: 'School Admin',
    });

    await logAudit({
      actorProfileId: req.profile!.id,
      actorEmail: req.profile!.email,
      action: 'SCHOOL_ADMIN_ADDED',
      entityType: 'team_member',
      entityId: member.id,
      summary: `Added School Admin ${member.email} for ${school.name}`,
    });

    res.status(201).json({
      schoolAdmin: {
        id: member.id,
        fullName: member.fullName,
        email: member.email,
        accessCode: member.accessCode,
        status: member.status,
        schoolId: school.id,
        schoolCode: school.schoolCode,
        schoolName: school.name,
      },
    });
  } catch (err) {
    console.error('Create school admin error:', err);
    res.status(500).json({ error: 'Could not add school admin (email may already exist).' });
  }
});

app.delete('/api/school-admins/:id', requireAuth, requireMainAdmin, async (req: AuthRequest, res) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid school admin ID.' });
    return;
  }
  try {
    const [existing] = await db
      .select()
      .from(teamMembers)
      .where(and(eq(teamMembers.id, id), eq(teamMembers.role, 'school_coordinator')))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'School admin not found.' });
      return;
    }
    await db.delete(schoolAssignments).where(eq(schoolAssignments.teamMemberId, id));
    await db.delete(teamMembers).where(eq(teamMembers.id, id));
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete school admin error:', err);
    res.status(500).json({ error: 'Unable to remove school admin.' });
  }
});

// STRICT 5 ADMINS MANAGEMENT (Editable ONLY by the 2 Main Admins)
const teamInviteSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  role: z.enum(['super_admin']).default('super_admin'),
  assignedRegion: z.string().trim().max(120).optional(),
});

app.post('/api/team', requireAuth, requireMainAdmin, async (req: AuthRequest, res) => {
  try {
    const parsed = teamInviteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid admin details.' });
      return;
    }

    const [activeAdmins] = await db
      .select({ total: count() })
      .from(teamMembers)
      .where(and(eq(teamMembers.role, 'super_admin'), eq(teamMembers.status, 'Active')));
    if (Number(activeAdmins?.total ?? 0) >= MAX_MAIN_ADMINS) {
      res.status(400).json({
        error: 'Only 5 Admins are allowed. Edit one of the existing 5 slots instead.',
      });
      return;
    }

    const nextSlot = Number(activeAdmins?.total ?? 0) + 1;
    const accessCode = `ARV-A${nextSlot}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const [created] = await db
      .insert(teamMembers)
      .values({
        fullName: parsed.data.fullName,
        email: parsed.data.email.toLowerCase(),
        role: 'super_admin',
        accessCode,
        assignedRegion: parsed.data.assignedRegion || 'Admin',
        status: 'Active',
      })
      .returning();

    await logAudit({
      actorProfileId: req.profile!.id,
      actorEmail: req.profile!.email,
      action: 'ADMIN_ADDED',
      entityType: 'team_member',
      entityId: created.id,
      summary: `Added Admin ${created.email}`,
    });
    res.status(201).json({ member: created });
  } catch (err) {
    console.error('Team add error:', err);
    res.status(500).json({ error: 'Unable to add admin (email may already exist).' });
  }
});

const teamPatchSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  assignedRegion: z.string().trim().max(120).optional(),
});

app.patch('/api/team/:id', requireAuth, requireMainAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params['id']);
    const parsed = teamPatchSchema.safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Please check the admin details.' });
      return;
    }
    const [updated] = await db
      .update(teamMembers)
      .set({
        fullName: parsed.data.fullName,
        email: parsed.data.email.toLowerCase(),
        assignedRegion: parsed.data.assignedRegion || 'Admin',
        updatedAt: new Date(),
      })
      .where(eq(teamMembers.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Admin slot not found.' });
      return;
    }
    await logAudit({
      actorProfileId: req.profile!.id,
      actorEmail: req.profile!.email,
      action: 'ADMIN_UPDATED',
      entityType: 'team_member',
      entityId: id,
      summary: `Updated Admin slot to ${updated.fullName} (${updated.email})`,
    });
    res.json({ member: updated });
  } catch (err) {
    console.error('Team update error:', err);
    res.status(500).json({ error: 'Could not update admin slot.' });
  }
});

app.patch(
  '/api/notifications/:id/read',
  requireAuth,
  requireRoles(MAIN_ADMIN_ROLES),
  async (req, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid notification ID.' });
        return;
      }
      await db.update(notifications).set({ isRead: true }).where(eq(notifications.id, id));
      res.json({ ok: true });
    } catch (err) {
      console.error('Mark notification read error:', err);
      res.status(500).json({ error: 'Unable to update notification.' });
    }
  }
);

app.get(
  '/api/reports/export.csv',
  requireAuth,
  requireRoles(MAIN_ADMIN_ROLES),
  async (req: AuthRequest, res) => {
    try {
      const type = String(req.query['type'] ?? 'schools');
      if (type === 'students') {
        const rows = await listStudents({});
        const headers = [
          'Student ID',
          'Student Name',
          'School',
          'Grade',
          'Primary Interest',
          'Additional Interests',
          'Journey Stage',
          'Consent Status',
          'Follow-up Required',
        ];
        const lines = [
          headers.map(csvCell).join(','),
          ...rows.map((r) =>
            [
              r.studentCode,
              r.fullName,
              r.schoolName,
              r.grade,
              r.primaryInterestName,
              r.additionalInterests.join('; '),
              r.journeyStage,
              r.consentStatus,
              r.followUpRequired ? 'Yes' : 'No',
            ]
              .map(csvCell)
              .join(',')
          ),
        ];
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="arvora20-students.csv"');
        res.send(lines.join('\n'));
        return;
      }
      const rows = await listSchools({});
      const headers = [
        'School ID',
        'School Name',
        'State',
        'District',
        'City/Village',
        'Type',
        'Grades',
        'Approx Strength',
        'Registered Students',
        'Visits Logged',
        'Status',
      ];
      const lines = [
        headers.map(csvCell).join(','),
        ...rows.map((r) =>
          [
            r.schoolCode,
            r.name,
            r.state,
            r.district,
            r.cityVillage,
            r.schoolType,
            r.gradesCovered,
            r.approxStrength,
            r.studentCount,
            r.visitCount,
            r.status,
          ]
            .map(csvCell)
            .join(',')
        ),
      ];
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="arvora20-schools.csv"');
      res.send(lines.join('\n'));
    } catch (err) {
      console.error('CSV export error:', err);
      res.status(500).json({ error: 'Unable to export report.' });
    }
  }
);

async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const port = Number(process.env['PORT'] ?? 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`ARVORA.20 server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
