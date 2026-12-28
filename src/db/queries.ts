import { and, count, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  activities,
  activityAssignments,
  auditLogs,
  consentRecords,
  guardians,
  interests,
  journeyMilestones,
  learningJourneys,
  mainAdmins,
  notifications,
  opportunities,
  profiles,
  progressRecords,
  publicInquiries,
  resourceAssignments,
  resources,
  schoolAssignments,
  schools,
  schoolVisits,
  studentGuardians,
  studentInterests,
  students,
  studentSubmissions,
  teamMembers,
} from './schema.ts';

const FOUNDER_EMAIL = (process.env['FOUNDER_EMAIL'] || 'haripriyareddy0103@gmail.com')
  .trim()
  .toLowerCase();

export type ProfileRecord = typeof profiles.$inferSelect;

function dbError(message: string, cause: unknown): Error {
  console.error(message, cause);
  return new Error('Database operation failed. Please try again.', { cause });
}

export async function logAudit(params: {
  actorProfileId?: number | null;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  summary: string;
}) {
  try {
    await db.insert(auditLogs).values({
      actorProfileId: params.actorProfileId ?? null,
      actorEmail: params.actorEmail,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId != null ? String(params.entityId) : null,
      summary: params.summary,
    });
  } catch (err) {
    console.error('Failed to write audit log:', err);
  }
}

export async function createNotification(params: {
  title: string;
  message: string;
  category: string;
  relatedEntityType?: string;
  relatedEntityId?: number;
}) {
  try {
    await db.insert(notifications).values({
      title: params.title,
      message: params.message,
      category: params.category,
      relatedEntityType: params.relatedEntityType ?? null,
      relatedEntityId: params.relatedEntityId ?? null,
    });
  } catch (err) {
    console.error('Failed to write notification:', err);
  }
}

export async function getOrCreateProfile(
  uid: string,
  email: string,
  displayName?: string,
  avatarUrl?: string
): Promise<ProfileRecord> {
  try {
    const normalizedEmail = email.trim().toLowerCase();
    const existing = await db.select().from(profiles).where(eq(profiles.uid, uid)).limit(1);

    let assignedRole = 'viewer';
    if (normalizedEmail === FOUNDER_EMAIL) {
      assignedRole = 'super_admin';
    } else if (normalizedEmail) {
      const [mainRow] = await db
        .select()
        .from(mainAdmins)
        .where(eq(mainAdmins.email, normalizedEmail))
        .limit(1);
      if (mainRow) {
        assignedRole = 'super_admin';
      } else {
        const [member] = await db
          .select()
          .from(teamMembers)
          .where(eq(teamMembers.email, normalizedEmail))
          .limit(1);
        if (member && member.status === 'Active') {
          assignedRole = member.role;
        }
      }
    }

    const finalRole = existing[0]
      ? normalizedEmail === FOUNDER_EMAIL || assignedRole === 'super_admin'
        ? 'super_admin'
        : existing[0].role
      : assignedRole;

    const fullName =
      displayName?.trim() || existing[0]?.fullName || normalizedEmail.split('@')[0] || 'User';

    const [upserted] = await db
      .insert(profiles)
      .values({
        uid,
        email: normalizedEmail,
        fullName,
        role: finalRole,
        avatarUrl: avatarUrl ?? null,
      })
      .onConflictDoUpdate({
        target: profiles.uid,
        set: {
          email: normalizedEmail,
          fullName,
          role: finalRole,
          avatarUrl: avatarUrl ?? existing[0]?.avatarUrl ?? null,
          updatedAt: new Date(),
        },
      })
      .returning();

    // Sync team_members profile linkage if invited
    if (normalizedEmail) {
      await db
        .update(teamMembers)
        .set({ profileId: upserted.id, updatedAt: new Date() })
        .where(eq(teamMembers.email, normalizedEmail));
    }

    return upserted;
  } catch (error) {
    throw dbError('Database profile upsert failed:', error);
  }
}

export async function generateUniqueSchoolCode(): Promise<{
  schoolCode: string;
  registrationSlug: string;
}> {
  const [res] = await db.select({ total: count() }).from(schools);
  const seq = 1001 + Number(res?.total ?? 0);
  const rand = Math.floor(10 + Math.random() * 89);
  const schoolCode = `ARV-SCH-${seq}`;
  const registrationSlug = `sch-${seq}-${rand}`;
  const exists = await db
    .select({ id: schools.id })
    .from(schools)
    .where(or(eq(schools.schoolCode, schoolCode), eq(schools.registrationSlug, registrationSlug)))
    .limit(1);
  if (exists.length > 0) {
    const suffix = Date.now().toString().slice(-4);
    return {
      schoolCode: `ARV-SCH-${suffix}${rand}`,
      registrationSlug: `sch-${suffix}-${rand}`,
    };
  }
  return { schoolCode, registrationSlug };
}

export async function generateUniqueStudentCode(): Promise<string> {
  const [res] = await db.select({ total: count() }).from(students);
  const seq = 2001 + Number(res?.total ?? 0);
  const code = `ARV-STU-${seq}`;
  const exists = await db
    .select({ id: students.id })
    .from(students)
    .where(eq(students.studentCode, code))
    .limit(1);
  if (exists.length > 0) {
    return `ARV-STU-${Date.now().toString().slice(-5)}`;
  }
  return code;
}

export async function getPublicInterests() {
  try {
    const rows = await db
      .select()
      .from(interests)
      .where(eq(interests.isActive, true))
      .orderBy(interests.sortOrder, interests.name);
    return rows;
  } catch (error) {
    throw dbError('Failed to fetch public interests:', error);
  }
}

export async function getAllInterestsWithCounts() {
  try {
    const allInterests = await db
      .select()
      .from(interests)
      .orderBy(interests.sortOrder, interests.name);
    const countsRows = await db
      .select({
        interestId: studentInterests.interestId,
        total: count(),
      })
      .from(studentInterests)
      .groupBy(studentInterests.interestId);
    const countMap = new Map<number, number>();
    for (const row of countsRows) {
      countMap.set(row.interestId, Number(row.total));
    }
    return allInterests.map((item) => ({
      ...item,
      studentCount: countMap.get(item.id) ?? 0,
    }));
  } catch (error) {
    throw dbError('Failed to fetch interests with counts:', error);
  }
}

export async function getDashboardOverview() {
  try {
    const [
      schoolsTotalRow,
      studentsTotalRow,
      interestsTotalRow,
      activeJourneysRow,
      studentFollowUpsRow,
      schoolFollowUpsRow,
      resourcesAssignedRow,
      activitiesCompletedRow,
    ] = await Promise.all([
      db.select({ total: count() }).from(schools),
      db.select({ total: count() }).from(students),
      db.select({ total: count() }).from(interests).where(eq(interests.isActive, true)),
      db
        .select({ total: count() })
        .from(learningJourneys)
        .where(eq(learningJourneys.status, 'Active')),
      db
        .select({ total: count() })
        .from(students)
        .where(eq(students.followUpRequired, true)),
      db
        .select({ total: count() })
        .from(schools)
        .where(eq(schools.followUpRequired, true)),
      db.select({ total: count() }).from(resourceAssignments),
      db
        .select({ total: count() })
        .from(activities)
        .where(eq(activities.status, 'Completed')),
    ]);

    const interestCounts = await db
      .select({
        name: interests.name,
        domainGroup: interests.domainGroup,
        count: sql<number>`count(${studentInterests.id})::int`,
      })
      .from(interests)
      .leftJoin(studentInterests, eq(studentInterests.interestId, interests.id))
      .groupBy(interests.id, interests.name, interests.domainGroup)
      .orderBy(desc(sql`count(${studentInterests.id})`), interests.name);

    const journeyStagesRaw = await db
      .select({
        stage: learningJourneys.currentStage,
        count: sql<number>`count(${learningJourneys.id})::int`,
      })
      .from(learningJourneys)
      .groupBy(learningJourneys.currentStage);

    const stageOrder = [
      'Discovery',
      'Exploration',
      'Practice',
      'Creation',
      'Exposure',
      'Reflection',
    ];
    const stageMap = new Map<string, number>();
    for (const row of journeyStagesRaw) {
      stageMap.set(row.stage, Number(row.count));
    }
    const journeyStatusDistribution = stageOrder.map((stage) => ({
      stage,
      count: stageMap.get(stage) ?? 0,
    }));

    const recentSchools = await listSchools({});
    const recentStudents = await listStudents({ limit: 6 });

    const upcomingActsRows = await db
      .select({
        id: activities.id,
        title: activities.title,
        deadline: activities.deadline,
        status: activities.status,
        schoolName: schools.name,
        interestName: interests.name,
      })
      .from(activities)
      .leftJoin(schools, eq(activities.schoolId, schools.id))
      .leftJoin(interests, eq(activities.interestId, interests.id))
      .orderBy(desc(activities.createdAt))
      .limit(5);

    const recentTeamActivity = await db
      .select({
        id: auditLogs.id,
        actorEmail: auditLogs.actorEmail,
        action: auditLogs.action,
        entityType: auditLogs.entityType,
        summary: auditLogs.summary,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(8);

    return {
      stats: {
        totalSchools: Number(schoolsTotalRow[0]?.total ?? 0),
        totalStudents: Number(studentsTotalRow[0]?.total ?? 0),
        totalInterests: Number(interestsTotalRow[0]?.total ?? 0),
        activeJourneys: Number(activeJourneysRow[0]?.total ?? 0),
        followUpsNeeded:
          Number(studentFollowUpsRow[0]?.total ?? 0) + Number(schoolFollowUpsRow[0]?.total ?? 0),
        resourcesAssigned: Number(resourcesAssignedRow[0]?.total ?? 0),
        activitiesCompleted: Number(activitiesCompletedRow[0]?.total ?? 0),
      },
      interestDistribution: interestCounts.filter((i) => i.count > 0).slice(0, 10),
      journeyStatusDistribution,
      recentSchools: recentSchools.slice(0, 5),
      recentStudents: recentStudents.slice(0, 6),
      upcomingActivities: upcomingActsRows.map((a) => ({
        id: a.id,
        title: a.title,
        deadline: a.deadline,
        status: a.status,
        schoolName: a.schoolName ?? 'All Partner Schools',
        interestName: a.interestName ?? 'General Discovery',
      })),
      topInterests: interestCounts.slice(0, 6),
      recentTeamActivity: recentTeamActivity.map((log) => ({
        ...log,
        createdAt: log.createdAt.toISOString(),
      })),
    };
  } catch (error) {
    throw dbError('Failed to load dashboard overview:', error);
  }
}

export async function listSchools(filters: {
  search?: string;
  state?: string;
  district?: string;
  status?: string;
}) {
  try {
    const conditions = [];
    if (filters.search && filters.search.trim()) {
      const q = `%${filters.search.trim()}%`;
      conditions.push(
        or(
          ilike(schools.name, q),
          ilike(schools.schoolCode, q),
          ilike(schools.cityVillage, q),
          ilike(schools.district, q)
        )
      );
    }
    if (filters.state && filters.state !== 'All') {
      conditions.push(eq(schools.state, filters.state));
    }
    if (filters.district && filters.district !== 'All') {
      conditions.push(eq(schools.district, filters.district));
    }
    if (filters.status && filters.status !== 'All') {
      conditions.push(eq(schools.status, filters.status));
    }

    const schoolRows =
      conditions.length > 0
        ? await db
            .select()
            .from(schools)
            .where(and(...conditions))
            .orderBy(desc(schools.createdAt))
        : await db.select().from(schools).orderBy(desc(schools.createdAt));

    const [studentCounts, visitCounts] = await Promise.all([
      db
        .select({ schoolId: students.schoolId, total: count() })
        .from(students)
        .groupBy(students.schoolId),
      db
        .select({ schoolId: schoolVisits.schoolId, total: count() })
        .from(schoolVisits)
        .groupBy(schoolVisits.schoolId),
    ]);

    const sMap = new Map<number, number>();
    for (const r of studentCounts) sMap.set(r.schoolId, Number(r.total));
    const vMap = new Map<number, number>();
    for (const r of visitCounts) vMap.set(r.schoolId, Number(r.total));

    return schoolRows.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      studentCount: sMap.get(row.id) ?? 0,
      visitCount: vMap.get(row.id) ?? 0,
    }));
  } catch (error) {
    throw dbError('Failed to list schools:', error);
  }
}

export async function getSchoolProfileDetail(schoolId: number) {
  try {
    const [school] = await db.select().from(schools).where(eq(schools.id, schoolId)).limit(1);
    if (!school) return null;

    const [visitsRows, studentsList, actRows, resRows] = await Promise.all([
      db
        .select()
        .from(schoolVisits)
        .where(eq(schoolVisits.schoolId, schoolId))
        .orderBy(desc(schoolVisits.visitDate), desc(schoolVisits.createdAt)),
      listStudents({ schoolId }),
      db
        .select({
          id: activities.id,
          title: activities.title,
          status: activities.status,
          deadline: activities.deadline,
          gradeRange: activities.gradeRange,
          interestName: interests.name,
        })
        .from(activities)
        .leftJoin(interests, eq(activities.interestId, interests.id))
        .where(eq(activities.schoolId, schoolId))
        .orderBy(desc(activities.createdAt)),
      db
        .select({
          id: resources.id,
          title: resources.title,
          resourceType: resources.resourceType,
          difficultyLevel: resources.difficultyLevel,
          language: resources.language,
          assignedAt: resourceAssignments.assignedAt,
        })
        .from(resourceAssignments)
        .innerJoin(resources, eq(resourceAssignments.resourceId, resources.id))
        .where(eq(resourceAssignments.schoolId, schoolId))
        .orderBy(desc(resourceAssignments.assignedAt)),
    ]);

    const gradeCounts = new Map<number, number>();
    for (const g of [5, 6, 7, 8, 9]) gradeCounts.set(g, 0);
    const interestCounts = new Map<string, number>();
    const journeyCounts = new Map<string, number>();

    for (const st of studentsList) {
      gradeCounts.set(st.grade, (gradeCounts.get(st.grade) ?? 0) + 1);
      if (st.primaryInterestName) {
        interestCounts.set(
          st.primaryInterestName,
          (interestCounts.get(st.primaryInterestName) ?? 0) + 1
        );
      }
      for (const add of st.additionalInterests) {
        interestCounts.set(add, (interestCounts.get(add) ?? 0) + 1);
      }
      journeyCounts.set(st.journeyStage, (journeyCounts.get(st.journeyStage) ?? 0) + 1);
    }

    return {
      school: {
        ...school,
        createdAt: school.createdAt.toISOString(),
        studentCount: studentsList.length,
        visitCount: visitsRows.length,
      },
      students: studentsList,
      visits: visitsRows.map((v) => ({ ...v, createdAt: v.createdAt.toISOString() })),
      gradeDistribution: [5, 6, 7, 8, 9].map((g) => ({
        grade: `Grade ${g}`,
        count: gradeCounts.get(g) ?? 0,
      })),
      interestDistribution: Array.from(interestCounts.entries())
        .map(([name, c]) => ({ name, count: c }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 8),
      activities: actRows.map((a) => ({
        ...a,
        interestName: a.interestName ?? 'General Discovery',
      })),
      resourcesShared: resRows.map((r) => ({
        ...r,
        assignedAt: r.assignedAt.toISOString(),
      })),
      journeyBreakdown: [
        'Discovery',
        'Exploration',
        'Practice',
        'Creation',
        'Exposure',
        'Reflection',
      ].map((stage) => ({
        stage,
        count: journeyCounts.get(stage) ?? 0,
      })),
    };
  } catch (error) {
    throw dbError('Failed to fetch school profile:', error);
  }
}

export async function listStudents(filters: {
  search?: string;
  schoolId?: number;
  grade?: number;
  interestId?: number;
  status?: string;
  limit?: number;
}) {
  try {
    const conditions = [];
    if (filters.schoolId) conditions.push(eq(students.schoolId, filters.schoolId));
    if (filters.grade) conditions.push(eq(students.grade, filters.grade));
    if (filters.status && filters.status !== 'All') {
      conditions.push(eq(students.status, filters.status));
    }
    if (filters.search && filters.search.trim()) {
      const q = `%${filters.search.trim()}%`;
      conditions.push(or(ilike(students.fullName, q), ilike(students.studentCode, q)));
    }
    if (filters.interestId) {
      const matchingStudentIds = await db
        .select({ studentId: studentInterests.studentId })
        .from(studentInterests)
        .where(eq(studentInterests.interestId, filters.interestId));
      const ids = matchingStudentIds.map((m) => m.studentId);
      if (ids.length === 0) return [];
      conditions.push(inArray(students.id, ids));
    }

    const baseQuery = db
      .select({
        id: students.id,
        studentCode: students.studentCode,
        schoolId: students.schoolId,
        schoolName: schools.name,
        schoolCode: schools.schoolCode,
        fullName: students.fullName,
        grade: students.grade,
        age: students.age,
        primaryInterestId: students.primaryInterestId,
        primaryInterestName: interests.name,
        enjoymentNote: students.enjoymentNote,
        exploreNote: students.exploreNote,
        aspirations: students.aspirations,
        consentStatus: students.consentStatus,
        journeyStage: students.journeyStage,
        status: students.status,
        followUpRequired: students.followUpRequired,
        isSample: students.isSample,
        createdAt: students.createdAt,
      })
      .from(students)
      .innerJoin(schools, eq(students.schoolId, schools.id))
      .leftJoin(interests, eq(students.primaryInterestId, interests.id));

    const filtered =
      conditions.length > 0
        ? await baseQuery
            .where(and(...conditions))
            .orderBy(desc(students.createdAt))
            .limit(filters.limit ?? 200)
        : await baseQuery.orderBy(desc(students.createdAt)).limit(filters.limit ?? 200);

    if (filtered.length === 0) return [];

    const studentIds = filtered.map((s) => s.id);
    const interestJoins = await db
      .select({
        studentId: studentInterests.studentId,
        name: interests.name,
        isPrimary: studentInterests.isPrimary,
      })
      .from(studentInterests)
      .innerJoin(interests, eq(studentInterests.interestId, interests.id))
      .where(inArray(studentInterests.studentId, studentIds));

    const addMap = new Map<number, string[]>();
    for (const j of interestJoins) {
      if (!j.isPrimary) {
        const list = addMap.get(j.studentId) ?? [];
        list.push(j.name);
        addMap.set(j.studentId, list);
      }
    }

    return filtered.map((s) => ({
      ...s,
      primaryInterestName: s.primaryInterestName ?? 'Exploring',
      additionalInterests: addMap.get(s.id) ?? [],
      createdAt: s.createdAt.toISOString(),
    }));
  } catch (error) {
    throw dbError('Failed to list students:', error);
  }
}

export async function createStudentRecord(input: {
  schoolId: number;
  fullName: string;
  email?: string;
  grade: number;
  age?: number | null;
  primaryInterestId?: number | null;
  additionalInterestIds?: number[];
  enjoymentNote?: string;
  exploreNote?: string;
  aspirations?: string;
  guardianName?: string;
  guardianPhone?: string;
  consentGranted: boolean;
  method: string;
  actorEmail: string;
  actorProfileId?: number | null;
}) {
  try {
    const studentCode = await generateUniqueStudentCode();
    const consentStatus = input.consentGranted ? 'Granted' : 'Pending';
    const primaryId = input.primaryInterestId && input.primaryInterestId > 0 ? input.primaryInterestId : null;

    const [created] = await db
      .insert(students)
      .values({
        studentCode,
        schoolId: input.schoolId,
        fullName: input.fullName.trim(),
        email: input.email?.trim().toLowerCase() || null,
        grade: input.grade,
        age: input.age ?? null,
        primaryInterestId: primaryId,
        enjoymentNote: input.enjoymentNote?.trim() || null,
        exploreNote: input.exploreNote?.trim() || null,
        aspirations: input.aspirations?.trim() || null,
        consentStatus,
        consentVerifiedAt: input.consentGranted ? new Date() : null,
        journeyStage: 'Discovery',
        status: 'New',
        followUpRequired: !input.consentGranted,
        isSample: false,
      })
      .returning();

    const uniqueInterests = Array.from(
      new Set([...(primaryId ? [primaryId] : []), ...(input.additionalInterestIds ?? [])])
    );

    if (uniqueInterests.length > 0) {
      await db.insert(studentInterests).values(
        uniqueInterests.map((interestId) => ({
          studentId: created.id,
          interestId,
          isPrimary: primaryId !== null && interestId === primaryId,
          discoveryReason:
            primaryId !== null && interestId === primaryId
              ? input.enjoymentNote?.trim() || 'Shared during registration'
              : null,
        }))
      );
    }

    // Create initial flexible Discovery learning journey when an interest is selected
    if (primaryId !== null) {
      const [interestRow] = await db
        .select({ name: interests.name })
        .from(interests)
        .where(eq(interests.id, primaryId))
        .limit(1);

      const [journey] = await db
        .insert(learningJourneys)
        .values({
          studentId: created.id,
          interestId: primaryId,
          title: `${interestRow?.name ?? 'Interest'} Discovery Path`,
          currentStage: 'Discovery',
          status: 'Active',
          nextRecommendedAction: 'Coordinator welcome conversation and starter activity',
        })
        .returning();

      await db.insert(journeyMilestones).values({
        journeyId: journey.id,
        stage: 'Discovery',
        title: 'Initial Interest Profile Recorded',
        description: 'Captured student curiosity profile and started guided discovery.',
        status: 'Completed',
        completedAt: new Date(),
      });
    }

    if (input.guardianName?.trim()) {
      const [guardian] = await db
        .insert(guardians)
        .values({
          fullName: input.guardianName.trim(),
          contactPhone: input.guardianPhone?.trim() || null,
          relationship: 'Parent / Guardian',
        })
        .returning();

      await db.insert(studentGuardians).values({
        studentId: created.id,
        guardianId: guardian.id,
        isPrimary: true,
        authorizedToView: true,
      });
    }

    await db.insert(consentRecords).values({
      studentId: created.id,
      guardianName: input.guardianName?.trim() || 'Guardian Consent Pending',
      consentScope: 'Student interest profile and guided learning journey',
      status: consentStatus,
      method: input.method,
    });

    await createNotification({
      title: 'New student registered',
      message: `${created.fullName} (${created.studentCode}) joined Grade ${created.grade}.`,
      category: 'Registration',
      relatedEntityType: 'student',
      relatedEntityId: created.id,
    });

    await logAudit({
      actorProfileId: input.actorProfileId,
      actorEmail: input.actorEmail,
      action: 'STUDENT_REGISTERED',
      entityType: 'student',
      entityId: created.id,
      summary: `Registered ${created.studentCode} via ${input.method}`,
    });

    return created;
  } catch (error) {
    throw dbError('Failed to register student:', error);
  }
}

export async function getStudentDetail(studentId: number) {
  try {
    const [student] = await db
      .select({
        id: students.id,
        studentCode: students.studentCode,
        schoolId: students.schoolId,
        schoolName: schools.name,
        schoolCode: schools.schoolCode,
        fullName: students.fullName,
        grade: students.grade,
        age: students.age,
        enjoymentNote: students.enjoymentNote,
        exploreNote: students.exploreNote,
        aspirations: students.aspirations,
        consentStatus: students.consentStatus,
        journeyStage: students.journeyStage,
        status: students.status,
        followUpRequired: students.followUpRequired,
        isSample: students.isSample,
        createdAt: students.createdAt,
      })
      .from(students)
      .innerJoin(schools, eq(students.schoolId, schools.id))
      .where(eq(students.id, studentId))
      .limit(1);

    if (!student) return null;

    const [interestRows, journeys, observations, assignedResources, assignedActs, consents] =
      await Promise.all([
        db
          .select({
            id: interests.id,
            name: interests.name,
            isPrimary: studentInterests.isPrimary,
            discoveryReason: studentInterests.discoveryReason,
          })
          .from(studentInterests)
          .innerJoin(interests, eq(studentInterests.interestId, interests.id))
          .where(eq(studentInterests.studentId, studentId)),
        db
          .select({
            id: learningJourneys.id,
            title: learningJourneys.title,
            currentStage: learningJourneys.currentStage,
            status: learningJourneys.status,
            nextRecommendedAction: learningJourneys.nextRecommendedAction,
            guideNotes: learningJourneys.guideNotes,
            interestName: interests.name,
            updatedAt: learningJourneys.updatedAt,
          })
          .from(learningJourneys)
          .innerJoin(interests, eq(learningJourneys.interestId, interests.id))
          .where(eq(learningJourneys.studentId, studentId)),
        db
          .select()
          .from(progressRecords)
          .where(eq(progressRecords.studentId, studentId))
          .orderBy(desc(progressRecords.recordedAt)),
        db
          .select({
            id: resources.id,
            title: resources.title,
            resourceType: resources.resourceType,
            difficultyLevel: resources.difficultyLevel,
            status: resourceAssignments.status,
          })
          .from(resourceAssignments)
          .innerJoin(resources, eq(resourceAssignments.resourceId, resources.id))
          .where(eq(resourceAssignments.studentId, studentId)),
        db
          .select({
            id: activities.id,
            title: activities.title,
            status: activityAssignments.status,
            deadline: activities.deadline,
          })
          .from(activityAssignments)
          .innerJoin(activities, eq(activityAssignments.activityId, activities.id))
          .where(eq(activityAssignments.studentId, studentId)),
        db
          .select()
          .from(consentRecords)
          .where(eq(consentRecords.studentId, studentId))
          .orderBy(desc(consentRecords.recordedAt)),
      ]);

    const journeyIds = journeys.map((j) => j.id);
    const milestones =
      journeyIds.length > 0
        ? await db
            .select()
            .from(journeyMilestones)
            .where(inArray(journeyMilestones.journeyId, journeyIds))
            .orderBy(journeyMilestones.createdAt)
        : [];

    return {
      student: { ...student, createdAt: student.createdAt.toISOString() },
      interests: interestRows,
      journeys: journeys.map((j) => ({
        ...j,
        updatedAt: j.updatedAt.toISOString(),
        milestones: milestones
          .filter((m) => m.journeyId === j.id)
          .map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })),
      })),
      observations: observations.map((o) => ({ ...o, recordedAt: o.recordedAt.toISOString() })),
      assignedResources,
      assignedActivities: assignedActs,
      consents: consents.map((c) => ({ ...c, recordedAt: c.recordedAt.toISOString() })),
    };
  } catch (error) {
    throw dbError('Failed to fetch student profile:', error);
  }
}

export async function getModulesOverviewData() {
  try {
    const [
      journeyRows,
      resourceRows,
      activityRows,
      opportunityRows,
      teamRows,
      notificationRows,
      inquiryRows,
      submissionRows,
      auditRows,
    ] = await Promise.all([
      db
        .select({
          id: learningJourneys.id,
          title: learningJourneys.title,
          currentStage: learningJourneys.currentStage,
          status: learningJourneys.status,
          nextRecommendedAction: learningJourneys.nextRecommendedAction,
          studentName: students.fullName,
          studentCode: students.studentCode,
          schoolName: schools.name,
          interestName: interests.name,
          updatedAt: learningJourneys.updatedAt,
        })
        .from(learningJourneys)
        .innerJoin(students, eq(learningJourneys.studentId, students.id))
        .innerJoin(schools, eq(students.schoolId, schools.id))
        .innerJoin(interests, eq(learningJourneys.interestId, interests.id))
        .orderBy(desc(learningJourneys.updatedAt)),
      db
        .select({
          id: resources.id,
          title: resources.title,
          description: resources.description,
          gradeRange: resources.gradeRange,
          difficultyLevel: resources.difficultyLevel,
          language: resources.language,
          resourceType: resources.resourceType,
          externalUrl: resources.externalUrl,
          interestName: interests.name,
        })
        .from(resources)
        .leftJoin(interests, eq(resources.interestId, interests.id))
        .orderBy(desc(resources.createdAt)),
      db
        .select({
          id: activities.id,
          title: activities.title,
          description: activities.description,
          gradeRange: activities.gradeRange,
          deadline: activities.deadline,
          status: activities.status,
          interestName: interests.name,
          schoolName: schools.name,
        })
        .from(activities)
        .leftJoin(interests, eq(activities.interestId, interests.id))
        .leftJoin(schools, eq(activities.schoolId, schools.id))
        .orderBy(desc(activities.createdAt)),
      db
        .select({
          id: opportunities.id,
          name: opportunities.name,
          category: opportunities.category,
          description: opportunities.description,
          eligibility: opportunities.eligibility,
          location: opportunities.location,
          deadline: opportunities.deadline,
          isVerified: opportunities.isVerified,
          interestName: interests.name,
        })
        .from(opportunities)
        .leftJoin(interests, eq(opportunities.interestId, interests.id))
        .orderBy(desc(opportunities.createdAt)),
      db.select().from(teamMembers).orderBy(desc(teamMembers.invitedAt)),
      db.select().from(notifications).orderBy(desc(notifications.createdAt)).limit(30),
      db.select().from(publicInquiries).orderBy(desc(publicInquiries.createdAt)).limit(25),
      db
        .select({
          id: studentSubmissions.id,
          title: studentSubmissions.title,
          studentName: students.fullName,
          consentApproved: studentSubmissions.consentApproved,
          submittedAt: studentSubmissions.submittedAt,
        })
        .from(studentSubmissions)
        .innerJoin(students, eq(studentSubmissions.studentId, students.id))
        .orderBy(desc(studentSubmissions.submittedAt))
        .limit(20),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(30),
    ]);

    const teamSchoolAssignments = await db
      .select({
        teamMemberId: schoolAssignments.teamMemberId,
        schoolName: schools.name,
      })
      .from(schoolAssignments)
      .innerJoin(schools, eq(schoolAssignments.schoolId, schools.id));

    const assignMap = new Map<number, string[]>();
    for (const a of teamSchoolAssignments) {
      const list = assignMap.get(a.teamMemberId) ?? [];
      list.push(a.schoolName);
      assignMap.set(a.teamMemberId, list);
    }

    return {
      journeys: journeyRows.map((j) => ({ ...j, updatedAt: j.updatedAt.toISOString() })),
      resources: resourceRows.map((r) => ({ ...r, interestName: r.interestName ?? 'General' })),
      activities: activityRows.map((a) => ({
        ...a,
        interestName: a.interestName ?? 'General',
        schoolName: a.schoolName ?? 'All Partner Schools',
      })),
      opportunities: opportunityRows.map((o) => ({
        ...o,
        interestName: o.interestName ?? 'All Interests',
      })),
      team: teamRows.map((t) => ({
        ...t,
        invitedAt: t.invitedAt.toISOString(),
        assignedSchools: assignMap.get(t.id) ?? [],
      })),
      notifications: notificationRows.map((n) => ({ ...n, createdAt: n.createdAt.toISOString() })),
      inquiries: inquiryRows.map((q) => ({ ...q, createdAt: q.createdAt.toISOString() })),
      submissions: submissionRows.map((s) => ({ ...s, submittedAt: s.submittedAt.toISOString() })),
      auditLogs: auditRows.map((l) => ({ ...l, createdAt: l.createdAt.toISOString() })),
    };
  } catch (error) {
    throw dbError('Failed to fetch module overview data:', error);
  }
}
