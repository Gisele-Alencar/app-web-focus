import { auth } from '../lib/firebase';
import type { AnalysisReport } from '../types/domain';

export type RawAnalyzerResult = Omit<
  AnalysisReport,
  'id' | 'submissionId' | 'projectId' | 'userId' | 'createdAt'
>;

export interface ServerSessionInfo {
  uid: string;
  email: string;
  emailVerified: boolean;
  isBootstrapAdmin: boolean;
  role: 'admin' | 'member';
}

export interface RepoValidationResponse {
  valid: boolean;
  repository?: {
    fullName: string;
    htmlUrl: string;
    defaultBranch: string;
    primaryLanguage: string | null;
    isPrivate: boolean;
    archived: boolean;
    updatedAt: string | null;
  };
  error?: string;
}

export interface ApprovalEvaluationResponse {
  xpAwarded: number;
  baseXp: number;
  bonusXp: number;
  xpBreakdown: {
    baseProjectXp: number;
    readmeQualityBonus: number;
    testsOrCiBonus: number;
  };
  xpLedgerReason: string;
  newTotalXp: number;
  previousLevel: number;
  newLevel: number;
  leveledUp: boolean;
  mergedTechnologies: string[];
  mergedSkills: string[];
  newlyUnlockedBadges: string[];
  allBadges: string[];
}

export interface ServerLogEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  module: string;
  actorUid: string;
  message: string;
}

export interface AdminSystemStatus {
  githubTokenConfigured: boolean;
  bootstrapAdminConfigured: boolean;
  analyzerEngine: string;
  rateLimitingActive: boolean;
  atomicTransactionsActive: boolean;
  uptimeSeconds: number;
  recentLogCount: number;
}

async function getBearerHeaders(forceRefresh = false): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Você precisa estar autenticado para executar esta ação.');
  }
  const token = await user.getIdToken(forceRefresh);
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function fetchServerSession(): Promise<ServerSessionInfo | null> {
  try {
    const headers = await getBearerHeaders();
    const response = await fetch('/api/auth/session', {
      method: 'GET',
      headers,
    });
    if (!response.ok) return null;
    const payload = await response.json().catch(() => ({}));
    return (payload.session as ServerSessionInfo) || null;
  } catch {
    return null;
  }
}

export async function validateGithubRepository(
  githubUrl: string,
  githubAccessToken?: string
): Promise<RepoValidationResponse> {
  const headers = await getBearerHeaders();
  const response = await fetch('/api/submissions/validate-repo', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      githubUrl,
      githubAccessToken: githubAccessToken?.trim() || '',
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    return {
      valid: false,
      error: payload.error || 'Não foi possível validar o repositório GitHub.',
    };
  }
  return payload as RepoValidationResponse;
}

export interface TechAnalyzerRunOptions {
  projectTitle?: string;
  projectRequirements?: string[];
  declaredTechnologies?: string[];
  githubAccessToken?: string;
}

export async function runStaticTechAnalyzer(
  githubUrl: string,
  options?: TechAnalyzerRunOptions
): Promise<RawAnalyzerResult> {
  const headers = await getBearerHeaders();
  const response = await fetch('/api/analyzer/run', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      githubUrl,
      projectTitle: options?.projectTitle || '',
      projectRequirements: options?.projectRequirements || [],
      declaredTechnologies: options?.declaredTechnologies || [],
      githubAccessToken: options?.githubAccessToken?.trim() || '',
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || 'Falha ao analisar o repositório GitHub.');
  }
  return payload.report as RawAnalyzerResult;
}

export async function reprocessStaticTechAnalyzer(
  githubUrl: string,
  options?: TechAnalyzerRunOptions
): Promise<RawAnalyzerResult> {
  const headers = await getBearerHeaders();
  const response = await fetch('/api/analyzer/reprocess', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      githubUrl,
      projectTitle: options?.projectTitle || '',
      projectRequirements: options?.projectRequirements || [],
      declaredTechnologies: options?.declaredTechnologies || [],
      githubAccessToken: options?.githubAccessToken?.trim() || '',
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || 'Falha ao reprocessar o repositório GitHub.');
  }
  return payload.report as RawAnalyzerResult;
}

export async function evaluateApprovalOnServer(params: {
  submissionId?: string;
  projectTitle?: string;
  difficulty: string;
  projectXpReward: number;
  currentXp: number;
  completedProjectsCount: number;
  existingBadges: string[];
  existingTechnologies: string[];
  existingSkills: string[];
  reportDetectedTechnologies: string[];
  reportDemonstratedSkills: string[];
  reportReadmePresent: boolean;
  reportHasTestsOrCi: boolean;
  categorySlug: string;
}): Promise<ApprovalEvaluationResponse> {
  const headers = await getBearerHeaders();
  const response = await fetch('/api/gamification/evaluate-approval', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || 'Falha ao validar regras de aprovação no servidor.');
  }
  return payload.evaluation as ApprovalEvaluationResponse;
}

export async function fetchServerProcessingLogs(): Promise<ServerLogEntry[]> {
  const headers = await getBearerHeaders();
  const response = await fetch('/api/admin/logs', {
    method: 'GET',
    headers,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || 'Não foi possível carregar logs do servidor.');
  }
  return (payload.logs || []) as ServerLogEntry[];
}

export async function fetchAdminSystemStatus(): Promise<AdminSystemStatus | null> {
  try {
    const headers = await getBearerHeaders();
    const response = await fetch('/api/admin/system-status', {
      method: 'GET',
      headers,
    });
    if (!response.ok) return null;
    const payload = await response.json().catch(() => ({}));
    return (payload.system as AdminSystemStatus) || null;
  } catch {
    return null;
  }
}

export async function checkAuthSecurityGuard(params: {
  action: 'login' | 'register' | 'password_reset';
  outcome: 'attempt' | 'failed' | 'succeeded';
  identifier: string;
}): Promise<{ allowed: boolean; error?: string }> {
  try {
    const response = await fetch('/api/auth/guard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const payload = await response.json().catch(() => ({}));
    if (response.status === 429) {
      return {
        allowed: false,
        error:
          payload.error ||
          'Muitas tentativas recentes. Por segurança, aguarde alguns minutos e tente novamente.',
      };
    }
    return { allowed: true };
  } catch {
    // Fail-open only on transient local network hiccup; Firebase Auth still enforces backend limits
    return { allowed: true };
  }
}

export async function recordLogoutAudit(reason: 'manual' | 'idle_timeout' = 'manual'): Promise<void> {
  try {
    if (!auth.currentUser) return;
    const headers = await getBearerHeaders();
    await fetch('/api/auth/logout-audit', {
      method: 'POST',
      headers,
      body: JSON.stringify({ reason }),
    });
  } catch {
    // Best-effort security telemetry during sign-out
  }
}

export async function fetchSecurityAuditEvents(): Promise<ServerLogEntry[]> {
  const headers = await getBearerHeaders();
  const response = await fetch('/api/admin/security-events', {
    method: 'GET',
    headers,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || 'Não foi possível carregar eventos de segurança.');
  }
  return (payload.events || []) as ServerLogEntry[];
}

