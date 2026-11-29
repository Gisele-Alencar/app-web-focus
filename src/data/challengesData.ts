export interface ChallengeProject {
  id: string;
  trackId: 'cybersecurity' | 'frontend' | 'backend' | 'dados';
  trackName: string;
  title: string;
  level: 'Iniciante' | 'Intermediário';
  difficulty: string;
  xpReward: number;
  estimatedTime?: string;
  briefing: string;
  scenario: string;
  objective: string;
  prerequisites?: string[];
  competencies?: string[];
  tools: string[];
  steps: string[];
  requirements: string[];
  deliverables: string[];
  evaluationCriteria: string[];
  extraChallenge?: string;
  references?: string[];
}

export const CHALLENGES_CATALOG: Record<string, ChallengeProject[]> = {};
