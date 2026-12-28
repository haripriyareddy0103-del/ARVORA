import crypto from 'crypto';
import { count, eq, isNull } from 'drizzle-orm';
import { db } from './index.ts';
import {
  activities,
  activityAssignments,
  auditLogs,
  consentRecords,
  interests,
  journeyMilestones,
  learningJourneys,
  mainAdmins,
  notifications,
  opportunities,
  progressRecords,
  publicInquiries,
  resourceAssignments,
  resources,
  schoolAssignments,
  schools,
  schoolVisits,
  studentInterests,
  students,
  studentSubmissions,
  teamMembers,
} from './schema.ts';
import { ensureTelanganaSchoolsSeeded } from './telanganaSchools.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runIdempotentSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

function makePermanentCode(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

async function ensureTwoMainAdmins(): Promise<void> {
  const existing = await db.select().from(mainAdmins);
  const bySlot = new Map(existing.map((r) => [r.slotNumber, r]));
  const founderEmail = (process.env['FOUNDER_EMAIL'] || 'haripriyareddy0103@gmail.com')
    .trim()
    .toLowerCase();

  if (!bySlot.has(1)) {
    await db
      .insert(mainAdmins)
      .values({
        slotNumber: 1,
        accessId: makePermanentCode('ARV-M1'),
        fullName: 'Main Admin 1 (Owner)',
        email: founderEmail,
        isLocked: false,
      })
      .onConflictDoNothing();
  }
  if (!bySlot.has(2)) {
    await db
      .insert(mainAdmins)
      .values({
        slotNumber: 2,
        accessId: makePermanentCode('ARV-M2'),
        fullName: 'Main Admin 2',
        email: null,
        isLocked: false,
      })
      .onConflictDoNothing();
  }
}

async function ensureStudentEmails(): Promise<void> {
  const missing = await db
    .select({ id: students.id, studentCode: students.studentCode })
    .from(students)
    .where(isNull(students.email));
  for (const st of missing) {
    await db
      .update(students)
      .set({ email: `${st.studentCode.toLowerCase()}@student.arvora.example` })
      .where(eq(students.id, st.id));
  }
}

async function ensureFiveMainAdmins(): Promise<void> {
  const founderEmail = (process.env['FOUNDER_EMAIL'] || 'haripriyareddy0103@gmail.com')
    .trim()
    .toLowerCase();
  const existing = await db.select().from(teamMembers);
  const superAdmins = existing.filter((m) => m.role === 'super_admin' && m.status === 'Active');

  // Ensure every admin row has a permanent accessCode
  for (let i = 0; i < existing.length; i++) {
    const m = existing[i];
    if (!m.accessCode) {
      await db
        .update(teamMembers)
        .set({ accessCode: makePermanentCode(`ARV-A${(i % 5) + 1}`), updatedAt: new Date() })
        .where(eq(teamMembers.id, m.id));
    }
  }

  if (superAdmins.length >= 5) return;

  // Upgrade existing non-founder team members up to 5 admins if present
  let current = superAdmins.length;
  for (const m of existing) {
    if (current >= 5) break;
    if (m.role !== 'super_admin' && m.role !== 'school_coordinator') {
      await db
        .update(teamMembers)
        .set({ role: 'super_admin', status: 'Active', updatedAt: new Date() })
        .where(eq(teamMembers.id, m.id));
      current++;
    }
  }

  // Fill any remaining slots up to 5
  const defaults = [
    { fullName: 'Haripriya Reddy (Admin 1)', email: founderEmail, region: 'All Regions · Founder' },
    { fullName: 'Admin 2', email: 'admin2.arvora@example.org', region: 'School Outreach' },
    { fullName: 'Admin 3', email: 'admin3.arvora@example.org', region: 'Student Discovery' },
    { fullName: 'Admin 4', email: 'admin4.arvora@example.org', region: 'Learning Resources' },
    { fullName: 'Admin 5', email: 'admin5.arvora@example.org', region: 'Opportunities & Support' },
  ];
  const existingEmails = new Set(existing.map((e) => e.email.toLowerCase()));
  for (let idx = 0; idx < defaults.length; idx++) {
    const d = defaults[idx];
    if (current >= 5) break;
    if (!existingEmails.has(d.email.toLowerCase())) {
      await db.insert(teamMembers).values({
        fullName: d.fullName,
        email: d.email.toLowerCase(),
        role: 'super_admin',
        accessCode: makePermanentCode(`ARV-A${idx + 1}`),
        assignedRegion: d.region,
        status: 'Active',
      });
      existingEmails.add(d.email.toLowerCase());
      current++;
    }
  }
}

async function runIdempotentSeed(): Promise<void> {
  const [interestCount] = await db.select({ total: count() }).from(interests);
  if (Number(interestCount?.total ?? 0) > 0) {
    await ensureTwoMainAdmins();
    await ensureFiveMainAdmins();
    await ensureStudentEmails();
    await ensureTelanganaSchoolsSeeded();
    return;
  }

  console.log('Seeding ARVORA.20 anonymized sample dataset...');

  const interestSeed = [
    {
      slug: 'art-creativity',
      name: 'Art and Creativity',
      domainGroup: 'Creative',
      description: 'Visual expression, collage, mixed media, and imaginative composition.',
      sortOrder: 1,
    },
    {
      slug: 'drawing-painting',
      name: 'Drawing and Painting',
      domainGroup: 'Creative',
      description: 'Sketching from observation, pencil shading, watercolours, and line studies.',
      sortOrder: 2,
    },
    {
      slug: 'writing-storytelling',
      name: 'Writing and Storytelling',
      domainGroup: 'Expression',
      description: 'Short fiction, oral storytelling, village chronicles, and personal essays.',
      sortOrder: 3,
    },
    {
      slug: 'reading-literature',
      name: 'Reading and Literature',
      domainGroup: 'Expression',
      description: 'Curiosity for books, poetry, folklore, and exploring new ideas in print.',
      sortOrder: 4,
    },
    {
      slug: 'music',
      name: 'Music',
      domainGroup: 'Creative',
      description: 'Rhythm, singing, local folk instruments, and sound exploration.',
      sortOrder: 5,
    },
    {
      slug: 'dance-performance',
      name: 'Dance and Performance',
      domainGroup: 'Creative',
      description: 'Movement, theatre, stage confidence, and expressive regional arts.',
      sortOrder: 6,
    },
    {
      slug: 'sports',
      name: 'Sports',
      domainGroup: 'Nature & Movement',
      description: 'Team games, athletics, stamina, sportsmanship, and physical play.',
      sortOrder: 7,
    },
    {
      slug: 'photography',
      name: 'Photography',
      domainGroup: 'Creative',
      description: 'Framing everyday life, light observation, and visual documentation.',
      sortOrder: 8,
    },
    {
      slug: 'nature-exploration',
      name: 'Nature and Exploration',
      domainGroup: 'Nature & Movement',
      description: 'Botany, insects, weather watching, ecology, and outdoor journaling.',
      sortOrder: 9,
    },
    {
      slug: 'communication',
      name: 'Communication',
      domainGroup: 'Expression',
      description: 'Listening deeply, asking thoughtful questions, and speaking clearly.',
      sortOrder: 10,
    },
    {
      slug: 'leadership',
      name: 'Leadership',
      domainGroup: 'Community',
      description: 'Organizing peers, empathy, group initiative, and shared responsibility.',
      sortOrder: 11,
    },
    {
      slug: 'entrepreneurship',
      name: 'Entrepreneurship',
      domainGroup: 'Community',
      description: 'Spotting everyday needs, creating small ventures, and resourcefulness.',
      sortOrder: 12,
    },
    {
      slug: 'making-building',
      name: 'Making and Building',
      domainGroup: 'Making & Design',
      description: 'Hands-on crafting, repairing, recycled engineering, and tinkering.',
      sortOrder: 13,
    },
    {
      slug: 'design',
      name: 'Design',
      domainGroup: 'Making & Design',
      description: 'Pattern making, thoughtful objects, spatial layouts, and problem solving.',
      sortOrder: 14,
    },
    {
      slug: 'history-culture',
      name: 'History and Culture',
      domainGroup: 'Community',
      description: 'Local heritage, crafts, oral histories, and understanding past communities.',
      sortOrder: 15,
    },
    {
      slug: 'social-awareness',
      name: 'Social Awareness',
      domainGroup: 'Community',
      description: 'Community wellbeing, water care, fairness, and helping neighbours.',
      sortOrder: 16,
    },
    {
      slug: 'other-interests',
      name: 'Other Interests',
      domainGroup: 'Open Discovery',
      description: 'Emerging curiosities that students bring in their own words.',
      sortOrder: 17,
    },
  ];

  const insertedInterests = await db.insert(interests).values(interestSeed).returning();
  const iBySlug = new Map(insertedInterests.map((i) => [i.slug, i.id]));

  const founderEmail = (process.env['FOUNDER_EMAIL'] || 'haripriyareddy0103@gmail.com')
    .trim()
    .toLowerCase();

  const teamSeed = await db
    .insert(teamMembers)
    .values([
      {
        fullName: 'Haripriya Reddy (Main Admin 1)',
        email: founderEmail,
        role: 'super_admin',
        assignedRegion: 'All Regions · Founder',
        status: 'Active',
      },
      {
        fullName: 'Meera Nair (Main Admin 2)',
        email: 'admin2.arvora@example.org',
        role: 'super_admin',
        assignedRegion: 'Telangana & Andhra Pradesh',
        status: 'Active',
      },
      {
        fullName: 'Rohan Deshmukh (Main Admin 3)',
        email: 'admin3.arvora@example.org',
        role: 'super_admin',
        assignedRegion: 'Maharashtra & Karnataka',
        status: 'Active',
      },
      {
        fullName: 'Kavitha Subramanian (Main Admin 4)',
        email: 'admin4.arvora@example.org',
        role: 'super_admin',
        assignedRegion: 'Tamil Nadu & Resources',
        status: 'Active',
      },
      {
        fullName: 'Arjun Verma (Main Admin 5)',
        email: 'admin5.arvora@example.org',
        role: 'super_admin',
        assignedRegion: 'Student Opportunities & Outreach',
        status: 'Active',
      },
    ])
    .returning();

  const schoolSeed = await db
    .insert(schools)
    .values([
      {
        schoolCode: 'ARV-SCH-1001',
        registrationSlug: 'devarkonda-valley',
        name: 'ZPHS Devarkonda Valley',
        address: 'Main Panchayat Road, Devarkonda Block',
        state: 'Telangana',
        district: 'Nalgonda',
        cityVillage: 'Devarkonda',
        schoolType: 'Government',
        contactPerson: 'Srinivas Rao (Headmaster)',
        contactPhone: '+91 90000 10101',
        contactEmail: 'zphs.devarkonda@example.org',
        gradesCovered: '5–9',
        approxStrength: 240,
        firstVisitDate: '2026-06-14',
        status: 'Active',
        followUpRequired: false,
        notes: 'Sample partner school with active drawing and nature journaling circles.',
        isSample: true,
      },
      {
        schoolCode: 'ARV-SCH-1002',
        registrationSlug: 'nallamala-foothills',
        name: 'Govt High School Nallamala Foothills',
        address: 'Forest Range Lane, Atmakur',
        state: 'Andhra Pradesh',
        district: 'Kurnool',
        cityVillage: 'Atmakur',
        schoolType: 'Government',
        contactPerson: 'Lakshmi Devi (Principal)',
        contactPhone: '+91 90000 10202',
        contactEmail: 'ghs.nallamala@example.org',
        gradesCovered: '5–9',
        approxStrength: 190,
        firstVisitDate: '2026-07-08',
        status: 'Active',
        followUpRequired: false,
        notes: 'Sample school focused on storytelling, ecology, and bamboo craft making.',
        isSample: true,
      },
      {
        schoolCode: 'ARV-SCH-1003',
        registrationSlug: 'grama-jyothi-gubbi',
        name: 'Grama Jyothi Aided School',
        address: 'Temple Tank Road, Gubbi Taluk',
        state: 'Karnataka',
        district: 'Tumakuru',
        cityVillage: 'Gubbi',
        schoolType: 'Government Aided',
        contactPerson: 'Prakash Murthy',
        contactPhone: '+91 90000 10303',
        contactEmail: 'grama.jyothi@example.org',
        gradesCovered: '5–8',
        approxStrength: 165,
        firstVisitDate: '2026-08-03',
        status: 'Follow-up Required',
        followUpRequired: true,
        followUpNotes: 'Confirm guardian consent sheets for 3 newly registered Grade 6 learners.',
        notes: 'Sample aided school awaiting follow-up visit for kit distribution.',
        isSample: true,
      },
      {
        schoolCode: 'ARV-SCH-1004',
        registrationSlug: 'sahyadri-vidya-kendra',
        name: 'Sahyadri Vidya Kendra',
        address: 'Hillside Ward 4, Satara District',
        state: 'Maharashtra',
        district: 'Satara',
        cityVillage: 'Medha',
        schoolType: 'Rural Private',
        contactPerson: 'Anjali Kulkarni',
        contactPhone: '+91 90000 10404',
        contactEmail: 'sahyadri.kendra@example.org',
        gradesCovered: '5–9',
        approxStrength: 210,
        firstVisitDate: '2026-09-12',
        status: 'Active',
        followUpRequired: false,
        notes: 'Sample school with enthusiastic robotics/making and history clubs.',
        isSample: true,
      },
      {
        schoolCode: 'ARV-SCH-1005',
        registrationSlug: 'kaveri-rural-pennagaram',
        name: 'Kaveri Rural High School',
        address: 'Riverbend Colony, Pennagaram',
        state: 'Tamil Nadu',
        district: 'Dharmapuri',
        cityVillage: 'Pennagaram',
        schoolType: 'Government',
        contactPerson: 'Selvam Natarajan',
        contactPhone: '+91 90000 10505',
        contactEmail: 'kaveri.rural@example.org',
        gradesCovered: '6–9',
        approxStrength: 155,
        firstVisitDate: '2026-10-20',
        status: 'Onboarding',
        followUpRequired: true,
        followUpNotes: 'Schedule first interactive discovery circle after mid-term exams.',
        notes: 'Sample onboarding school preparing student QR orientation.',
        isSample: true,
      },
      {
        schoolCode: 'ARV-SCH-1006',
        registrationSlug: 'vindhya-community-jadcherla',
        name: 'Vindhya Community Middle School',
        address: 'Station Road East, Jadcherla',
        state: 'Telangana',
        district: 'Mahabubnagar',
        cityVillage: 'Jadcherla',
        schoolType: 'Community',
        contactPerson: 'Farhan Siddiqui',
        contactPhone: '+91 90000 10606',
        contactEmail: 'vindhya.school@example.org',
        gradesCovered: '5–8',
        approxStrength: 140,
        firstVisitDate: '2026-11-05',
        status: 'Active',
        followUpRequired: false,
        notes: 'Sample community school exploring music, theatre, and photography.',
        isSample: true,
      },
    ])
    .returning();

  await db.insert(schoolAssignments).values([
    { teamMemberId: teamSeed[1].id, schoolId: schoolSeed[0].id, assignmentRole: 'Lead Coordinator' },
    { teamMemberId: teamSeed[1].id, schoolId: schoolSeed[1].id, assignmentRole: 'Lead Coordinator' },
    { teamMemberId: teamSeed[2].id, schoolId: schoolSeed[2].id, assignmentRole: 'Student Guide' },
    { teamMemberId: teamSeed[2].id, schoolId: schoolSeed[3].id, assignmentRole: 'Student Guide' },
  ]);

  await db.insert(schoolVisits).values([
    {
      schoolId: schoolSeed[0].id,
      visitDate: '2026-06-14',
      purpose: 'First Discovery Session',
      coordinatorName: 'Meera Nair (Sample)',
      studentsMet: 42,
      summary: 'Introduced ARVORA.20 curiosity circles; strong interest in sketching and nature journals.',
      followUpNeeded: false,
      nextVisitDate: '2026-08-20',
    },
    {
      schoolId: schoolSeed[0].id,
      visitDate: '2026-08-22',
      purpose: 'Drawing & Observation Workshop',
      coordinatorName: 'Meera Nair (Sample)',
      studentsMet: 36,
      summary: 'Distributed charcoal pencil starter packs and guided students through three-shape sketching.',
      followUpNeeded: false,
      nextVisitDate: '2026-12-10',
    },
    {
      schoolId: schoolSeed[1].id,
      visitDate: '2026-07-08',
      purpose: 'Orientation & Listening Circle',
      coordinatorName: 'Meera Nair (Sample)',
      studentsMet: 38,
      summary: 'Students shared stories about forest biodiversity and building small bamboo bridges.',
      followUpNeeded: false,
      nextVisitDate: '2026-11-18',
    },
    {
      schoolId: schoolSeed[2].id,
      visitDate: '2026-08-03',
      purpose: 'Initial School Introduction',
      coordinatorName: 'Rohan Deshmukh (Sample)',
      studentsMet: 29,
      summary: 'Met Grade 5–8 teachers and identified student clusters interested in reading and sports.',
      followUpNeeded: true,
      followUpNotes: 'Collect remaining paper guardian consent confirmations on next visit.',
      nextVisitDate: '2026-12-28',
    },
    {
      schoolId: schoolSeed[3].id,
      visitDate: '2026-09-12',
      purpose: 'Maker Lab Discovery Day',
      coordinatorName: 'Rohan Deshmukh (Sample)',
      studentsMet: 44,
      summary: 'Students built cardboard structures using recycled packaging and explained load ideas.',
      followUpNeeded: false,
      nextVisitDate: '2027-01-12',
    },
    {
      schoolId: schoolSeed[4].id,
      visitDate: '2026-10-20',
      purpose: 'Headmaster Partnership Meeting',
      coordinatorName: 'Founder Account',
      studentsMet: 0,
      summary: 'Discussed QR onboarding process, privacy commitments, and Grade 6–9 session dates.',
      followUpNeeded: true,
      followUpNotes: 'Share printed QR poster before January orientation.',
      nextVisitDate: '2027-01-08',
    },
    {
      schoolId: schoolSeed[5].id,
      visitDate: '2026-11-05',
      purpose: 'Community Storytelling Circle',
      coordinatorName: 'Meera Nair (Sample)',
      studentsMet: 31,
      summary: 'Students interviewed elders about local crafts and drafted short illustrated notes.',
      followUpNeeded: false,
      nextVisitDate: '2027-01-22',
    },
  ]);

  const studentDefs = [
    { name: 'Learner A-01 (Sample)', school: 0, grade: 7, age: 12, primary: 'drawing-painting', extra: ['nature-exploration', 'design'], stage: 'Creation', consent: 'Granted', followUp: false, enjoy: 'Sketching birds and leaf veins after school.', explore: 'Watercolour landscapes and poster design.', asp: 'Illustrate storybooks for younger children.' },
    { name: 'Learner A-02 (Sample)', school: 0, grade: 6, age: 11, primary: 'nature-exploration', extra: ['photography'], stage: 'Exploration', consent: 'Granted', followUp: false, enjoy: 'Identifying insects and trees near the tank bund.', explore: 'Keeping a seasonal field journal.', asp: 'Work with forest conservation teams.' },
    { name: 'Learner A-03 (Sample)', school: 0, grade: 8, age: 13, primary: 'writing-storytelling', extra: ['reading-literature', 'history-culture'], stage: 'Practice', consent: 'Granted', followUp: false, enjoy: 'Writing short dialogues and village myths.', explore: 'Editing and reading stories aloud.', asp: 'Become a regional journalist or writer.' },
    { name: 'Learner A-04 (Sample)', school: 0, grade: 5, age: 10, primary: 'music', extra: ['dance-performance'], stage: 'Discovery', consent: 'Granted', followUp: false, enjoy: 'Clapping rhythms and singing folk songs.', explore: 'Learning basic flute patterns.', asp: 'Compose music for community festivals.' },
    { name: 'Learner B-01 (Sample)', school: 1, grade: 8, age: 13, primary: 'making-building', extra: ['design', 'entrepreneurship'], stage: 'Creation', consent: 'Granted', followUp: false, enjoy: 'Making toy bridges and repairing broken torches.', explore: 'Simple solar lantern prototypes.', asp: 'Design practical tools for rural homes.' },
    { name: 'Learner B-02 (Sample)', school: 1, grade: 7, age: 12, primary: 'nature-exploration', extra: ['drawing-painting'], stage: 'Practice', consent: 'Granted', followUp: false, enjoy: 'Observing medicinal plants with grandparents.', explore: 'Drawing labeled botanical cards.', asp: 'Study agriculture and ecology.' },
    { name: 'Learner B-03 (Sample)', school: 1, grade: 9, age: 14, primary: 'leadership', extra: ['communication', 'social-awareness'], stage: 'Exposure', consent: 'Granted', followUp: false, enjoy: 'Helping younger students prepare for assemblies.', explore: 'Facilitating peer reading clubs.', asp: 'Lead community education initiatives.' },
    { name: 'Learner B-04 (Sample)', school: 1, grade: 6, age: 11, primary: 'sports', extra: ['leadership'], stage: 'Exploration', consent: 'Granted', followUp: false, enjoy: 'Long-distance running and kho-kho.', explore: 'Warm-up routines and teamwork drills.', asp: 'Coach school athletics.' },
    { name: 'Learner C-01 (Sample)', school: 2, grade: 6, age: 11, primary: 'reading-literature', extra: ['writing-storytelling'], stage: 'Discovery', consent: 'Pending', followUp: true, enjoy: 'Borrowing picture biographies from the library.', explore: 'Writing book reflections.', asp: 'Open a small village reading room.' },
    { name: 'Learner C-02 (Sample)', school: 2, grade: 7, age: 12, primary: 'art-creativity', extra: ['drawing-painting'], stage: 'Exploration', consent: 'Granted', followUp: false, enjoy: 'Paper folding and rangoli geometry.', explore: 'Origami sculptures and colour mixing.', asp: 'Teach craft and visual art.' },
    { name: 'Learner C-03 (Sample)', school: 2, grade: 8, age: 13, primary: 'entrepreneurship', extra: ['communication'], stage: 'Discovery', consent: 'Pending', followUp: true, enjoy: 'Tracking small seed-packet costs with family.', explore: 'Packaging ideas for local crafts.', asp: 'Build a sustainable village cooperative.' },
    { name: 'Learner D-01 (Sample)', school: 3, grade: 9, age: 14, primary: 'making-building', extra: ['design'], stage: 'Exposure', consent: 'Granted', followUp: false, enjoy: 'Building cardboard cranes and pulleys.', explore: 'Low-cost physics models.', asp: 'Study mechanical design.' },
    { name: 'Learner D-02 (Sample)', school: 3, grade: 7, age: 12, primary: 'history-culture', extra: ['writing-storytelling', 'photography'], stage: 'Practice', consent: 'Granted', followUp: false, enjoy: 'Asking elders about old stone stepwells.', explore: 'Documenting local stories with sketches.', asp: 'Preserve regional heritage.' },
    { name: 'Learner D-03 (Sample)', school: 3, grade: 5, age: 10, primary: 'drawing-painting', extra: ['art-creativity'], stage: 'Exploration', consent: 'Granted', followUp: false, enjoy: 'Drawing monsoon clouds and hills.', explore: 'Brush control and horizon shading.', asp: 'Paint murals in public spaces.' },
    { name: 'Learner E-01 (Sample)', school: 4, grade: 6, age: 11, primary: 'social-awareness', extra: ['nature-exploration'], stage: 'Discovery', consent: 'Pending', followUp: true, enjoy: 'Helping sort plastic and compost at home.', explore: 'Water-saving checklists.', asp: 'Work on clean water access.' },
    { name: 'Learner F-01 (Sample)', school: 5, grade: 8, age: 13, primary: 'photography', extra: ['art-creativity', 'history-culture'], stage: 'Reflection', consent: 'Granted', followUp: false, enjoy: 'Observing shadows and morning light.', explore: 'Visual storytelling series.', asp: 'Create documentary films.' },
    { name: 'Learner F-02 (Sample)', school: 5, grade: 7, age: 12, primary: 'dance-performance', extra: ['music', 'communication'], stage: 'Practice', consent: 'Granted', followUp: false, enjoy: 'Acting out short skits on friendship.', explore: 'Voice projection and movement.', asp: 'Run youth theatre workshops.' },
    { name: 'Learner F-03 (Sample)', school: 5, grade: 5, age: 10, primary: 'communication', extra: ['reading-literature'], stage: 'Exploration', consent: 'Granted', followUp: false, enjoy: 'Interviewing neighbours about their work.', explore: 'Preparing thoughtful questions.', asp: 'Host educational radio stories.' },
  ];

  const insertedStudents = [];
  for (let idx = 0; idx < studentDefs.length; idx++) {
    const d = studentDefs[idx];
    const primaryId = iBySlug.get(d.primary)!;
    const [st] = await db
      .insert(students)
      .values({
        studentCode: `ARV-STU-${2001 + idx}`,
        schoolId: schoolSeed[d.school].id,
        fullName: d.name,
        grade: d.grade,
        age: d.age,
        primaryInterestId: primaryId,
        enjoymentNote: d.enjoy,
        exploreNote: d.explore,
        aspirations: d.asp,
        consentStatus: d.consent,
        consentVerifiedAt: d.consent === 'Granted' ? new Date() : null,
        journeyStage: d.stage,
        status: d.followUp ? 'Follow-up Required' : 'Active',
        followUpRequired: d.followUp,
        isSample: true,
      })
      .returning();
    insertedStudents.push(st);

    const allSlugs = [d.primary, ...d.extra];
    await db.insert(studentInterests).values(
      allSlugs.map((slug) => ({
        studentId: st.id,
        interestId: iBySlug.get(slug)!,
        isPrimary: slug === d.primary,
        discoveryReason: slug === d.primary ? d.enjoy : null,
      }))
    );

    const [journey] = await db
      .insert(learningJourneys)
      .values({
        studentId: st.id,
        interestId: primaryId,
        title: `${insertedInterests.find((i) => i.id === primaryId)?.name} Pathway`,
        currentStage: d.stage,
        status: d.followUp ? 'Follow-up Required' : 'Active',
        nextRecommendedAction:
          d.stage === 'Discovery'
            ? 'Complete guardian confirmation and introduce starter activity.'
            : d.stage === 'Exploration'
              ? 'Assign beginner sketchbook or observation prompt.'
              : 'Review recent student artifact and share mentor note.',
      })
      .returning();

    await db.insert(journeyMilestones).values([
      {
        journeyId: journey.id,
        stage: 'Discovery',
        title: 'Interest discovery conversation',
        status: 'Completed',
        completedAt: new Date(),
      },
      {
        journeyId: journey.id,
        stage: d.stage,
        title: `Current focus: ${d.explore.slice(0, 46)}`,
        status: d.stage === 'Reflection' ? 'Completed' : 'In Progress',
      },
    ]);

    await db.insert(consentRecords).values({
      studentId: st.id,
      guardianName: 'Authorized Guardian (Sample)',
      consentScope: 'Interest discovery and guided learning profile',
      status: d.consent,
      method: 'Paper Verified',
    });

    if (idx < 6) {
      await db.insert(progressRecords).values({
        studentId: st.id,
        journeyId: journey.id,
        observationType: 'Observation',
        note: `Noticed quiet confidence and curiosity when sharing work on "${d.explore}".`,
        observedByName: 'Meera Nair (Sample)',
      });
    }
  }

  const resRows = await db
    .insert(resources)
    .values([
      {
        title: 'Drawing Objects Using Three Simple Shapes',
        description: 'Step-by-step printable guide turning everyday village tools into balanced line drawings.',
        interestId: iBySlug.get('drawing-painting')!,
        gradeRange: 'Grades 5–8',
        difficultyLevel: 'Beginner',
        language: 'English / Telugu',
        resourceType: 'PDF',
        instructions: 'Start lightly with circles, squares, and triangles before adding shadows.',
      },
      {
        title: 'Pocket Nature Field Journal Template',
        description: 'Guided prompts to observe local leaves, clouds, insects, and seasonal water levels.',
        interestId: iBySlug.get('nature-exploration')!,
        gradeRange: 'Grades 5–9',
        difficultyLevel: 'Beginner',
        language: 'Bilingual',
        resourceType: 'Activity Sheet',
        instructions: 'Record date, weather, one sketch, and two curious questions.',
      },
      {
        title: 'Recycled Cardboard Bridge Challenge',
        description: 'Hands-on building sheet exploring triangles, balance, and strength using household scraps.',
        interestId: iBySlug.get('making-building')!,
        gradeRange: 'Grades 6–9',
        difficultyLevel: 'Intermediate',
        language: 'English / Marathi',
        resourceType: 'PDF',
        instructions: 'Test how many pencils your paper bridge holds across two books.',
      },
      {
        title: 'Five Questions to Interview a Maker',
        description: 'Conversation guide helping students learn from artisans, farmers, nurses, or shopkeepers.',
        interestId: iBySlug.get('communication')!,
        gradeRange: 'Grades 5–9',
        difficultyLevel: 'Beginner',
        language: 'English / Hindi',
        resourceType: 'Activity Sheet',
        instructions: 'Listen without interrupting and summarize one surprise you heard.',
      },
      {
        title: 'Storyboarding a Two-Page Village Tale',
        description: 'Eight-panel starter framework combining simple captions and sketches.',
        interestId: iBySlug.get('writing-storytelling')!,
        gradeRange: 'Grades 5–8',
        difficultyLevel: 'Beginner',
        language: 'English / Kannada',
        resourceType: 'PDF',
        instructions: 'Plan a beginning curiosity, a small challenge, and a thoughtful ending.',
      },
      {
        title: 'Framing Light Without Expensive Cameras',
        description: 'Short visual guide on composition, rule of thirds, and telling stories through shadows.',
        interestId: iBySlug.get('photography')!,
        gradeRange: 'Grades 6–9',
        difficultyLevel: 'Intermediate',
        language: 'English',
        resourceType: 'Website',
        externalUrl: 'https://arvora.example.org/guides/framing-light',
      },
    ])
    .returning();

  await db.insert(resourceAssignments).values([
    { resourceId: resRows[0].id, schoolId: schoolSeed[0].id, studentId: insertedStudents[0].id, interestId: iBySlug.get('drawing-painting')!, status: 'Completed' },
    { resourceId: resRows[0].id, schoolId: schoolSeed[3].id, studentId: insertedStudents[13].id, interestId: iBySlug.get('drawing-painting')!, status: 'Assigned' },
    { resourceId: resRows[1].id, schoolId: schoolSeed[0].id, studentId: insertedStudents[1].id, interestId: iBySlug.get('nature-exploration')!, status: 'In Progress' },
    { resourceId: resRows[1].id, schoolId: schoolSeed[1].id, studentId: insertedStudents[5].id, interestId: iBySlug.get('nature-exploration')!, status: 'Completed' },
    { resourceId: resRows[2].id, schoolId: schoolSeed[1].id, studentId: insertedStudents[4].id, interestId: iBySlug.get('making-building')!, status: 'In Progress' },
    { resourceId: resRows[2].id, schoolId: schoolSeed[3].id, studentId: insertedStudents[11].id, interestId: iBySlug.get('making-building')!, status: 'Assigned' },
    { resourceId: resRows[4].id, schoolId: schoolSeed[0].id, studentId: insertedStudents[2].id, interestId: iBySlug.get('writing-storytelling')!, status: 'Completed' },
  ]);

  const actRows = await db
    .insert(activities)
    .values([
      {
        title: 'Observe and Sketch Something in Nature',
        description: 'Pick one leaf, flower, or seed pod and study its lines for 20 minutes.',
        interestId: iBySlug.get('nature-exploration')!,
        schoolId: schoolSeed[0].id,
        gradeRange: 'Grades 5–9',
        deadline: '2027-01-15',
        status: 'Active',
      },
      {
        title: 'Build a Mini Structure from Recycled Materials',
        description: 'Design a small shelf, bridge, or holder using cardboard and twine.',
        interestId: iBySlug.get('making-building')!,
        schoolId: schoolSeed[3].id,
        gradeRange: 'Grades 6–9',
        deadline: '2027-01-24',
        status: 'Upcoming',
      },
      {
        title: 'Interview Someone About Their Craft',
        description: 'Speak with an elder or artisan and write down three things you admired.',
        interestId: iBySlug.get('communication')!,
        schoolId: schoolSeed[5].id,
        gradeRange: 'Grades 5–8',
        deadline: '2026-12-10',
        status: 'Completed',
      },
      {
        title: 'Draw an Everyday Object Using Three Shapes',
        description: 'Practice seeing geometry inside kettles, baskets, or bicycles.',
        interestId: iBySlug.get('drawing-painting')!,
        schoolId: schoolSeed[0].id,
        gradeRange: 'Grades 5–8',
        deadline: '2026-11-28',
        status: 'Completed',
      },
      {
        title: 'Write a 200-Word Monsoon Story',
        description: 'Capture one sound, one smell, and one surprising moment from the rain.',
        interestId: iBySlug.get('writing-storytelling')!,
        schoolId: schoolSeed[1].id,
        gradeRange: 'Grades 6–9',
        deadline: '2027-02-05',
        status: 'Upcoming',
      },
    ])
    .returning();

  const assignRows = await db
    .insert(activityAssignments)
    .values([
      { activityId: actRows[3].id, studentId: insertedStudents[0].id, schoolId: schoolSeed[0].id, status: 'Completed', completedAt: new Date() },
      { activityId: actRows[0].id, studentId: insertedStudents[1].id, schoolId: schoolSeed[0].id, status: 'Submitted' },
      { activityId: actRows[2].id, studentId: insertedStudents[17].id, schoolId: schoolSeed[5].id, status: 'Completed', completedAt: new Date() },
    ])
    .returning();

  await db.insert(studentSubmissions).values([
    {
      activityAssignmentId: assignRows[0].id,
      studentId: insertedStudents[0].id,
      title: 'Clay Pot & Lantern Three-Shape Study',
      submissionText: 'Built with two ovals and one triangle before adding soft cross-hatching.',
      consentApproved: true,
    },
  ]);

  await db.insert(opportunities).values([
    {
      name: 'Young Illustrators Community Showcase',
      category: 'Exhibition',
      description: 'Regional non-competitive display celebrating observational sketches by Grade 5–9 learners.',
      interestId: iBySlug.get('drawing-painting')!,
      eligibility: 'Open to rural and government school students',
      ageRequirement: 'Ages 10–15',
      location: 'Hyderabad & Online Portfolio',
      deadline: '2027-02-20',
      isVerified: true,
    },
    {
      name: 'Weekend Bamboo & Paper Makers Workshop',
      category: 'Workshop',
      description: 'Hands-on session exploring tension, balance, and low-cost structural models.',
      interestId: iBySlug.get('making-building')!,
      eligibility: 'Students nominated by coordinators',
      ageRequirement: 'Grades 6–9',
      location: 'Satara District Hub',
      deadline: '2027-01-30',
      isVerified: true,
    },
    {
      name: 'National Nature Journal Fellowship',
      category: 'Mentorship',
      description: 'Monthly postcard-based mentorship connecting curious students with wildlife naturalists.',
      interestId: iBySlug.get('nature-exploration')!,
      eligibility: 'Interest in plants, birds, or local water care',
      ageRequirement: 'Ages 11–15',
      location: 'Remote / Mail-in',
      deadline: '2027-03-10',
      isVerified: true,
    },
    {
      name: 'Voices of the Village Storytelling Grant',
      category: 'Learning Event',
      description: 'Micro-grant providing printed booklets for schools documenting local oral histories.',
      interestId: iBySlug.get('writing-storytelling')!,
      eligibility: 'Partner school groups of 5–10 learners',
      ageRequirement: 'Grades 5–9',
      location: 'Pan-India (Regional Languages)',
      deadline: '2027-02-15',
      isVerified: true,
    },
  ]);

  await db.insert(notifications).values([
    {
      title: 'Follow-up pending at Grama Jyothi Aided School',
      message: 'Confirm guardian consent sheets for 2 newly onboarded learners before next activity.',
      category: 'Follow-up',
      relatedEntityType: 'school',
      relatedEntityId: schoolSeed[2].id,
    },
    {
      title: 'QR poster ready for Kaveri Rural High School',
      message: 'Share unique registration link sch-pennagaram before January orientation.',
      category: 'Visit',
      relatedEntityType: 'school',
      relatedEntityId: schoolSeed[4].id,
    },
    {
      title: 'Initial ARVORA.20 network dataset loaded',
      message: 'Anonymized sample schools, 18 learners, and 17 interest categories are ready for review.',
      category: 'System',
    },
  ]);

  await db.insert(auditLogs).values([
    {
      actorEmail: founderEmail,
      action: 'NETWORK_INITIALIZED',
      entityType: 'system',
      summary: 'Seeded 6 anonymized sample schools, 18 learners, and 17 interest categories',
    },
    {
      actorEmail: 'meera.coord@example.org',
      action: 'VISIT_LOGGED',
      entityType: 'school',
      entityId: String(schoolSeed[0].id),
      summary: 'Logged Drawing & Observation Workshop at ZPHS Devarkonda Valley',
    },
    {
      actorEmail: 'rohan.guide@example.org',
      action: 'CONSENT_FLAGGED',
      entityType: 'school',
      entityId: String(schoolSeed[2].id),
      summary: 'Marked follow-up required for pending guardian confirmations',
    },
  ]);

  await db.insert(publicInquiries).values([
    {
      inquiryType: 'School Partnership',
      fullName: 'Suresh Gowda (Sample)',
      email: 'suresh.school@example.org',
      organization: 'Govt Higher Primary School, Hassan',
      stateDistrict: 'Karnataka · Hassan',
      message: 'We have 95 students in Grades 5–7 and would love to invite a discovery visit.',
      status: 'New',
    },
    {
      inquiryType: 'Volunteer / Join Us',
      fullName: 'Priya Menon (Sample)',
      email: 'priya.volunteer@example.org',
      stateDistrict: 'Telangana · Hyderabad',
      message: 'I am an illustrator interested in running weekend drawing sessions for rural students.',
      status: 'Reviewed',
    },
  ]);

  await ensureTelanganaSchoolsSeeded();

  console.log('ARVORA.20 sample seed completed.');
}
