import { ProjectService } from './projectService';
import { QuizService } from './quizService';
import type { ChallengeProject } from '../data/challengesData';

export interface RecommendationResult {
  primaryProject: ChallengeProject;
  alternativeProjects: ChallengeProject[];
  matchScore: number;
  identifiedLevel: 'Iniciante' | 'Intermediário';
  competencies: string[];
  developmentCompetencies: string[];
  competencyLabels: Record<string, string>;
}

export class RecommendationService {
  static getRecommendation(trackId: string, answers: Record<number, string>): RecommendationResult {
    const assessment = QuizService.calculateScore(trackId, answers);
    const trackProjects = ProjectService.getProjectsForTrack(trackId);

    if (trackProjects.length === 0) {
      throw new Error(`Nenhum projeto cadastrado para a equipe: ${trackId}`);
    }

    const levelMatched = trackProjects.filter(
      (project) => project.level.toLowerCase() === assessment.identifiedLevel.toLowerCase(),
    );
    const candidates = levelMatched.length > 0 ? levelMatched : trackProjects;
    const demonstrated = new Set(assessment.competencies);
    const toDevelop = new Set(assessment.developmentCompetencies);

    const ranked = candidates.map((project, index) => {
      const tags = project.competencies ?? [];
      const developmentMatches = tags.filter((tag) => toDevelop.has(tag)).length;
      const strengthMatches = tags.filter((tag) => demonstrated.has(tag)).length;
      const coverage = tags.length > 0
        ? (developmentMatches * 2 + strengthMatches) / (tags.length * 2)
        : 0;
      const score = Math.round(55 + coverage * 40 + (project.level === assessment.identifiedLevel ? 3 : 0));
      return { project, score: Math.min(98, score), index };
    });

    // Prioriza projetos que desenvolvem lacunas identificadas e também aproveitam
    // competências já demonstradas. A ordem original desempata sem aleatoriedade.
    ranked.sort((a, b) => b.score - a.score || a.index - b.index);
    const [primary, ...rest] = ranked;

    return {
      primaryProject: primary.project,
      alternativeProjects: rest.map((item) => item.project),
      matchScore: primary.score,
      identifiedLevel: assessment.identifiedLevel,
      competencies: assessment.competencies,
      developmentCompetencies: assessment.developmentCompetencies,
      competencyLabels: assessment.competencyLabels,
    };
  }
}
