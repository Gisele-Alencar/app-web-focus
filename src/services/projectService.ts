import cybersecurityProjects from '../data/projects/ciberseguranca.json';
import frontendProjects from '../data/projects/frontend.json';
import backendProjects from '../data/projects/backend.json';
import dataProjects from '../data/projects/data.json';
import type { ChallengeProject } from '../data/challengesData';

const PROJECTS_MAP: Record<string, ChallengeProject[]> = {
  cybersecurity: cybersecurityProjects as ChallengeProject[],
  frontend: frontendProjects as ChallengeProject[],
  backend: backendProjects as ChallengeProject[],
  dados: dataProjects as ChallengeProject[],
};

export class ProjectService {
  static getAllProjects(): ChallengeProject[] {
    return Object.values(PROJECTS_MAP).flat();
  }

  static getProjectsForTrack(trackId: string): ChallengeProject[] {
    return PROJECTS_MAP[trackId] || [];
  }

  static getProjectsByLevel(trackId: string, level: 'Iniciante' | 'Intermediário'): ChallengeProject[] {
    const projects = this.getProjectsForTrack(trackId);
    return projects.filter((p) => p.level.toLowerCase() === level.toLowerCase());
  }

  static getProjectById(projectId: string): ChallengeProject | null {
    const all = this.getAllProjects();
    return all.find((p) => p.id === projectId) || null;
  }
}
