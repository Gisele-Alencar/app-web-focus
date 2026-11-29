/**
 * Focus Comunidade Tech — Deterministic Gamification & Review Rules Engine
 * Runs on Node.js + TypeScript server to validate XP awards, level progression,
 * and automatic badge unlocking from verified actions only.
 */

export interface LevelInfo {
  level: number;
  title: string;
  currentXp: number;
  levelFloorXp: number;
  nextLevelXp: number;
  progressPercent: number;
}

export const LEVEL_THRESHOLDS: Array<{ level: number; minXp: number; title: string }> = [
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

export const DIFFICULTY_BASE_XP: Record<string, number> = {
  iniciante: 150,
  intermediario: 300,
  avancado: 500,
  especialista: 800,
};

export function calculateLevelInfo(xp: number): LevelInfo {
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
    levelFloorXp: current.minXp,
    nextLevelXp: next.minXp,
    progressPercent,
  };
}

export interface ApprovalCalculationInput {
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
}

export interface ApprovalCalculationResult {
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

export function evaluateProjectApproval(input: ApprovalCalculationInput): ApprovalCalculationResult {
  const baseXp = Math.max(
    50,
    Math.min(5000, Math.floor(input.projectXpReward || DIFFICULTY_BASE_XP[input.difficulty] || 200))
  );
  const readmeQualityBonus = input.reportReadmePresent ? 25 : 0;
  const testsOrCiBonus = input.reportHasTestsOrCi ? 50 : 0;
  const qualityBonus = readmeQualityBonus + testsOrCiBonus;
  const xpAwarded = Math.min(5000, baseXp + qualityBonus);

  const newCompletedCount = Math.max(0, Math.floor(input.completedProjectsCount)) + 1;
  const mergedTechnologies = Array.from(
    new Set([...input.existingTechnologies, ...input.reportDetectedTechnologies])
  ).slice(0, 40);
  const mergedSkills = Array.from(
    new Set([...input.existingSkills, ...input.reportDemonstratedSkills])
  ).slice(0, 40);

  const badgeSet = new Set(input.existingBadges);
  const newlyUnlockedBadges: string[] = [];

  const maybeAwardBadge = (badgeId: string) => {
    if (!badgeSet.has(badgeId) && badgeSet.size < 30) {
      badgeSet.add(badgeId);
      newlyUnlockedBadges.push(badgeId);
    }
  };

  if (newCompletedCount >= 1) maybeAwardBadge('badge-first-deploy');
  if (newCompletedCount >= 3) maybeAwardBadge('badge-consistent-builder');
  if (input.reportReadmePresent && input.reportHasTestsOrCi) maybeAwardBadge('badge-clean-engineering');
  if (mergedTechnologies.length >= 6) maybeAwardBadge('badge-polyglot-stack');
  if (input.categorySlug === 'cybersecurity') maybeAwardBadge('badge-security-guardian');
  if (input.categorySlug === 'cloud-devops') maybeAwardBadge('badge-cloud-architect');
  if (input.categorySlug === 'data-analytics') maybeAwardBadge('badge-data-strategist');

  const safeCurrentXp = Math.max(0, Math.floor(input.currentXp));
  const previousLevel = calculateLevelInfo(safeCurrentXp).level;
  const newTotalXp = Math.min(1_000_000, safeCurrentXp + xpAwarded);
  const newLevel = calculateLevelInfo(newTotalXp).level;

  const titlePart = input.projectTitle ? `: ${input.projectTitle}` : '';
  const xpLedgerReason = `Aprovação verificada de projeto${titlePart} (+${baseXp} base, +${qualityBonus} qualidade)`.slice(
    0,
    240
  );

  return {
    xpAwarded,
    baseXp,
    bonusXp: qualityBonus,
    xpBreakdown: {
      baseProjectXp: baseXp,
      readmeQualityBonus,
      testsOrCiBonus,
    },
    xpLedgerReason,
    newTotalXp,
    previousLevel,
    newLevel,
    leveledUp: newLevel > previousLevel,
    mergedTechnologies,
    mergedSkills,
    newlyUnlockedBadges,
    allBadges: Array.from(badgeSet),
  };
}
