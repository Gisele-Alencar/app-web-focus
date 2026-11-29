export type UserRole = 'member' | 'admin';

export type ProjectDifficulty = 'iniciante' | 'intermediario' | 'avancado' | 'especialista';

export type ProjectStatus = 'published' | 'draft' | 'archived';

export type SubmissionStatus =
  | 'in_progress'
  | 'pending_review'
  | 'in_review'
  | 'approved'
  | 'needs_changes';

export type BadgeTier = 'bronze' | 'prata' | 'ouro' | 'platina';

export type MissionActionType =
  | 'complete_projects'
  | 'run_analyzer'
  | 'complete_area_project'
  | 'earn_badges';

export type ActivityType =
  | 'project_started'
  | 'submission_sent'
  | 'analysis_completed'
  | 'project_approved'
  | 'badge_earned'
  | 'level_up'
  | 'changes_requested';

export interface UserAccount {
  uid: string;
  email: string;
  emailVerified: boolean;
  role: UserRole;
  displayName: string;
  username: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicTechProfile {
  uid: string;
  displayName: string;
  username: string;
  photoUrl: string;
  bio: string;
  interests: string[];
  role: UserRole;
  xp: number;
  level: number;
  completedProjectsCount: number;
  inProgressProjectsCount: number;
  detectedTechnologies: string[];
  demonstratedSkills: string[];
  badges: string[];
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  areaCode: string;
  sortOrder: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Project {
  id: string;
  title: string;
  description: string;
  categoryId: string;
  categoryName: string;
  difficulty: ProjectDifficulty;
  xpReward: number;
  suggestedTechnologies: string[];
  objectives: string[];
  requirements: string[];
  executionSteps: string[];
  evaluationCriteria: string[];
  deadline: string;
  status: ProjectStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Submission {
  id: string;
  projectId: string;
  projectTitle: string;
  categoryId: string;
  categoryName: string;
  difficulty: ProjectDifficulty;
  userId: string;
  userDisplayName: string;
  username: string;
  status: SubmissionStatus;
  githubUrl: string;
  solutionDescription: string;
  technologiesUsed: string[];
  evidenceUrls: string[];
  latestReportId: string;
  reviewerNotes: string;
  reviewedBy: string;
  xpAwarded: number;
  createdAt: string;
  updatedAt: string;
}

export type AnalysisStatus =
  | 'pending'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'requires_review';

export const ANALYSIS_STATUS_LABELS: Record<AnalysisStatus, string> = {
  pending: 'Pendente',
  processing: 'Processando',
  completed: 'Concluído',
  failed: 'Falhou',
  requires_review: 'Requer revisão',
};

export interface AnalysisReport {
  id: string;
  submissionId: string;
  projectId: string;
  projectTitle?: string;
  userId: string;
  repositoryFullName: string;
  repositoryUrl: string;
  defaultBranch: string;
  isPrivateRepo?: boolean;
  analyzerVersion: string;
  languages: string[];
  frameworks: string[];
  libraries: string[];
  tools: string[];
  infrastructure: string[];
  frontendTechnologies?: string[];
  backendTechnologies?: string[];
  dataAnalyticsTechnologies?: string[];
  cybersecurityTechnologies?: string[];
  configFiles: string[];
  analyzedFiles?: string[];
  dependencies: string[];
  readmePresent: boolean;
  readmeLength: number;
  readmeSections: string[];
  detectedTechnologies: string[];
  demonstratedSkills: string[];
  evidenceSummary: string[];
  requirementsMet?: string[];
  requirementsMissing?: string[];
  humanReviewPoints?: string[];
  declaredTechnologies?: string[];
  analysisStatus?: AnalysisStatus;
  secretsRedactedCount?: number;
  errorMessage?: string;
  filesScanned: number;
  codeExecuted: boolean;
  createdAt: string;
}

export type TechnologyType =
  | 'language'
  | 'framework'
  | 'library'
  | 'tool'
  | 'infrastructure'
  | 'database';

export interface TechnologyItem {
  id: string;
  name: string;
  category: string;
  type: TechnologyType;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type UserSkillStatus = 'declared' | 'in_development' | 'demonstrated';

export interface UserSkill {
  id: string;
  userId: string;
  technologyId: string;
  technologyName: string;
  status: UserSkillStatus;
  evidence: string;
  updatedAt: string;
}

export interface UserAchievement {
  id: string;
  userId: string;
  achievementId: string;
  unlockedAt: string;
}

export interface XpHistoryEntry {
  id: string;
  userId: string;
  amount: number;
  reason: string;
  referenceId: string;
  createdAt: string;
}

export interface Badge {
  id: string;
  name: string;
  description: string;
  criteria: string;
  category: string;
  xpBonus: number;
  tier: BadgeTier;
  iconName: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Mission {
  id: string;
  title: string;
  description: string;
  area: string;
  xpReward: number;
  targetCount: number;
  actionType: MissionActionType;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityEvent {
  id: string;
  userId: string;
  type: ActivityType;
  title: string;
  description: string;
  area: string;
  projectId: string;
  submissionId: string;
  xpDelta: number;
  technologies: string[];
  skills: string[];
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt: string;
}

export const DIFFICULTY_LABELS: Record<ProjectDifficulty, string> = {
  iniciante: 'Iniciante',
  intermediario: 'Intermediário',
  avancado: 'Avançado',
  especialista: 'Especialista',
};

export const SUBMISSION_STATUS_LABELS: Record<SubmissionStatus, string> = {
  in_progress: 'Em andamento',
  pending_review: 'Aguardando análise',
  in_review: 'Em análise',
  approved: 'Aprovado',
  needs_changes: 'Necessita ajustes',
};

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  published: 'Publicado',
  draft: 'Rascunho',
  archived: 'Arquivado',
};

export const LEVEL_THRESHOLDS = [
  { level: 1, minXp: 0, title: 'Explorer' },
  { level: 2, minXp: 300, title: 'Builder I' },
  { level: 3, minXp: 700, title: 'Builder II' },
  { level: 4, minXp: 1200, title: 'Specialist I' },
  { level: 5, minXp: 1900, title: 'Specialist II' },
  { level: 6, minXp: 2800, title: 'Architect I' },
  { level: 7, minXp: 4000, title: 'Architect II' },
  { level: 8, minXp: 5500, title: 'Principal' },
  { level: 9, minXp: 7500, title: 'Staff Fellow' },
  { level: 10, minXp: 10000, title: 'Focus Legend' },
];

export function getLevelProgress(xp: number) {
  const safeXp = Math.max(0, Math.floor(xp));
  let current = LEVEL_THRESHOLDS[0];
  let next = LEVEL_THRESHOLDS[1];

  for (let i = 0; i < LEVEL_THRESHOLDS.length; i++) {
    if (safeXp >= LEVEL_THRESHOLDS[i].minXp) {
      current = LEVEL_THRESHOLDS[i];
      next = LEVEL_THRESHOLDS[i + 1] || {
        level: current.level + 1,
        minXp: current.minXp + 3000,
        title: current.title,
      };
    }
  }

  const span = Math.max(1, next.minXp - current.minXp);
  const progressPercent = Math.min(100, Math.round(((safeXp - current.minXp) / span) * 100));

  return {
    level: current.level,
    title: current.title,
    currentXp: safeXp,
    nextLevelXp: next.minXp,
    remainingXp: Math.max(0, next.minXp - safeXp),
    progressPercent,
  };
}

export function sanitizeSlug(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 75);
}

export function sanitizeUsername(input: string): string {
  const base = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return base.length >= 3 ? base : `${base || 'dev'}-${Math.floor(100 + Math.random() * 899)}`;
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}
