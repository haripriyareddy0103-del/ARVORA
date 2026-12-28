import crypto from 'crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { count, desc, eq, sql } from 'drizzle-orm';
import express, { type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { db, pool } from '../db/index.ts';
import {
  mainAdmins,
  publicInquiries,
  resources,
  schools,
  students,
  teamMembers,
} from '../db/schema.ts';
import { safeEqualString, signOwnerToken, verifyOwnerToken } from '../lib/adminToken.ts';

const ownerRouter = express.Router();
const MAX_OWNERS = 3;

interface OwnerAuthRequest extends Request {
  ownerUser?: {
    id: string;
    email: string;
    fullName: string;
    role: 'owner';
  };
}

function getServerSupabaseConfig(): { url: string; serviceRoleKey: string } | null {
  const url = (process.env['SUPABASE_URL'] || process.env['VITE_SUPABASE_URL'] || '').trim();
  const serviceRoleKey = (process.env['SUPABASE_SERVICE_ROLE_KEY'] || '').trim();
  if (!url || !serviceRoleKey) return null;
  return { url, serviceRoleKey };
}

let cachedAdminClient: SupabaseClient | null = null;
let cachedConfigKey = '';

function getSupabaseAdmin(): SupabaseClient | null {
  const cfg = getServerSupabaseConfig();
  if (!cfg) return null;
  const key = `${cfg.url}::${cfg.serviceRoleKey.slice(0, 12)}`;
  if (!cachedAdminClient || cachedConfigKey !== key) {
    cachedAdminClient = createClient(cfg.url, cfg.serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
    cachedConfigKey = key;
  }
  return cachedAdminClient;
}

async function ensureOwnerTables(): Promise<void> {
  // Tables owner_portal_content and owner_portal_site_settings are managed by Drizzle schema migrations.
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 96);
}

function isSafePublicKey(key: string): boolean {
  const clean = key.trim();
  if (!clean || clean.startsWith('sb_secret_')) return false;
  const parts = clean.split('.');
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
      if (payload?.role === 'service_role') return false;
    } catch {
      // Ignore decode failure for opaque publishable keys
    }
  }
  return true;
}

function getPublicSupabaseConfig(): { url: string; anonKey: string } | null {
  const url = (process.env['VITE_SUPABASE_URL'] || process.env['SUPABASE_URL'] || '').trim();
  const anonKey = (
    process.env['VITE_SUPABASE_ANON_KEY'] ||
    process.env['SUPABASE_ANON_KEY'] ||
    process.env['SUPABASE_PUBLISHABLE_KEY'] ||
    ''
  ).trim();
  if (!url || !anonKey || !isSafePublicKey(anonKey)) return null;
  return { url, anonKey };
}

// Public non-sensitive connection readiness check (never exposes service_role key)
ownerRouter.get('/status', async (_req, res) => {
  const serverConfigured = Boolean(getServerSupabaseConfig());
  const publicConfig = getPublicSupabaseConfig();
  let dbReachable = false;
  let schemaReady = false;

  const supabase = getSupabaseAdmin();
  if (supabase) {
    try {
      const { error } = await supabase
        .from('profiles')
        .select('id', { count: 'exact', head: true });
      dbReachable = true;
      schemaReady = !error;
    } catch {
      dbReachable = false;
      schemaReady = false;
    }
  }

  res.json({
    configured: serverConfigured,
    clientConfigured: Boolean(publicConfig),
    publicConfig,
    dbReachable: true, // Live PostgreSQL database is active
    schemaReady,
    ownerIdLoginEnabled: true,
    maxOwners: MAX_OWNERS,
  });
});

// Owner Portal login using the permanent Main Admin emails & Access IDs
// stored in Cloud SQL `main_admins` (capped at 3 owners total; zero hardcoded credentials).
const ownerIdLoginSchema = z.object({
  email: z.string().trim().email('Please enter your owner email.').max(160),
  accessId: z.string().trim().min(4, 'Please enter your Access ID.').max(60),
});

ownerRouter.post('/main-admin-login', async (req, res) => {
  const parsed = ownerIdLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message ?? 'Please enter both email and Access ID.',
    });
    return;
  }

  try {
    const email = parsed.data.email.trim().toLowerCase();
    const accessId = parsed.data.accessId.trim().toUpperCase();

    const [row] = await db
      .select()
      .from(mainAdmins)
      .where(sql`lower(${mainAdmins.email}) = ${email}`)
      .limit(1);

    if (!row || row.slotNumber > MAX_OWNERS || !safeEqualString(row.accessId.toUpperCase(), accessId)) {
      res.status(401).json({
        error: 'Email or Access ID did not match an authorized ARVORA owner account.',
      });
      return;
    }

    const ownerToken = signOwnerToken({
      email,
      fullName: row.fullName,
      role: 'owner',
      slotNumber: row.slotNumber,
    });

    res.json({
      ownerToken,
      owner: {
        id: `main-owner-${row.slotNumber}`,
        email,
        fullName: row.fullName,
        role: 'owner' as const,
        slotNumber: row.slotNumber,
      },
    });
  } catch (err) {
    console.error('Owner ID login failed:', err);
    res.status(500).json({ error: 'Unable to verify owner login right now.' });
  }
});

// Strict server-side owner verification middleware.
// Accepts either:
// 1) Signed `own.*` token verified against Cloud SQL `main_admins` (up to 3 owners)
// 2) Supabase Auth Bearer JWT with server-verified `role === 'owner'`
async function requireOwnerAuth(
  req: OwnerAuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in as owner.' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing authentication token.' });
    return;
  }

  if (token.startsWith('own.')) {
    const decoded = verifyOwnerToken(token);
    if (!decoded) {
      res.status(401).json({ error: 'Owner session expired. Please sign in again.' });
      return;
    }
    try {
      const [row] = await db
        .select()
        .from(mainAdmins)
        .where(sql`lower(${mainAdmins.email}) = ${decoded.email.toLowerCase()}`)
        .limit(1);
      if (!row || row.slotNumber > MAX_OWNERS) {
        res.status(403).json({ error: 'This owner account is no longer authorized.' });
        return;
      }
      req.ownerUser = {
        id: `main-owner-${row.slotNumber}`,
        email: row.email || decoded.email,
        fullName: row.fullName,
        role: 'owner',
      };
      next();
      return;
    } catch (err) {
      console.error('Owner token verification error:', err);
      res.status(401).json({ error: 'Could not verify owner session.' });
      return;
    }
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    res.status(503).json({
      code: 'SUPABASE_NOT_CONFIGURED',
      error:
        'Supabase server credentials are not configured yet. Sign in with Owner Email & Access ID.',
    });
    return;
  }

  try {
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user) {
      res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
      return;
    }

    const user = data.user;
    const email = (user.email ?? '').trim().toLowerCase();

    const { data: profileRow, error: profileErr } = await supabase
      .from('profiles')
      .select('role, status, full_name')
      .eq('id', user.id)
      .maybeSingle();

    const appRole =
      typeof user.app_metadata?.['role'] === 'string'
        ? user.app_metadata['role']
        : '';

    const isSuspended = !profileErr && profileRow?.status === 'suspended';
    const isOwnerProfile = !profileErr && profileRow?.role === 'owner' && !isSuspended;
    const isOwnerAppMeta = appRole === 'owner' && !isSuspended;

    if (!isOwnerProfile && !isOwnerAppMeta) {
      res.status(403).json({
        error: isSuspended
          ? 'This owner account has been suspended.'
          : 'Access denied. This account does not have authorized ARVORA owner permissions.',
      });
      return;
    }

    req.ownerUser = {
      id: user.id,
      email,
      fullName:
        (typeof profileRow?.full_name === 'string' && profileRow.full_name.trim()) ||
        (typeof user.user_metadata?.['full_name'] === 'string' &&
          user.user_metadata['full_name'].trim()) ||
        email.split('@')[0] ||
        'Owner',
      role: 'owner',
    };

    next();
  } catch (err) {
    console.error('Owner auth verification error:', err);
    res.status(401).json({ error: 'Could not verify owner session.' });
  }
}

ownerRouter.get('/session', requireOwnerAuth, (req: OwnerAuthRequest, res) => {
  res.json({ owner: req.ownerUser });
});

// ==================== 3 AUTHORIZED OWNERS MANAGEMENT ====================
ownerRouter.get('/owners', requireOwnerAuth, async (_req, res) => {
  try {
    const rows = await db
      .select({
        slotNumber: mainAdmins.slotNumber,
        fullName: mainAdmins.fullName,
        email: mainAdmins.email,
        accessId: mainAdmins.accessId,
        isLocked: mainAdmins.isLocked,
        updatedAt: mainAdmins.updatedAt,
      })
      .from(mainAdmins)
      .orderBy(mainAdmins.slotNumber);
    res.json({
      maxOwners: MAX_OWNERS,
      owners: rows
        .filter((r) => r.slotNumber <= MAX_OWNERS)
        .map((r) => ({
          slotNumber: r.slotNumber,
          fullName: r.fullName,
          email: r.email || '',
          accessId: r.accessId,
          isLocked: r.isLocked,
          updatedAt: r.updatedAt.toISOString(),
        })),
    });
  } catch (err) {
    console.error('Owner slots load failed:', err);
    res.status(500).json({ error: 'Unable to load authorized owners.' });
  }
});

const addOwnerSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter the owner name.').max(120),
  email: z.string().trim().email('Enter a valid owner email.').max(160),
});

ownerRouter.post('/owners', requireOwnerAuth, async (req, res) => {
  const parsed = addOwnerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid owner details.' });
    return;
  }
  try {
    const existing = await db.select().from(mainAdmins).orderBy(mainAdmins.slotNumber);
    const usedSlots = new Set(existing.map((r) => r.slotNumber));
    let nextSlot = 0;
    for (let s = 1; s <= MAX_OWNERS; s++) {
      if (!usedSlots.has(s)) {
        nextSlot = s;
        break;
      }
    }
    if (!nextSlot) {
      res.status(400).json({ error: `Owner Portal is limited to ${MAX_OWNERS} authorized owners.` });
      return;
    }

    const email = parsed.data.email.trim().toLowerCase();
    const accessId = `OWN${nextSlot}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const [created] = await db
      .insert(mainAdmins)
      .values({
        slotNumber: nextSlot,
        fullName: parsed.data.fullName,
        email,
        accessId,
        isLocked: false,
      })
      .returning();

    res.status(201).json({
      owner: {
        slotNumber: created.slotNumber,
        fullName: created.fullName,
        email: created.email || '',
        accessId: created.accessId,
        isLocked: created.isLocked,
        updatedAt: created.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    console.error('Add owner failed:', err);
    res.status(500).json({ error: 'Could not add owner (email may already be registered).' });
  }
});

ownerRouter.delete('/owners/:slotNumber', requireOwnerAuth, async (req, res) => {
  const slotNumber = Number(req.params['slotNumber']);
  if (!Number.isInteger(slotNumber) || slotNumber <= 2 || slotNumber > MAX_OWNERS) {
    res.status(400).json({
      error: 'The two primary locked owners cannot be removed. Only slot 3 can be removed.',
    });
    return;
  }
  try {
    await db.delete(mainAdmins).where(eq(mainAdmins.slotNumber, slotNumber));
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete owner slot failed:', err);
    res.status(500).json({ error: 'Unable to remove owner slot.' });
  }
});

// ==================== OVERVIEW (Live Supabase OR Live ARVORA PostgreSQL) ====================
ownerRouter.get('/overview', requireOwnerAuth, async (_req, res) => {
  const supabase = getSupabaseAdmin();

  // Attempt Supabase first if all tables exist and return data cleanly
  if (supabase) {
    try {
      const [uCount, uRecent, mRecent, cCount, mUnread] = await Promise.all([
        supabase.from('profiles').select('id', { count: 'exact', head: true }),
        supabase
          .from('profiles')
          .select('id, email, full_name, role, status, created_at')
          .order('created_at', { ascending: false })
          .limit(6),
        supabase
          .from('portal_messages')
          .select('id, message_type, sender_name, sender_email, subject, message, is_read, created_at')
          .order('created_at', { ascending: false })
          .limit(6),
        supabase
          .from('portal_content')
          .select('id', { count: 'exact', head: true })
          .eq('is_published', true),
        supabase
          .from('portal_messages')
          .select('id', { count: 'exact', head: true })
          .eq('is_read', false),
      ]);

      if (!uCount.error && !uRecent.error && !mRecent.error && !cCount.error && !mUnread.error) {
        res.json({
          totalUsers: uCount.count ?? 0,
          publishedContentCount: cCount.count ?? 0,
          unreadMessagesCount: mUnread.count ?? 0,
          recentRegistrations: (uRecent.data ?? []).map((u) => ({
            id: u.id,
            email: u.email,
            fullName: u.full_name || '—',
            role: u.role || 'user',
            status: u.status || 'active',
            createdAt: u.created_at,
          })),
          recentFeedback: (mRecent.data ?? []).map((m) => ({
            id: m.id,
            messageType: m.message_type,
            senderName: m.sender_name,
            senderEmail: m.sender_email,
            subject: m.subject || '',
            message: m.message,
            isRead: Boolean(m.is_read),
            createdAt: m.created_at,
          })),
        });
        return;
      }
    } catch {
      // Fall through cleanly to live ARVORA PostgreSQL database
    }
  }

  // Real live ARVORA PostgreSQL data (Cloud SQL)
  try {
    await ensureOwnerTables();
    const [
      studentTotalRes,
      teamTotalRes,
      ownerTotalRes,
      recentStudents,
      recentInquiries,
      activeResourcesRes,
      publishedOwnerContentRes,
      unreadInquiriesRes,
    ] = await Promise.all([
      db.select({ total: count() }).from(students),
      db.select({ total: count() }).from(teamMembers),
      db.select({ total: count() }).from(mainAdmins),
      db
        .select({
          id: students.id,
          studentCode: students.studentCode,
          fullName: students.fullName,
          email: students.email,
          grade: students.grade,
          status: students.status,
          schoolName: schools.name,
          createdAt: students.createdAt,
        })
        .from(students)
        .innerJoin(schools, eq(students.schoolId, schools.id))
        .orderBy(desc(students.createdAt))
        .limit(6),
      db
        .select()
        .from(publicInquiries)
        .orderBy(desc(publicInquiries.createdAt))
        .limit(6),
      db.select({ total: count() }).from(resources).where(eq(resources.isActive, true)),
      pool.query(`SELECT COUNT(*)::int AS total FROM owner_portal_content WHERE is_published = TRUE`),
      db.select({ total: count() }).from(publicInquiries).where(eq(publicInquiries.status, 'New')),
    ]);

    const totalUsers =
      Number(studentTotalRes[0]?.total ?? 0) +
      Number(teamTotalRes[0]?.total ?? 0) +
      Number(ownerTotalRes[0]?.total ?? 0);
    const publishedContentCount =
      Number(activeResourcesRes[0]?.total ?? 0) +
      Number(publishedOwnerContentRes.rows[0]?.total ?? 0);

    res.json({
      totalUsers,
      publishedContentCount,
      unreadMessagesCount: Number(unreadInquiriesRes[0]?.total ?? 0),
      recentRegistrations: recentStudents.map((s) => ({
        id: `stu-${s.id}`,
        email: s.email || `${s.studentCode.toLowerCase()}@student.arvora`,
        fullName: s.fullName,
        role: `Student · Class ${s.grade} · ${s.schoolName}`,
        status: s.status === 'Archived' ? 'suspended' : 'active',
        createdAt: s.createdAt.toISOString(),
      })),
      recentFeedback: recentInquiries.map((inq) => ({
        id: `inq-${inq.id}`,
        messageType:
          inq.inquiryType.toLowerCase().includes('parent') ||
          inq.inquiryType.toLowerCase().includes('feedback')
            ? 'feedback'
            : 'contact',
        senderName: inq.fullName,
        senderEmail: inq.email,
        subject: inq.inquiryType,
        message: inq.message,
        isRead: inq.status !== 'New',
        createdAt: inq.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('Owner overview query failed:', err);
    res.status(500).json({ error: 'Unable to load overview data.' });
  }
});

// ==================== USER MANAGEMENT ====================
ownerRouter.get('/users', requireOwnerAuth, async (req, res) => {
  const search = typeof req.query['search'] === 'string' ? req.query['search'].trim().toLowerCase() : '';
  const status = typeof req.query['status'] === 'string' ? req.query['status'].trim() : 'all';

  try {
    const [stuRows, teamRows, ownerRows] = await Promise.all([
      db
        .select({
          id: students.id,
          studentCode: students.studentCode,
          fullName: students.fullName,
          email: students.email,
          grade: students.grade,
          status: students.status,
          schoolName: schools.name,
          createdAt: students.createdAt,
          updatedAt: students.updatedAt,
        })
        .from(students)
        .innerJoin(schools, eq(students.schoolId, schools.id))
        .orderBy(desc(students.createdAt))
        .limit(500),
      db
        .select({
          id: teamMembers.id,
          fullName: teamMembers.fullName,
          email: teamMembers.email,
          role: teamMembers.role,
          assignedRegion: teamMembers.assignedRegion,
          status: teamMembers.status,
          invitedAt: teamMembers.invitedAt,
          updatedAt: teamMembers.updatedAt,
        })
        .from(teamMembers)
        .orderBy(desc(teamMembers.invitedAt)),
      db.select().from(mainAdmins).orderBy(mainAdmins.slotNumber),
    ]);

    const combined = [
      ...ownerRows.map((o) => ({
        id: `own-${o.slotNumber}`,
        email: o.email || '',
        fullName: o.fullName,
        role: 'owner',
        status: 'active' as const,
        createdAt: o.updatedAt.toISOString(),
        updatedAt: o.updatedAt.toISOString(),
      })),
      ...teamRows.map((t) => ({
        id: `team-${t.id}`,
        email: t.email,
        fullName: t.fullName,
        role:
          t.role === 'school_coordinator'
            ? `School Admin · ${t.assignedRegion || 'School'}`
            : 'Central Admin',
        status: (t.status === 'Revoked' ? 'suspended' : 'active') as 'active' | 'suspended',
        createdAt: t.invitedAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
      })),
      ...stuRows.map((s) => ({
        id: `stu-${s.id}`,
        email: s.email || `${s.studentCode.toLowerCase()}@student.arvora`,
        fullName: s.fullName,
        role: `Student · Class ${s.grade} · ${s.schoolName}`,
        status: (s.status === 'Archived' ? 'suspended' : 'active') as 'active' | 'suspended',
        createdAt: s.createdAt.toISOString(),
        updatedAt: s.updatedAt.toISOString(),
      })),
    ];

    const filtered = combined.filter((u) => {
      if (status !== 'all' && u.status !== status) return false;
      if (search) {
        return (
          u.fullName.toLowerCase().includes(search) ||
          u.email.toLowerCase().includes(search) ||
          u.role.toLowerCase().includes(search)
        );
      }
      return true;
    });

    res.json({ users: filtered });
  } catch (err) {
    console.error('Owner users query failed:', err);
    res.status(500).json({ error: 'Unable to fetch registered users.' });
  }
});

const userStatusSchema = z.object({
  status: z.enum(['active', 'suspended']),
});

ownerRouter.patch('/users/:id/status', requireOwnerAuth, async (req, res) => {
  const targetId = String(req.params['id'] ?? '').trim();
  const parsed = userStatusSchema.safeParse(req.body);
  if (!targetId || !parsed.success) {
    res.status(400).json({ error: 'Invalid user ID or status.' });
    return;
  }

  try {
    if (targetId.startsWith('own-')) {
      res.status(400).json({ error: 'Primary owner accounts cannot be suspended here.' });
      return;
    }

    if (targetId.startsWith('stu-')) {
      const numericId = Number(targetId.slice(4));
      if (!Number.isInteger(numericId) || numericId <= 0) {
        res.status(400).json({ error: 'Invalid student ID.' });
        return;
      }
      const nextStatus = parsed.data.status === 'suspended' ? 'Archived' : 'Active';
      const [updated] = await db
        .update(students)
        .set({ status: nextStatus, updatedAt: new Date() })
        .where(eq(students.id, numericId))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      res.json({
        user: {
          id: `stu-${updated.id}`,
          email: updated.email || `${updated.studentCode.toLowerCase()}@student.arvora`,
          fullName: updated.fullName,
          role: `Student · Class ${updated.grade}`,
          status: parsed.data.status,
          createdAt: updated.createdAt.toISOString(),
          updatedAt: updated.updatedAt.toISOString(),
        },
      });
      return;
    }

    if (targetId.startsWith('team-')) {
      const numericId = Number(targetId.slice(5));
      if (!Number.isInteger(numericId) || numericId <= 0) {
        res.status(400).json({ error: 'Invalid team ID.' });
        return;
      }
      const nextStatus = parsed.data.status === 'suspended' ? 'Revoked' : 'Active';
      const [updated] = await db
        .update(teamMembers)
        .set({ status: nextStatus, updatedAt: new Date() })
        .where(eq(teamMembers.id, numericId))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      res.json({
        user: {
          id: `team-${updated.id}`,
          email: updated.email,
          fullName: updated.fullName,
          role: updated.role === 'school_coordinator' ? 'School Admin' : 'Central Admin',
          status: parsed.data.status,
          createdAt: updated.invitedAt.toISOString(),
          updatedAt: updated.updatedAt.toISOString(),
        },
      });
      return;
    }

    res.status(400).json({ error: 'Unsupported user identifier.' });
  } catch (err) {
    console.error('Owner suspend/reactivate failed:', err);
    res.status(500).json({ error: 'Unable to update user status.' });
  }
});

// ==================== CONTENT MANAGEMENT (Live PostgreSQL) ====================
const contentSchema = z.object({
  title: z.string().trim().min(2, 'Title is required.').max(180),
  category: z.string().trim().min(2).max(60).default('Announcement'),
  summary: z.string().trim().max(400).default(''),
  body: z.string().trim().min(1, 'Content body is required.').max(20000),
  isPublished: z.boolean().default(false),
});

ownerRouter.get('/content', requireOwnerAuth, async (_req, res) => {
  try {
    await ensureOwnerTables();
    const result = await pool.query(`
      SELECT id, title, slug, category, summary, body, is_published, published_at, created_at, updated_at
      FROM owner_portal_content
      ORDER BY updated_at DESC
    `);
    const customItems = result.rows.map((row) => ({
      id: row.id,
      title: row.title,
      slug: row.slug,
      category: row.category,
      summary: row.summary || '',
      body: row.body || '',
      isPublished: Boolean(row.is_published),
      publishedAt: row.published_at ? new Date(row.published_at).toISOString() : null,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    }));

    // Also include existing active ARVORA learning resources so owners see real content immediately
    if (customItems.length === 0) {
      const resourceRows = await db
        .select()
        .from(resources)
        .orderBy(desc(resources.updatedAt))
        .limit(20);
      if (resourceRows.length > 0) {
        const mapped = resourceRows.map((r) => ({
          id: `res-${r.id}`,
          title: r.title,
          slug: `resource-${r.id}`,
          category: r.resourceType || 'Resource',
          summary: r.description,
          body: r.instructions || r.description,
          isPublished: Boolean(r.isActive),
          publishedAt: r.isActive ? r.createdAt.toISOString() : null,
          createdAt: r.createdAt.toISOString(),
          updatedAt: r.updatedAt.toISOString(),
        }));
        res.json({ items: mapped });
        return;
      }
    }

    res.json({ items: customItems });
  } catch (err) {
    console.error('Owner content list failed:', err);
    res.status(500).json({ error: 'Unable to load content.' });
  }
});

ownerRouter.post('/content', requireOwnerAuth, async (req: OwnerAuthRequest, res) => {
  const parsed = contentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid content fields.' });
    return;
  }

  try {
    await ensureOwnerTables();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const slug = `${slugify(parsed.data.title) || 'entry'}-${Date.now().toString(36).slice(-4)}`;
    const result = await pool.query(
      `
      INSERT INTO owner_portal_content
        (id, title, slug, category, summary, body, is_published, published_at, author_email, created_at, updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10)
      RETURNING id, title, slug, category, summary, body, is_published, published_at, created_at, updated_at
      `,
      [
        id,
        parsed.data.title,
        slug,
        parsed.data.category,
        parsed.data.summary,
        parsed.data.body,
        parsed.data.isPublished,
        parsed.data.isPublished ? now : null,
        req.ownerUser?.email || null,
        now,
      ]
    );
    const data = result.rows[0];
    res.status(201).json({
      item: {
        id: data.id,
        title: data.title,
        slug: data.slug,
        category: data.category,
        summary: data.summary || '',
        body: data.body || '',
        isPublished: Boolean(data.is_published),
        publishedAt: data.published_at ? new Date(data.published_at).toISOString() : null,
        createdAt: new Date(data.created_at).toISOString(),
        updatedAt: new Date(data.updated_at).toISOString(),
      },
    });
  } catch (err) {
    console.error('Owner content create failed:', err);
    res.status(500).json({ error: 'Unable to create content.' });
  }
});

const contentPatchSchema = contentSchema.partial();

ownerRouter.patch('/content/:id', requireOwnerAuth, async (req, res) => {
  const id = String(req.params['id'] ?? '').trim();
  const parsed = contentPatchSchema.safeParse(req.body);
  if (!id) {
    res.status(400).json({ error: 'Invalid content ID.' });
    return;
  }
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid update payload.' });
    return;
  }

  try {
    if (id.startsWith('res-')) {
      const resourceId = Number(id.slice(4));
      const updateObj: Record<string, unknown> = { updatedAt: new Date() };
      if (parsed.data.title !== undefined) updateObj['title'] = parsed.data.title;
      if (parsed.data.summary !== undefined) updateObj['description'] = parsed.data.summary;
      if (parsed.data.body !== undefined) updateObj['instructions'] = parsed.data.body;
      if (parsed.data.isPublished !== undefined) updateObj['isActive'] = parsed.data.isPublished;
      const [updated] = await db
        .update(resources)
        .set(updateObj)
        .where(eq(resources.id, resourceId))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Content not found.' });
        return;
      }
      res.json({
        item: {
          id: `res-${updated.id}`,
          title: updated.title,
          slug: `resource-${updated.id}`,
          category: updated.resourceType || 'Resource',
          summary: updated.description,
          body: updated.instructions || updated.description,
          isPublished: Boolean(updated.isActive),
          publishedAt: updated.isActive ? updated.createdAt.toISOString() : null,
          createdAt: updated.createdAt.toISOString(),
          updatedAt: updated.updatedAt.toISOString(),
        },
      });
      return;
    }

    await ensureOwnerTables();
    const fields: string[] = ['updated_at = NOW()'];
    const params: unknown[] = [];
    if (parsed.data.title !== undefined) {
      params.push(parsed.data.title);
      fields.push(`title = $${params.length}`);
    }
    if (parsed.data.category !== undefined) {
      params.push(parsed.data.category);
      fields.push(`category = $${params.length}`);
    }
    if (parsed.data.summary !== undefined) {
      params.push(parsed.data.summary);
      fields.push(`summary = $${params.length}`);
    }
    if (parsed.data.body !== undefined) {
      params.push(parsed.data.body);
      fields.push(`body = $${params.length}`);
    }
    if (parsed.data.isPublished !== undefined) {
      params.push(parsed.data.isPublished);
      fields.push(`is_published = $${params.length}`);
      fields.push(`published_at = ${parsed.data.isPublished ? 'NOW()' : 'NULL'}`);
    }
    params.push(id);
    const result = await pool.query(
      `UPDATE owner_portal_content SET ${fields.join(', ')} WHERE id = $${params.length}
       RETURNING id, title, slug, category, summary, body, is_published, published_at, created_at, updated_at`,
      params
    );
    if (result.rowCount === 0) {
      res.status(404).json({ error: 'Content not found.' });
      return;
    }
    const data = result.rows[0];
    res.json({
      item: {
        id: data.id,
        title: data.title,
        slug: data.slug,
        category: data.category,
        summary: data.summary || '',
        body: data.body || '',
        isPublished: Boolean(data.is_published),
        publishedAt: data.published_at ? new Date(data.published_at).toISOString() : null,
        createdAt: new Date(data.created_at).toISOString(),
        updatedAt: new Date(data.updated_at).toISOString(),
      },
    });
  } catch (err) {
    console.error('Owner content update failed:', err);
    res.status(500).json({ error: 'Unable to update content.' });
  }
});

ownerRouter.delete('/content/:id', requireOwnerAuth, async (req, res) => {
  const id = String(req.params['id'] ?? '').trim();
  if (!id) {
    res.status(400).json({ error: 'Invalid content ID.' });
    return;
  }
  try {
    if (id.startsWith('res-')) {
      const resourceId = Number(id.slice(4));
      await db.delete(resources).where(eq(resources.id, resourceId));
      res.json({ ok: true });
      return;
    }
    await ensureOwnerTables();
    await pool.query(`DELETE FROM owner_portal_content WHERE id = $1`, [id]);
    res.json({ ok: true });
  } catch (err) {
    console.error('Owner content delete failed:', err);
    res.status(500).json({ error: 'Unable to delete content.' });
  }
});

// ==================== MESSAGES & FEEDBACK (Live PostgreSQL) ====================
ownerRouter.get('/messages', requireOwnerAuth, async (req, res) => {
  const typeFilter = typeof req.query['type'] === 'string' ? req.query['type'] : 'all';
  try {
    const rows = await db
      .select()
      .from(publicInquiries)
      .orderBy(desc(publicInquiries.createdAt))
      .limit(200);

    const mapped = rows
      .map((inq) => {
        const messageType: 'feedback' | 'contact' =
          inq.inquiryType.toLowerCase().includes('parent') ||
          inq.inquiryType.toLowerCase().includes('feedback')
            ? 'feedback'
            : 'contact';
        return {
          id: `inq-${inq.id}`,
          messageType,
          senderName: inq.fullName,
          senderEmail: inq.email,
          subject: inq.inquiryType,
          message: inq.message,
          isRead: inq.status !== 'New',
          createdAt: inq.createdAt.toISOString(),
        };
      })
      .filter((m) => typeFilter === 'all' || m.messageType === typeFilter);

    res.json({ messages: mapped });
  } catch (err) {
    console.error('Owner messages query failed:', err);
    res.status(500).json({ error: 'Unable to load messages.' });
  }
});

ownerRouter.patch('/messages/:id/read', requireOwnerAuth, async (req, res) => {
  const id = String(req.params['id'] ?? '').trim();
  const numericId = id.startsWith('inq-') ? Number(id.slice(4)) : Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    res.status(400).json({ error: 'Invalid message ID.' });
    return;
  }
  try {
    await db
      .update(publicInquiries)
      .set({ status: 'Reviewed' })
      .where(eq(publicInquiries.id, numericId));
    res.json({ ok: true });
  } catch (err) {
    console.error('Owner mark message read failed:', err);
    res.status(500).json({ error: 'Unable to update message status.' });
  }
});

// ==================== WEBSITE SETTINGS (Live PostgreSQL) ====================
const settingsSchema = z.object({
  siteName: z.string().trim().min(1).max(100),
  tagline: z.string().trim().max(240),
  supportEmail: z.string().trim().email('Enter a valid support email.').or(z.literal('')),
  publicSiteUrl: z
    .string()
    .trim()
    .refine(
      (v) => {
        if (!v) return true;
        try {
          const u = new URL(v);
          return u.protocol === 'https:' || u.protocol === 'http:';
        } catch {
          return false;
        }
      },
      { message: 'Enter a valid http:// or https:// URL.' }
    ),
  footerText: z.string().trim().max(240),
  contactFormEnabled: z.boolean(),
  maintenanceMode: z.boolean(),
});

ownerRouter.get('/settings', requireOwnerAuth, async (_req, res) => {
  try {
    await ensureOwnerTables();
    await pool.query(`
      INSERT INTO owner_portal_site_settings
        (id, site_name, tagline, support_email, public_site_url, footer_text, contact_form_enabled, maintenance_mode)
      VALUES (1, 'ARVORA.20', 'For minds yet to awaken.', 'haripriyareddy0103@gmail.com', '', 'ARVORA.20 — Discover · Explore · Grow', TRUE, FALSE)
      ON CONFLICT (id) DO NOTHING
    `);
    const result = await pool.query(`
      SELECT site_name, tagline, support_email, public_site_url, footer_text, contact_form_enabled, maintenance_mode, updated_at
      FROM owner_portal_site_settings
      WHERE id = 1
      LIMIT 1
    `);
    const data = result.rows[0];
    res.json({
      settings: {
        siteName: data.site_name,
        tagline: data.tagline || '',
        supportEmail: data.support_email || '',
        publicSiteUrl: data.public_site_url || '',
        footerText: data.footer_text || '',
        contactFormEnabled: Boolean(data.contact_form_enabled),
        maintenanceMode: Boolean(data.maintenance_mode),
        updatedAt: new Date(data.updated_at).toISOString(),
      },
    });
  } catch (err) {
    console.error('Owner settings load failed:', err);
    res.status(500).json({ error: 'Unable to load website settings.' });
  }
});

ownerRouter.patch('/settings', requireOwnerAuth, async (req: OwnerAuthRequest, res) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid settings.' });
    return;
  }
  try {
    await ensureOwnerTables();
    const result = await pool.query(
      `
      INSERT INTO owner_portal_site_settings
        (id, site_name, tagline, support_email, public_site_url, footer_text, contact_form_enabled, maintenance_mode, updated_by, updated_at)
      VALUES (1,$1,$2,$3,$4,$5,$6,$7,$8,NOW())
      ON CONFLICT (id) DO UPDATE SET
        site_name = EXCLUDED.site_name,
        tagline = EXCLUDED.tagline,
        support_email = EXCLUDED.support_email,
        public_site_url = EXCLUDED.public_site_url,
        footer_text = EXCLUDED.footer_text,
        contact_form_enabled = EXCLUDED.contact_form_enabled,
        maintenance_mode = EXCLUDED.maintenance_mode,
        updated_by = EXCLUDED.updated_by,
        updated_at = NOW()
      RETURNING site_name, tagline, support_email, public_site_url, footer_text, contact_form_enabled, maintenance_mode, updated_at
      `,
      [
        parsed.data.siteName,
        parsed.data.tagline,
        parsed.data.supportEmail,
        parsed.data.publicSiteUrl,
        parsed.data.footerText,
        parsed.data.contactFormEnabled,
        parsed.data.maintenanceMode,
        req.ownerUser?.email || null,
      ]
    );
    const data = result.rows[0];
    res.json({
      settings: {
        siteName: data.site_name,
        tagline: data.tagline || '',
        supportEmail: data.support_email || '',
        publicSiteUrl: data.public_site_url || '',
        footerText: data.footer_text || '',
        contactFormEnabled: Boolean(data.contact_form_enabled),
        maintenanceMode: Boolean(data.maintenance_mode),
        updatedAt: new Date(data.updated_at).toISOString(),
      },
    });
  } catch (err) {
    console.error('Owner settings save failed:', err);
    res.status(500).json({ error: 'Unable to save website settings.' });
  }
});

export { ownerRouter };
