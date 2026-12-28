import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// 1. User profiles synced with Firebase Auth
export const profiles = pgTable(
  'profiles',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull(),
    fullName: text('full_name').notNull().default('Team Member'),
    role: text('role').notNull().default('viewer'),
    // Roles: super_admin | school_coordinator | student_guide | resource_manager | opportunity_coordinator | viewer | student | parent_guardian
    status: text('status').notNull().default('Active'),
    phone: text('phone'),
    avatarUrl: text('avatar_url'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('profiles_uid_idx').on(table.uid),
    index('profiles_email_idx').on(table.email),
  ]
);

// 2. Schools directory (Phase 2 core)
export const schools = pgTable(
  'schools',
  {
    id: serial('id').primaryKey(),
    schoolCode: text('school_code').notNull().unique(),
    registrationSlug: text('registration_slug').notNull().unique(),
    name: text('name').notNull(),
    address: text('address').notNull(),
    state: text('state').notNull(),
    district: text('district').notNull(),
    cityVillage: text('city_village').notNull(),
    schoolType: text('school_type').notNull().default('Government'),
    contactPerson: text('contact_person').notNull(),
    contactPhone: text('contact_phone'),
    contactEmail: text('contact_email'),
    gradesCovered: text('grades_covered').notNull().default('5–9'),
    approxStrength: integer('approx_strength').notNull().default(120),
    firstVisitDate: text('first_visit_date'),
    status: text('status').notNull().default('Active'), // Active | Onboarding | Follow-up Required | Paused
    followUpRequired: boolean('follow_up_required').notNull().default(false),
    followUpNotes: text('follow_up_notes'),
    notes: text('notes'),
    createdByProfileId: integer('created_by_profile_id').references(() => profiles.id),
    isSample: boolean('is_sample').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('schools_state_district_idx').on(table.state, table.district),
    index('schools_status_idx').on(table.status),
  ]
);

// 3. School visit history
export const schoolVisits = pgTable(
  'school_visits',
  {
    id: serial('id').primaryKey(),
    schoolId: integer('school_id')
      .notNull()
      .references(() => schools.id, { onDelete: 'cascade' }),
    visitDate: text('visit_date').notNull(),
    purpose: text('purpose').notNull(),
    coordinatorName: text('coordinator_name').notNull(),
    studentsMet: integer('students_met').notNull().default(0),
    summary: text('summary').notNull(),
    followUpNeeded: boolean('follow_up_needed').notNull().default(false),
    followUpNotes: text('follow_up_notes'),
    nextVisitDate: text('next_visit_date'),
    createdByProfileId: integer('created_by_profile_id').references(() => profiles.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('school_visits_school_idx').on(table.schoolId)]
);

// 4. Interest categories (flexible, editable by founder)
export const interests = pgTable(
  'interests',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull().unique(),
    description: text('description').notNull(),
    domainGroup: text('domain_group').notNull().default('Creative'),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  }
);

// 5. Students (anonymized sample records in dev; strict DPDP minimization)
export const students = pgTable(
  'students',
  {
    id: serial('id').primaryKey(),
    studentCode: text('student_code').notNull().unique(),
    schoolId: integer('school_id')
      .notNull()
      .references(() => schools.id, { onDelete: 'cascade' }),
    profileId: integer('profile_id').references(() => profiles.id),
    fullName: text('full_name').notNull(),
    email: text('email'),
    grade: integer('grade').notNull(), // 5–9
    age: integer('age'),
    primaryInterestId: integer('primary_interest_id').references(() => interests.id),
    enjoymentNote: text('enjoyment_note'),
    exploreNote: text('explore_note'),
    aspirations: text('aspirations'),
    consentStatus: text('consent_status').notNull().default('Pending'), // Pending | Granted | Withdrawn
    consentVerifiedAt: timestamp('consent_verified_at'),
    journeyStage: text('journey_stage').notNull().default('Discovery'),
    status: text('status').notNull().default('Active'), // Active | New | Follow-up Required | Archived
    followUpRequired: boolean('follow_up_required').notNull().default(false),
    isSample: boolean('is_sample').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('students_school_idx').on(table.schoolId),
    index('students_grade_idx').on(table.grade),
    index('students_status_idx').on(table.status),
  ]
);

// 6. Guardians (authorized parent contacts only)
export const guardians = pgTable('guardians', {
  id: serial('id').primaryKey(),
  profileId: integer('profile_id').references(() => profiles.id),
  fullName: text('full_name').notNull(),
  relationship: text('relationship').notNull().default('Parent / Guardian'),
  contactPhone: text('contact_phone'),
  contactEmail: text('contact_email'),
  preferredLanguage: text('preferred_language').notNull().default('English'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 7. Student-Guardian relationship join
export const studentGuardians = pgTable(
  'student_guardians',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    guardianId: integer('guardian_id')
      .notNull()
      .references(() => guardians.id, { onDelete: 'cascade' }),
    isPrimary: boolean('is_primary').notNull().default(true),
    authorizedToView: boolean('authorized_to_view').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('student_guardians_pair_idx').on(table.studentId, table.guardianId),
  ]
);

// 8. Student interests (many-to-many; updatable over time)
export const studentInterests = pgTable(
  'student_interests',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    interestId: integer('interest_id')
      .notNull()
      .references(() => interests.id, { onDelete: 'cascade' }),
    isPrimary: boolean('is_primary').notNull().default(false),
    discoveryReason: text('discovery_reason'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('student_interests_pair_idx').on(table.studentId, table.interestId),
  ]
);

// 9. Individual learning journeys (flexible 6-stage pathway)
export const learningJourneys = pgTable(
  'learning_journeys',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    interestId: integer('interest_id')
      .notNull()
      .references(() => interests.id),
    title: text('title').notNull(),
    currentStage: text('current_stage').notNull().default('Discovery'),
    // Discovery | Exploration | Practice | Creation | Exposure | Reflection
    status: text('status').notNull().default('Active'), // Active | Paused | Completed | Follow-up Required
    nextRecommendedAction: text('next_recommended_action'),
    guideNotes: text('guide_notes'),
    startedAt: timestamp('started_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('learning_journeys_student_idx').on(table.studentId),
    index('learning_journeys_stage_idx').on(table.currentStage),
  ]
);

// 10. Journey milestones
export const journeyMilestones = pgTable(
  'journey_milestones',
  {
    id: serial('id').primaryKey(),
    journeyId: integer('journey_id')
      .notNull()
      .references(() => learningJourneys.id, { onDelete: 'cascade' }),
    stage: text('stage').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    dueDate: text('due_date'),
    status: text('status').notNull().default('Planned'), // Planned | In Progress | Completed
    reflectionNote: text('reflection_note'),
    completedAt: timestamp('completed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('journey_milestones_journey_idx').on(table.journeyId)]
);

// 11. Reusable resources library
export const resources = pgTable('resources', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  interestId: integer('interest_id').references(() => interests.id),
  gradeRange: text('grade_range').notNull().default('Grades 5–9'),
  difficultyLevel: text('difficulty_level').notNull().default('Beginner'),
  language: text('language').notNull().default('English'),
  resourceType: text('resource_type').notNull().default('PDF'), // PDF | Video | Website | Activity Sheet
  externalUrl: text('external_url'),
  filePath: text('file_path'),
  instructions: text('instructions'),
  isActive: boolean('is_active').notNull().default(true),
  createdByProfileId: integer('created_by_profile_id').references(() => profiles.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 12. Resource assignments (reusable across students, interests, schools)
export const resourceAssignments = pgTable(
  'resource_assignments',
  {
    id: serial('id').primaryKey(),
    resourceId: integer('resource_id')
      .notNull()
      .references(() => resources.id, { onDelete: 'cascade' }),
    schoolId: integer('school_id').references(() => schools.id, { onDelete: 'cascade' }),
    studentId: integer('student_id').references(() => students.id, { onDelete: 'cascade' }),
    interestId: integer('interest_id').references(() => interests.id),
    assignedByProfileId: integer('assigned_by_profile_id').references(() => profiles.id),
    status: text('status').notNull().default('Assigned'), // Assigned | In Progress | Completed
    assignedAt: timestamp('assigned_at').defaultNow().notNull(),
  },
  (table) => [
    index('resource_assignments_school_idx').on(table.schoolId),
    index('resource_assignments_student_idx').on(table.studentId),
  ]
);

// 13. Activities
export const activities = pgTable('activities', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  interestId: integer('interest_id').references(() => interests.id),
  schoolId: integer('school_id').references(() => schools.id),
  gradeRange: text('grade_range').notNull().default('Grades 5–9'),
  instructions: text('instructions'),
  deadline: text('deadline'),
  status: text('status').notNull().default('Upcoming'), // Upcoming | Active | Completed | Archived
  createdByProfileId: integer('created_by_profile_id').references(() => profiles.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 14. Activity assignments
export const activityAssignments = pgTable(
  'activity_assignments',
  {
    id: serial('id').primaryKey(),
    activityId: integer('activity_id')
      .notNull()
      .references(() => activities.id, { onDelete: 'cascade' }),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    schoolId: integer('school_id')
      .notNull()
      .references(() => schools.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('Assigned'), // Assigned | Submitted | Reviewed | Completed
    assignedAt: timestamp('assigned_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [index('activity_assignments_school_idx').on(table.schoolId)]
);

// 15. Student submissions
export const studentSubmissions = pgTable('student_submissions', {
  id: serial('id').primaryKey(),
  activityAssignmentId: integer('activity_assignment_id').references(() => activityAssignments.id, {
    onDelete: 'set null',
  }),
  studentId: integer('student_id')
    .notNull()
    .references(() => students.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  submissionText: text('submission_text'),
  mediaUrl: text('media_url'),
  consentApproved: boolean('consent_approved').notNull().default(false),
  reviewFeedback: text('review_feedback'),
  reviewedByProfileId: integer('reviewed_by_profile_id').references(() => profiles.id),
  submittedAt: timestamp('submitted_at').defaultNow().notNull(),
  reviewedAt: timestamp('reviewed_at'),
});

// 16. Opportunities directory
export const opportunities = pgTable('opportunities', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  category: text('category').notNull().default('Workshop'),
  // Competition | Workshop | Scholarship | Exhibition | Mentorship | Learning Event
  description: text('description').notNull(),
  interestId: integer('interest_id').references(() => interests.id),
  eligibility: text('eligibility').notNull(),
  ageRequirement: text('age_requirement'),
  location: text('location').notNull(),
  deadline: text('deadline'),
  applicationInstructions: text('application_instructions'),
  externalUrl: text('external_url'),
  isVerified: boolean('is_verified').notNull().default(true),
  createdByProfileId: integer('created_by_profile_id').references(() => profiles.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 17. Team members & RBAC
export const teamMembers = pgTable('team_members', {
  id: serial('id').primaryKey(),
  profileId: integer('profile_id').references(() => profiles.id),
  fullName: text('full_name').notNull(),
  email: text('email').notNull().unique(),
  role: text('role').notNull().default('school_coordinator'),
  accessCode: text('access_code'),
  assignedRegion: text('assigned_region'),
  status: text('status').notNull().default('Active'), // Active | Invited | Revoked
  invitedAt: timestamp('invited_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 24. Two Permanent Main Admins (who manage the 5 Admins)
export const mainAdmins = pgTable('main_admins', {
  id: serial('id').primaryKey(),
  slotNumber: integer('slot_number').notNull().unique(), // 1 or 2 only
  accessId: text('access_id').notNull().unique(), // Permanent unique ID issued for each of the 2 Main Admins
  fullName: text('full_name').notNull(),
  email: text('email').unique(),
  isLocked: boolean('is_locked').notNull().default(false),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 18. School assignments for coordinators/guides
export const schoolAssignments = pgTable(
  'school_assignments',
  {
    id: serial('id').primaryKey(),
    teamMemberId: integer('team_member_id')
      .notNull()
      .references(() => teamMembers.id, { onDelete: 'cascade' }),
    schoolId: integer('school_id')
      .notNull()
      .references(() => schools.id, { onDelete: 'cascade' }),
    assignmentRole: text('assignment_role').notNull().default('Coordinator'),
    assignedAt: timestamp('assigned_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('school_assignments_pair_idx').on(table.teamMemberId, table.schoolId),
  ]
);

// 19. Student progress & coordinator observation records
export const progressRecords = pgTable(
  'progress_records',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    journeyId: integer('journey_id').references(() => learningJourneys.id, { onDelete: 'set null' }),
    observationType: text('observation_type').notNull().default('Observation'),
    note: text('note').notNull(),
    observedByName: text('observed_by_name').notNull(),
    recordedByProfileId: integer('recorded_by_profile_id').references(() => profiles.id),
    recordedAt: timestamp('recorded_at').defaultNow().notNull(),
  },
  (table) => [index('progress_records_student_idx').on(table.studentId)]
);

// 20. Notifications
export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  recipientProfileId: integer('recipient_profile_id').references(() => profiles.id),
  title: text('title').notNull(),
  message: text('message').notNull(),
  category: text('category').notNull().default('System'), // Registration | Follow-up | Visit | System | Inquiry
  relatedEntityType: text('related_entity_type'),
  relatedEntityId: integer('related_entity_id'),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 21. DPDP Act Guardian Consent Records
export const consentRecords = pgTable(
  'consent_records',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    guardianName: text('guardian_name').notNull(),
    consentScope: text('consent_scope').notNull().default('Interest discovery and guided learning profile'),
    status: text('status').notNull().default('Granted'), // Granted | Pending | Withdrawn
    method: text('method').notNull().default('QR Form'),
    recordedAt: timestamp('recorded_at').defaultNow().notNull(),
  },
  (table) => [index('consent_records_student_idx').on(table.studentId)]
);

// 22. Audit logs for governance and child-data protection
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorProfileId: integer('actor_profile_id').references(() => profiles.id),
    actorEmail: text('actor_email').notNull(),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    summary: text('summary').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('audit_logs_created_idx').on(table.createdAt)]
);

// 23. Public website inquiries (For Schools, For Parents, Join Us, Contact Us)
export const publicInquiries = pgTable('public_inquiries', {
  id: serial('id').primaryKey(),
  inquiryType: text('inquiry_type').notNull(), // School Partnership | Parent Question | Volunteer / Join Us | General Contact
  fullName: text('full_name').notNull(),
  email: text('email').notNull(),
  phone: text('phone'),
  organization: text('organization'),
  stateDistrict: text('state_district'),
  message: text('message').notNull(),
  status: text('status').notNull().default('New'), // New | Reviewed | Contacted | Archived
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 25. Owner Portal CMS Content
export const ownerPortalContent = pgTable('owner_portal_content', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  slug: text('slug').notNull().unique(),
  category: text('category').notNull().default('Announcement'),
  summary: text('summary').notNull().default(''),
  body: text('body').notNull(),
  isPublished: boolean('is_published').notNull().default(false),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  authorEmail: text('author_email'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// 26. Owner Portal Site Settings (singleton row id = 1)
export const ownerPortalSiteSettings = pgTable('owner_portal_site_settings', {
  id: integer('id').primaryKey(),
  siteName: text('site_name').notNull().default('ARVORA.20'),
  tagline: text('tagline').notNull().default('For minds yet to awaken.'),
  supportEmail: text('support_email').notNull().default(''),
  publicSiteUrl: text('public_site_url').notNull().default(''),
  footerText: text('footer_text').notNull().default('ARVORA.20 — Discover · Explore · Grow'),
  contactFormEnabled: boolean('contact_form_enabled').notNull().default(true),
  maintenanceMode: boolean('maintenance_mode').notNull().default(false),
  updatedBy: text('updated_by'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

