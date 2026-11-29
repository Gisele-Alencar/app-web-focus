import cybersecurityQuestions from '../data/questions/cybersecurity.json';
import frontendQuestions from '../data/questions/frontend.json';
import backendQuestions from '../data/questions/backend.json';
import dataQuestions from '../data/questions/data.json';

export interface QuizOption {
  text: string;
  score: number;
  competency?: string;
  level?: string;
  isCorrect?: boolean;
}

export interface QuizQuestion {
  id: number;
  category: string;
  level: 'Iniciante' | 'Intermediário';
  question: string;
  competency: string;
  competencyLabel: string;
  options: QuizOption[];
  explanation: string;
}

export interface QuizTrackData {
  trackId: string;
  trackName: string;
  questions: QuizQuestion[];
}

export interface QuizAssessment {
  totalScore: number;
  identifiedLevel: 'Iniciante' | 'Intermediário';
  competencies: string[];
  developmentCompetencies: string[];
  competencyLabels: Record<string, string>;
  beginnerCorrect: number;
  intermediateCorrect: number;
}

const QUIZ_DATA_MAP: Record<string, QuizTrackData> = {
  cybersecurity: cybersecurityQuestions as QuizTrackData,
  frontend: frontendQuestions as QuizTrackData,
  backend: backendQuestions as QuizTrackData,
  dados: dataQuestions as QuizTrackData,
};

export class QuizService {
  static getQuestions(trackId: string): QuizQuestion[] {
    return QUIZ_DATA_MAP[trackId]?.questions ?? [];
  }

  static calculateScore(trackId: string, answers: Record<number, string>): QuizAssessment {
    const questions = this.getQuestions(trackId);
    let totalScore = 0;
    let beginnerCorrect = 0;
    let intermediateCorrect = 0;
    const competencies: string[] = [];
    const developmentCompetencies: string[] = [];
    const competencyLabels: Record<string, string> = {};

    questions.forEach((question) => {
      competencyLabels[question.competency] = question.competencyLabel;
      const selectedText = answers[question.id];
      const selectedOption = question.options.find((option) => option.text === selectedText);
      const isCorrect = Boolean(selectedOption && (selectedOption.isCorrect || selectedOption.score > 0));

      if (isCorrect && selectedOption) {
        totalScore += selectedOption.score;
        competencies.push(question.competency);
        if (question.level === 'Intermediário') intermediateCorrect += 1;
        else beginnerCorrect += 1;
      } else {
        developmentCompetencies.push(question.competency);
      }
    });

    // Para identificar nível intermediário, é necessário demonstrar domínio em
    // pelo menos duas questões intermediárias, além de uma pontuação consistente.
    const identifiedLevel: 'Iniciante' | 'Intermediário' =
      intermediateCorrect >= 2 && totalScore >= 9 ? 'Intermediário' : 'Iniciante';

    return {
      totalScore,
      identifiedLevel,
      competencies: [...new Set(competencies)],
      developmentCompetencies: [...new Set(developmentCompetencies)],
      competencyLabels,
      beginnerCorrect,
      intermediateCorrect,
    };
  }
}
