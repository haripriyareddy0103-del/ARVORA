export type UserRole =
  | 'super_admin'
  | 'school_coordinator'
  | 'student_guide'
  | 'resource_manager'
  | 'opportunity_coordinator'
  | 'viewer'
  | 'student'
  | 'parent_guardian';

export interface ProfileDTO {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  status: string;
  avatarUrl: string | null;
  isMainAdmin?: boolean;
  mainAdminSlot?: number | null;
  assignedSchoolId?: number | null;
  assignedSchoolName?: string | null;
}

export interface InterestDTO {
  id: number;
  slug: string;
  name: string;
  description: string;
  domainGroup: string;
  sortOrder: number;
  isActive: boolean;
  studentCount?: number;
}

export interface SchoolDTO {
  id: number;
  schoolCode: string;
  registrationSlug: string;
  name: string;
  address: string;
  state: string;
  district: string;
  cityVillage: string;
  schoolType: string;
  contactPerson: string;
  contactPhone: string | null;
  contactEmail: string | null;
  gradesCovered: string;
  approxStrength: number;
  firstVisitDate: string | null;
  status: string;
  followUpRequired: boolean;
  followUpNotes: string | null;
  notes: string | null;
  isSample: boolean;
  createdAt: string;
  studentCount: number;
  visitCount: number;
}

export interface SchoolVisitDTO {
  id: number;
  schoolId: number;
  visitDate: string;
  purpose: string;
  coordinatorName: string;
  studentsMet: number;
  summary: string;
  followUpNeeded: boolean;
  followUpNotes: string | null;
  nextVisitDate: string | null;
  createdAt: string;
}

export interface StudentSummaryDTO {
  id: number;
  studentCode: string;
  schoolId: number;
  schoolName: string;
  schoolCode: string;
  fullName: string;
  grade: number;
  age: number | null;
  primaryInterestId: number | null;
  primaryInterestName: string;
  additionalInterests: string[];
  enjoymentNote: string | null;
  exploreNote: string | null;
  aspirations: string | null;
  consentStatus: string;
  journeyStage: string;
  status: string;
  followUpRequired: boolean;
  isSample: boolean;
  createdAt: string;
}

export interface SchoolProfileDetailDTO {
  school: SchoolDTO;
  students: StudentSummaryDTO[];
  visits: SchoolVisitDTO[];
  gradeDistribution: { grade: string; count: number }[];
  interestDistribution: { name: string; count: number }[];
  activities: {
    id: number;
    title: string;
    status: string;
    deadline: string | null;
    gradeRange: string;
    interestName: string;
  }[];
  resourcesShared: {
    id: number;
    title: string;
    resourceType: string;
    difficultyLevel: string;
    language: string;
    assignedAt: string;
  }[];
  journeyBreakdown: { stage: string; count: number }[];
}

export interface DashboardOverviewDTO {
  stats: {
    totalSchools: number;
    totalStudents: number;
    totalInterests: number;
    activeJourneys: number;
    followUpsNeeded: number;
    resourcesAssigned: number;
    activitiesCompleted: number;
  };
  interestDistribution: { name: string; count: number }[];
  journeyStatusDistribution: { stage: string; count: number }[];
  recentSchools: SchoolDTO[];
  recentStudents: StudentSummaryDTO[];
  upcomingActivities: {
    id: number;
    title: string;
    deadline: string | null;
    status: string;
    schoolName: string;
    interestName: string;
  }[];
  topInterests: { name: string; count: number; domainGroup: string }[];
  recentTeamActivity: {
    id: number;
    actorEmail: string;
    action: string;
    entityType: string;
    summary: string;
    createdAt: string;
  }[];
}

export interface PublicPageKey {
  key:
    | 'home'
    | 'about'
    | 'vision'
    | 'approach'
    | 'interests'
    | 'schools'
    | 'parents'
    | 'join'
    | 'contact'
    | 'login';
}

export const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Super Admin / Founder',
  school_coordinator: 'School Coordinator',
  student_guide: 'Student Guide',
  resource_manager: 'Resource Manager',
  opportunity_coordinator: 'Opportunity Coordinator',
  viewer: 'Viewer',
  student: 'Student',
  parent_guardian: 'Parent / Guardian',
};

export const JOURNEY_STAGES = [
  'Discovery',
  'Exploration',
  'Practice',
  'Creation',
  'Exposure',
  'Reflection',
] as const;

export const SCHOOL_STATUSES = [
  'Active',
  'Onboarding',
  'Follow-up Required',
  'Paused',
] as const;
