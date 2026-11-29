import type {
  ActivityEvent,
  AnalysisReport,
  AuditLog,
  Badge,
  Category,
  Mission,
  Project,
  PublicTechProfile,
  Submission,
  TechnologyItem,
  UserAccount,
  UserAchievement,
  UserSkill,
  XpHistoryEntry,
} from '../types/domain';

/**
 * Persistence Abstraction Layer (Repository Pattern).
 * Implemented today via Cloud Firestore (`firestoreRepository.ts`) and structured
 * with relational logical IDs so a future PostgreSQL implementation can drop in
 * without changing UI components or domain workflows.
 */
export interface FocusDataRepository {
  // Users & Tech ID Profiles
  getUserAccount(uid: string): Promise<UserAccount | null>;
  getPublicProfile(uid: string): Promise<PublicTechProfile | null>;
  getPublicProfileByUsername(username: string): Promise<PublicTechProfile | null>;
  listPublicProfiles(includePrivateForAdmin?: boolean): Promise<PublicTechProfile[]>;
  listAllUserAccountsForAdmin(): Promise<UserAccount[]>;
  ensureUserRecords(params: {
    uid: string;
    email: string;
    emailVerified: boolean;
    displayName: string;
    photoUrl?: string;
    isAdmin: boolean;
  }): Promise<{ account: UserAccount; profile: PublicTechProfile }>;
  updateOwnTechProfile(
    uid: string,
    patch: Pick<PublicTechProfile, 'displayName' | 'username' | 'photoUrl' | 'bio' | 'interests' | 'isPublic'>
  ): Promise<PublicTechProfile>;
  checkIsAdminDocument(uid: string): Promise<boolean>;

  // Categories
  listCategories(includeInactiveForAdmin?: boolean): Promise<Category[]>;
  saveCategory(category: Omit<Category, 'createdAt' | 'updatedAt'>, isNew: boolean): Promise<void>;
  deleteCategory(categoryId: string): Promise<void>;

  // Technologies Catalog
  listTechnologies(includeInactiveForAdmin?: boolean): Promise<TechnologyItem[]>;
  saveTechnology(technology: Omit<TechnologyItem, 'createdAt' | 'updatedAt'>, isNew: boolean): Promise<void>;
  deleteTechnology(technologyId: string): Promise<void>;

  // Projects
  listProjects(includeUnpublishedForAdmin?: boolean): Promise<Project[]>;
  saveProject(project: Omit<Project, 'createdAt' | 'updatedAt'>, isNew: boolean): Promise<void>;
  deleteProject(projectId: string): Promise<void>;

  // Submissions
  listUserSubmissions(uid: string): Promise<Submission[]>;
  listApprovedSubmissionsByUser(uid: string): Promise<Submission[]>;
  listAllSubmissionsForAdmin(): Promise<Submission[]>;
  createSubmission(submission: Omit<Submission, 'createdAt' | 'updatedAt'>): Promise<void>;
  updateMemberSubmission(
    submissionId: string,
    patch: Pick<
      Submission,
      'status' | 'githubUrl' | 'solutionDescription' | 'technologiesUsed' | 'evidenceUrls' | 'latestReportId'
    >
  ): Promise<void>;
  adminReviewSubmission(params: {
    submission: Submission;
    status: Submission['status'];
    reviewerNotes: string;
    reviewerUid: string;
    xpAwarded?: number;
    latestReportId?: string;
  }): Promise<void>;

  // Atomic Approval Transaction (Submission + Profile + XP Ledger + Achievements + Demonstrated Skills)
  adminApproveSubmissionAtomic(params: {
    submission: Submission;
    reviewerUid: string;
    reviewerNotes: string;
    xpAwarded: number;
    xpReason: string;
    newTotalXp: number;
    newLevel: number;
    mergedTechnologies: string[];
    mergedSkills: string[];
    newlyUnlockedBadges: string[];
    allBadges: string[];
    verifiedTechnologies: string[];
  }): Promise<void>;

  // Analysis Reports
  listUserReports(uid: string): Promise<AnalysisReport[]>;
  listAllReportsForAdmin(): Promise<AnalysisReport[]>;
  saveAnalysisReport(report: Omit<AnalysisReport, 'createdAt'>): Promise<void>;
  createProcessingAnalysisReport(params: {
    id: string;
    submissionId: string;
    projectId: string;
    projectTitle: string;
    userId: string;
    githubUrl: string;
  }): Promise<void>;
  finalizeAnalysisReportAtomic(params: {
    reportId: string;
    submissionId: string;
    userId: string;
    projectTitle: string;
    githubUrl: string;
    updateSubmissionFields?: {
      status: Submission['status'];
      solutionDescription: string;
      technologiesUsed: string[];
      evidenceUrls: string[];
    };
    reportData?: Omit<AnalysisReport, 'id' | 'submissionId' | 'projectId' | 'userId' | 'createdAt'>;
    failedErrorMessage?: string;
    syncInDevelopmentSkills?: boolean;
  }): Promise<void>;

  // User Skills (Declared / In Development / Demonstrated)
  listUserSkills(uid: string): Promise<UserSkill[]>;
  upsertUserSkill(skill: Omit<UserSkill, 'updatedAt'>): Promise<void>;
  deleteUserSkill(skillId: string): Promise<void>;

  // Gamification (Badges, Missions, Achievements, XP History, Activities)
  listBadges(includeInactiveForAdmin?: boolean): Promise<Badge[]>;
  saveBadge(badge: Omit<Badge, 'createdAt' | 'updatedAt'>, isNew: boolean): Promise<void>;
  deleteBadge(badgeId: string): Promise<void>;
  listMissions(includeInactiveForAdmin?: boolean): Promise<Mission[]>;
  saveMission(mission: Omit<Mission, 'createdAt' | 'updatedAt'>, isNew: boolean): Promise<void>;
  listUserAchievements(uid: string): Promise<UserAchievement[]>;
  listUserXpHistory(uid: string): Promise<XpHistoryEntry[]>;
  listUserActivities(uid: string): Promise<ActivityEvent[]>;
  createActivityEvent(event: Omit<ActivityEvent, 'createdAt'>): Promise<void>;

  // Admin Profile Gamification Update & Audit
  adminApplyApprovalRewards(params: {
    memberUid: string;
    xpAwarded: number;
    newTotalXp: number;
    newLevel: number;
    mergedTechnologies: string[];
    mergedSkills: string[];
    allBadges: string[];
    completedProjectsIncrement: number;
  }): Promise<void>;
  recordAuditLog(entry: Omit<AuditLog, 'createdAt'>): Promise<void>;
  listAuditLogsForAdmin(): Promise<AuditLog[]>;

  // Demo Data Seeding (Admin only)
  seedDemoCatalogAndCommunity(adminUid: string): Promise<{ seeded: boolean; counts: Record<string, number> }>;
}
