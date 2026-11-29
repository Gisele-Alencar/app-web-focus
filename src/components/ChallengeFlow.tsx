import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowLeft,
  Shield,
  Code2,
  Server,
  BarChart3,
  CheckCircle2,
  Sparkles,
  Target,
  ListChecks,
  Github,
  Send,
  RotateCcw,
  Loader2,
  BookOpen,
  Wrench,
  Award,
  Linkedin,
  Instagram,
  UserRound,
  Mail,
  Image as ImageIcon,
} from 'lucide-react';
import { FocusLogo } from './FocusLogo';
import { QuizService, type QuizQuestion } from '../services/quizService';
import { RecommendationService, type RecommendationResult } from '../services/recommendationService';
import { submitToGoogleSheets } from '../services/sheetsSubmissionService';
import type { ChallengeProject } from '../data/challengesData';

interface Track {
  id: string;
  name: string;
  icon: typeof Shield;
  description: string;
  badge: string;
  color: string;
}

const TRACKS: Track[] = [
  {
    id: 'cybersecurity',
    name: 'Cibersegurança',
    icon: Shield,
    description: 'Investigue vulnerabilidades, analise ameaças e implemente defesas digitais avançadas.',
    badge: 'SEGURANÇA DA INFORMAÇÃO',
    color: '#FF5A1F',
  },
  {
    id: 'frontend',
    name: 'Front-end',
    icon: Code2,
    description: 'Crie interfaces web responsivas, design systems acessíveis e aplicações de alta performance.',
    badge: 'INTERFACES & UX',
    color: '#FF5A1F',
  },
  {
    id: 'backend',
    name: 'Back-end',
    icon: Server,
    description: 'Modele bancos relacionais, trabalhe com SQL e CRUD, desenvolva serviços seguros, transações e integrações.',
    badge: 'APIS & SERVIDORES',
    color: '#FF5A1F',
  },
  {
    id: 'dados',
    name: 'Dados',
    icon: BarChart3,
    description: 'Construa pipelines analíticos, consultas SQL complexas e modelos orientados a decisão.',
    badge: 'DATA & ANALYTICS',
    color: '#FF5A1F',
  },
];

export function ChallengeFlow() {
  const [step, setStep] = useState<'track' | 'quiz' | 'result' | 'details' | 'submit' | 'success'>('track');
  const [selectedTrack, setSelectedTrack] = useState<Track | null>(null);
  const [currentQuizIndex, setCurrentQuizIndex] = useState(0);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, string>>({});
  const [recommendation, setRecommendation] = useState<RecommendationResult | null>(null);
  const [selectedProject, setSelectedProject] = useState<ChallengeProject | null>(null);
  const [githubUrl, setGithubUrl] = useState('');
  const [solutionNotes, setSolutionNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [loadingQuiz, setLoadingQuiz] = useState(false);
  const [participantName, setParticipantName] = useState('');
  const [participantEmail, setParticipantEmail] = useState('');
  const [submissionImages, setSubmissionImages] = useState<Array<{ name: string; type: string; data: string }>>([]);
  const [submissionError, setSubmissionError] = useState('');

  const activeQuestions: QuizQuestion[] = selectedTrack ? QuizService.getQuestions(selectedTrack.id) : [];

  const handleSelectTrack = (track: Track) => {
    setLoadingQuiz(true);
    setSelectedTrack(track);
    setCurrentQuizIndex(0);
    setQuizAnswers({});
    setTimeout(() => {
      setLoadingQuiz(false);
      setStep('quiz');
    }, 300);
  };

  const handleAnswerQuestion = (optionText: string) => {
    const q = activeQuestions[currentQuizIndex];
    const updated = { ...quizAnswers, [q.id]: optionText };
    setQuizAnswers(updated);

    if (currentQuizIndex < activeQuestions.length - 1) {
      setCurrentQuizIndex(currentQuizIndex + 1);
    } else {
      const rec = RecommendationService.getRecommendation(selectedTrack?.id || 'frontend', updated);
      setRecommendation(rec);
      setSelectedProject(rec.primaryProject);
      setStep('result');
    }
  };

  const handleRetakeQuiz = () => {
    setCurrentQuizIndex(0);
    setQuizAnswers({});
    setRecommendation(null);
    setSelectedProject(null);
    setStep('quiz');
  };

  const handleSubmissionImages = async (files: FileList | null) => {
    setSubmissionError('');
    if (!files?.length) {
      setSubmissionImages([]);
      return;
    }
    const selectedFiles = Array.from(files).slice(0, 3);
    if (selectedFiles.length !== files.length) {
      setSubmissionError('Selecione no máximo três imagens.');
    }
    if (selectedFiles.some((file) => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) {
      setSubmissionError('Use imagens JPEG, PNG ou WebP.');
      return;
    }
    if (selectedFiles.some((file) => file.size > 2 * 1024 * 1024)) {
      setSubmissionError('Cada imagem deve ter no máximo 2 MB.');
      return;
    }

    try {
      const converted = await Promise.all(selectedFiles.map((file) => new Promise<{ name: string; type: string; data: string }>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          resolve({
            name: file.name,
            type: file.type,
            data: result.includes(',') ? result.split(',')[1] : result,
          });
        };
        reader.onerror = () => reject(new Error('Não foi possível ler uma das imagens.'));
        reader.readAsDataURL(file);
      })));
      setSubmissionImages(converted);
    } catch (error) {
      console.error('[sheets] Failed to read submission image.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      setSubmissionError('Não foi possível ler uma das imagens. Selecione os arquivos novamente.');
    }
  };

  const handleSubmitProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmissionError('');
    setSubmitting(true);
    try {
      const result = await submitToGoogleSheets({
        participantName,
        email: participantEmail,
        team: selectedTrack?.name || '',
        project: selectedProject?.title || '',
        githubUrl,
        description: solutionNotes,
        images: submissionImages,
      });

      if (result.ok) {
        setStep('success');
      } else {
        setSubmissionError(result.error || 'Não foi possível registrar a submissão.');
      }
    } catch (error) {
      console.error('[sheets] Unexpected submission handler failure.', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
      setSubmissionError('Não foi possível processar o envio. Confira os dados e tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#08080A] text-white flex flex-col font-sans">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-[#08080A]/90 backdrop-blur-md border-b border-[#222228]">
        <div className="max-w-[1600px] mx-auto h-16 px-4 sm:px-8 xl:px-12 flex items-center justify-between">
          <div className="cursor-pointer" onClick={() => setStep('track')}>
            <FocusLogo symbolImageSrc="/assets/aistudio/focus_academy_simbolo_transparente_5da74f44.png" />
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono text-[#71717A] hidden sm:inline">Plataforma de Desafios Técnicos</span>
            <button
              type="button"
              onClick={() => setStep('track')}
              className="px-4 py-2 rounded-lg bg-[#FF5A1F] hover:bg-[#FF7340] text-black font-semibold text-xs transition-colors"
            >
              Novo Desafio
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-[1600px] mx-auto px-4 sm:px-8 xl:px-12 py-10 lg:py-12">
        {/* Step 1: Track / Team Selection */}
        {step === 'track' && (
          <div className="space-y-10 animate-fade-in">
            <div className="text-center max-w-5xl mx-auto space-y-4">
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white">
                Sua próxima experiência começa aqui.
              </h1>
              <p className="text-sm sm:text-base text-[#D4D4D8] leading-relaxed">
                Escolha sua equipe, avalie seus conhecimentos e descubra projetos para desenvolver suas habilidades na prática.
              </p>
              <div className="mt-6 pt-0">
                <div className="rounded-xl border border-[#26262C] border-t-[#FF5A1F] border-t-2 bg-[#09090B] px-6 py-5 text-center">
                  <span className="text-lg sm:text-xl font-semibold tracking-wide text-white">
                    Aprenda. Desenvolva. Evolua.
                  </span>
                </div>
              </div>
            </div>

            {loadingQuiz ? (
              <div className="py-20 flex justify-center">
                <Loader2 className="w-8 h-8 text-[#FF5A1F] animate-spin" />
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-6 pt-4">
                {TRACKS.map((track) => {
                  const Icon = track.icon;
                  return (
                    <div
                      key={track.id}
                      onClick={() => handleSelectTrack(track)}
                      className="bg-[#121215] border border-[#26262C] hover:border-[#FF5A1F] rounded-xl p-8 flex flex-col justify-between gap-6 cursor-pointer transition-all group hover:bg-[#16161B]"
                    >
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <div className="w-12 h-12 rounded-xl bg-[#1A1A1F] border border-[#2A2A32] flex items-center justify-center text-[#FF5A1F] group-hover:scale-110 transition-transform">
                            <Icon className="w-6 h-6" />
                          </div>
                          <span className="text-[11px] font-mono uppercase tracking-wider px-2.5 py-1 rounded bg-[#1C1C22] text-[#A1A1AA]">
                            {track.badge}
                          </span>
                        </div>
                        <div className="space-y-2">
                          <h3 className="text-xl font-semibold text-white group-hover:text-[#FF5A1F] transition-colors">
                            {track.name}
                          </h3>
                          <p className="text-sm text-[#A1A1AA] leading-relaxed">
                            {track.description}
                          </p>
                        </div>
                      </div>

                      <div className="pt-4 border-t border-[#26262C] flex items-center justify-between text-xs font-semibold text-[#FF5A1F]">
                        <span>Iniciar quiz da trilha</span>
                        <ArrowRight className="w-4 h-4 group-hover:translate-x-1.5 transition-transform" />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Step 2: Quiz específico para cada equipe */}
        {step === 'quiz' && selectedTrack && (
          <div className="w-full max-w-6xl mx-auto space-y-8 animate-fade-in">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep('track')}
                className="inline-flex items-center gap-2 text-xs font-medium text-[#A1A1AA] hover:text-white transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Trocar de equipe</span>
              </button>
              <span className="text-xs font-mono text-[#FF5A1F] bg-[#1F1410] border border-[#3A2218] px-3 py-1 rounded-full">
                Questão {currentQuizIndex + 1} de {activeQuestions.length}
              </span>
            </div>

            <div className="bg-[#121215] border border-[#26262C] rounded-2xl p-8 sm:p-10 space-y-8 shadow-2xl">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono uppercase text-[#A1A1AA]">
                  <span className="px-2.5 py-1 rounded-md bg-[#1A1A1F] border border-[#2A2A32]">{selectedTrack.name}</span>
                  <span className="px-2.5 py-1 rounded-md bg-[#1A1A1F] border border-[#2A2A32]">{activeQuestions[currentQuizIndex]?.category}</span>
                  <span className="px-2.5 py-1 rounded-md bg-[#1F1410] border border-[#3A2218] text-[#FF5A1F]">{activeQuestions[currentQuizIndex]?.level}</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-semibold text-white leading-snug">
                  {activeQuestions[currentQuizIndex]?.question}
                </h2>
              </div>

              <div className="space-y-3">
                {activeQuestions[currentQuizIndex]?.options.map((opt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleAnswerQuestion(opt.text)}
                    className="w-full text-left px-5 py-4 rounded-xl bg-[#18181D] hover:bg-[#22222B] border border-[#2A2A32] hover:border-[#FF5A1F] text-sm text-white transition-all flex items-center justify-between group"
                  >
                    <span>{opt.text}</span>
                    <ArrowRight className="w-4 h-4 text-[#71717A] group-hover:text-[#FF5A1F] group-hover:translate-x-1 transition-all" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Step 3: Tela de resultado com indicação do projeto recomendado */}
        {step === 'result' && selectedTrack && selectedProject && (
          <div className="w-full max-w-6xl mx-auto space-y-8 animate-fade-in text-center">
            <div className="w-16 h-16 rounded-2xl bg-[#1F1410] border border-[#3A2218] flex items-center justify-center text-[#FF5A1F] mx-auto shadow-lg">
              <Sparkles className="w-8 h-8" />
            </div>

            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#1F1410] border border-[#3A2218] text-xs font-mono text-[#FF5A1F]">
                <span>Nível identificado: {recommendation?.identifiedLevel}</span>
                <span>·</span>
                <span>{recommendation?.matchScore}% Compatibilidade</span>
                <span>·</span>
                <span>{recommendation?.competencies.length}/6 acertos</span>
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-white">
                Projeto recomendado para o seu perfil
              </h1>
              <p className="text-sm text-[#A1A1AA] max-w-md mx-auto">
                Com base nas suas respostas para a equipe de <strong className="text-white">{selectedTrack.name}</strong>, selecionamos o desafio ideal para acelerar sua evolução.
              </p>
            </div>

            <div className="grid md:grid-cols-2 gap-4 text-left">
              <div className="bg-[#121215] border border-[#26262C] rounded-xl p-5 space-y-3">
                <h3 className="text-xs font-mono uppercase tracking-wider text-[#A1A1AA]">Competências demonstradas</h3>
                <div className="flex flex-wrap gap-2">
                  {recommendation?.competencies.length ? recommendation.competencies.map((id) => (
                    <span key={id} className="text-xs px-2.5 py-1 rounded-md bg-[#142019] border border-[#244532] text-[#A7E0B8]">
                      {recommendation.competencyLabels[id] || id}
                    </span>
                  )) : <span className="text-xs text-[#71717A]">Nenhuma competência demonstrada nesta tentativa.</span>}
                </div>
              </div>
              <div className="bg-[#121215] border border-[#26262C] rounded-xl p-5 space-y-3">
                <h3 className="text-xs font-mono uppercase tracking-wider text-[#A1A1AA]">Competências para desenvolver</h3>
                <div className="flex flex-wrap gap-2">
                  {recommendation?.developmentCompetencies.length ? recommendation.developmentCompetencies.map((id) => (
                    <span key={id} className="text-xs px-2.5 py-1 rounded-md bg-[#211A14] border border-[#49301E] text-[#F2C49D]">
                      {recommendation.competencyLabels[id] || id}
                    </span>
                  )) : <span className="text-xs text-[#71717A]">Você demonstrou domínio em todas as competências avaliadas.</span>}
                </div>
              </div>
            </div>

            <div className="bg-[#121215] border border-[#26262C] rounded-2xl p-8 text-left space-y-6">
              <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                <span className="font-mono text-[#FF5A1F]">Equipe {selectedProject.trackName}</span>
                <span className="font-mono bg-[#1E1E24] px-2.5 py-1 rounded text-white">
                  Nível: {selectedProject.level} · +{selectedProject.xpReward} XP
                </span>
              </div>

              <div className="space-y-2">
                <h3 className="text-xl font-semibold text-white">{selectedProject.title}</h3>
                <p className="text-sm text-[#A1A1AA] leading-relaxed">{selectedProject.briefing}</p>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                {selectedProject.tools.map((tool, i) => (
                  <span key={i} className="text-xs font-mono px-2.5 py-1 rounded bg-[#1A1A1F] text-[#D4D4D8] border border-[#2A2A32]">
                    {tool}
                  </span>
                ))}
              </div>

              <div className="pt-4 border-t border-[#26262C] flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={handleRetakeQuiz}
                  className="px-4 py-2.5 rounded-lg bg-[#18181D] hover:bg-[#22222B] text-xs font-medium text-[#A1A1AA] hover:text-white transition-colors"
                >
                  Refazer Quiz
                </button>
                <button
                  type="button"
                  onClick={() => setStep('details')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#FF5A1F] hover:bg-[#FF7340] text-black font-semibold text-xs transition-colors"
                >
                  <span>Ver Página Detalhada do Projeto</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {recommendation && recommendation.alternativeProjects.length > 0 && (
              <div className="text-left space-y-4 pt-4">
                <h3 className="text-sm font-mono uppercase text-[#71717A]">Outras alternativas compatíveis na trilha</h3>
                <div className="grid sm:grid-cols-2 gap-4">
                  {recommendation.alternativeProjects.map((alt) => (
                    <div
                      key={alt.id}
                      onClick={() => {
                        setSelectedProject(alt);
                        setStep('details');
                      }}
                      className="bg-[#121215] border border-[#26262C] hover:border-[#FF5A1F] rounded-xl p-5 cursor-pointer transition-all space-y-2"
                    >
                      <div className="flex items-center justify-between text-[11px] font-mono text-[#A1A1AA]">
                        <span>{alt.level}</span>
                        <span className="text-[#FF5A1F]">+{alt.xpReward} XP</span>
                      </div>
                      <h4 className="font-semibold text-sm text-white">{alt.title}</h4>
                      <p className="text-xs text-[#A1A1AA] line-clamp-2">{alt.briefing}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Step 4: Página detalhada do projeto */}
        {step === 'details' && selectedProject && (
          <div className="space-y-8 animate-fade-in">
            <button
              type="button"
              onClick={() => setStep('result')}
              className="inline-flex items-center gap-2 text-xs font-medium text-[#A1A1AA] hover:text-white transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar ao resultado</span>
            </button>

            {/* Project Header Banner */}
            <div className="bg-[#121215] border border-[#26262C] rounded-2xl p-8 sm:p-10 flex flex-col lg:flex-row lg:items-start justify-between gap-6">
              <div className="space-y-4 max-w-5xl">
                <div className="text-xs font-mono text-[#FF5A1F]">
                  {selectedProject.trackName} · Nível: {selectedProject.level} · +{selectedProject.xpReward} XP
                </div>
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                  {selectedProject.title}
                </h1>
                <p className="text-sm text-[#D4D4D8] leading-relaxed">{selectedProject.briefing}</p>

                <div className="bg-[#18181D] border border-[#2A2A32] rounded-xl p-4 space-y-2">
                  <span className="text-xs font-mono uppercase text-[#71717A]">Cenário do Desafio</span>
                  <p className="text-xs text-[#A1A1AA] leading-relaxed">{selectedProject.scenario}</p>
                </div>
              </div>

              <div className="shrink-0 flex flex-col items-stretch sm:items-end gap-3">
                <button
                  type="button"
                  onClick={() => setStep('submit')}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-[#FF5A1F] hover:bg-[#FF7340] text-black font-semibold text-sm transition-colors whitespace-nowrap shadow-lg"
                >
                  <Send className="w-4 h-4" />
                  <span>Enviar Projeto para Avaliação</span>
                </button>
              </div>
            </div>

            {/* Tools & Objective Strip */}
            <div className="grid md:grid-cols-2 gap-6">
              <div className="bg-[#121215] border border-[#26262C] rounded-xl p-6 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Target className="w-4 h-4 text-[#FF5A1F]" />
                  <span>Objetivo principal</span>
                </div>
                <p className="text-sm text-[#D4D4D8] leading-relaxed">{selectedProject.objective}</p>
              </div>

              <div className="bg-[#121215] border border-[#26262C] rounded-xl p-6 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Wrench className="w-4 h-4 text-[#FF5A1F]" />
                  <span>Ferramentas & Tecnologias</span>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  {selectedProject.tools.map((tool, i) => (
                    <span key={i} className="text-xs font-mono px-3 py-1 rounded bg-[#1A1A1F] text-white border border-[#2A2A32]">
                      {tool}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Grid Sections: Steps, Requirements, Deliverables, Evaluation Criteria */}
            <div className="grid lg:grid-cols-2 gap-6">
              <div className="bg-[#121215] border border-[#26262C] rounded-xl p-6 space-y-4">
                <div className="flex items-center gap-2 text-base font-semibold text-white">
                  <BookOpen className="w-4 h-4 text-[#FF5A1F]" />
                  <h2>Etapas de execução</h2>
                </div>
                <ol className="space-y-3 text-sm text-[#D4D4D8]">
                  {selectedProject.steps.map((stepText, idx) => (
                    <li key={idx} className="flex items-start gap-3">
                      <span className="font-mono text-xs text-[#FF5A1F] tabular-nums pt-0.5 shrink-0">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      <span>{stepText}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="bg-[#121215] border border-[#26262C] rounded-xl p-6 space-y-4">
                <div className="flex items-center gap-2 text-base font-semibold text-white">
                  <ListChecks className="w-4 h-4 text-[#FF5A1F]" />
                  <h2>Requisitos técnicos</h2>
                </div>
                <ul className="space-y-2.5 text-sm text-[#D4D4D8] list-disc pl-5">
                  {selectedProject.requirements.map((req, idx) => (
                    <li key={idx}>{req}</li>
                  ))}
                </ul>
              </div>

              <div className="bg-[#121215] border border-[#26262C] rounded-xl p-6 space-y-4">
                <div className="flex items-center gap-2 text-base font-semibold text-white">
                  <CheckCircle2 className="w-4 h-4 text-[#FF5A1F]" />
                  <h2>Entregáveis esperados</h2>
                </div>
                <ul className="space-y-2.5 text-sm text-[#D4D4D8] list-disc pl-5">
                  {selectedProject.deliverables.map((deliv, idx) => (
                    <li key={idx}>{deliv}</li>
                  ))}
                </ul>
              </div>

              <div className="bg-[#121215] border border-[#26262C] rounded-xl p-6 space-y-4">
                <div className="flex items-center gap-2 text-base font-semibold text-white">
                  <Award className="w-4 h-4 text-[#FF5A1F]" />
                  <h2>Critérios de avaliação</h2>
                </div>
                <ul className="space-y-2.5 text-sm text-[#D4D4D8] list-disc pl-5">
                  {selectedProject.evaluationCriteria.map((crit, idx) => (
                    <li key={idx}>{crit}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* Step 5: Tela de envio de projeto para avaliação */}
        {step === 'submit' && (
          <div className="w-full max-w-4xl mx-auto space-y-8 animate-fade-in">
            <button
              type="button"
              onClick={() => setStep('details')}
              className="inline-flex items-center gap-2 text-xs font-medium text-[#A1A1AA] hover:text-white transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar aos detalhes do projeto</span>
            </button>

            <div className="bg-[#121215] border border-[#26262C] rounded-2xl p-8 sm:p-10 space-y-6 shadow-2xl">
              <div className="space-y-2">
                <h1 className="text-2xl font-bold tracking-tight text-white">
                  Enviar Projeto para Avaliação
                </h1>
                <p className="text-sm text-[#A1A1AA]">
                  Submeta o link do seu repositório GitHub e uma breve descrição da sua solução para análise da comunidade.
                </p>
              </div>

              <form onSubmit={handleSubmitProject} className="space-y-5">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label htmlFor="selected-team" className="block text-xs font-mono uppercase tracking-wider text-[#A1A1AA]">
                      Equipe escolhida
                    </label>
                    <input
                      id="selected-team"
                      type="text"
                      readOnly
                      value={selectedTrack?.name || ''}
                      className="w-full px-4 py-3 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-[#D4D4D8]"
                    />
                  </div>
                  <div className="space-y-2">
                    <label htmlFor="selected-project" className="block text-xs font-mono uppercase tracking-wider text-[#A1A1AA]">
                      Projeto desenvolvido
                    </label>
                    <input
                      id="selected-project"
                      type="text"
                      readOnly
                      value={selectedProject?.title || ''}
                      className="w-full px-4 py-3 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-[#D4D4D8]"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label htmlFor="participant-name" className="block text-xs font-mono uppercase tracking-wider text-[#A1A1AA]">
                      Nome do participante <span className="text-[#FF5A1F]">*</span>
                    </label>
                    <div className="relative">
                      <UserRound className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="participant-name"
                        type="text"
                        required
                        maxLength={120}
                        value={participantName}
                        onChange={(e) => setParticipantName(e.target.value)}
                        placeholder="Seu nome"
                        className="w-full pl-10 pr-4 py-3 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white placeholder:text-[#52525B] focus:outline-none focus:border-[#FF5A1F]"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="participant-email" className="block text-xs font-mono uppercase tracking-wider text-[#A1A1AA]">
                      E-mail <span className="text-[#FF5A1F]">*</span>
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="participant-email"
                        type="email"
                        required
                        maxLength={180}
                        value={participantEmail}
                        onChange={(e) => setParticipantEmail(e.target.value)}
                        placeholder="voce@exemplo.com"
                        className="w-full pl-10 pr-4 py-3 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white placeholder:text-[#52525B] focus:outline-none focus:border-[#FF5A1F]"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <label htmlFor="github-url" className="block text-xs font-mono uppercase tracking-wider text-[#A1A1AA]">
                    URL do Repositório GitHub <span className="text-[#FF5A1F]">*</span>
                  </label>
                  <div className="relative">
                    <Github className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="github-url"
                      type="url"
                      required
                      value={githubUrl}
                      onChange={(e) => setGithubUrl(e.target.value)}
                      placeholder="https://github.com/seu-usuario/seu-repositorio"
                      className="w-full pl-10 pr-4 py-3 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white placeholder:text-[#52525B] focus:outline-none focus:border-[#FF5A1F]"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label htmlFor="solution-notes" className="block text-xs font-mono uppercase tracking-wider text-[#A1A1AA]">
                    Descrição / README <span className="text-[#FF5A1F]">*</span>
                  </label>
                  <textarea
                    id="solution-notes"
                    rows={4}
                    required
                    maxLength={5000}
                    value={solutionNotes}
                    onChange={(e) => setSolutionNotes(e.target.value)}
                    placeholder="Descreva as decisões arquiteturais, principais tecnologias utilizadas ou instruções para testes locais..."
                    className="w-full p-3.5 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white placeholder:text-[#52525B] focus:outline-none focus:border-[#FF5A1F] resize-none"
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="submission-images" className="block text-xs font-mono uppercase tracking-wider text-[#A1A1AA]">
                    Imagens de demonstração (opcional)
                  </label>
                  <div className="relative">
                    <ImageIcon className="w-4 h-4 text-[#71717A] absolute left-3.5 top-3.5 pointer-events-none" />
                    <input
                      id="submission-images"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      onChange={(e) => void handleSubmissionImages(e.target.files)}
                      className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#09090B] border border-[#26262C] text-xs text-[#A1A1AA] file:mr-3 file:border-0 file:bg-[#1A1A1F] file:text-white file:rounded-md file:px-3 file:py-1.5"
                    />
                  </div>
                  <p className="text-xs text-[#71717A]">Até 3 imagens JPEG, PNG ou WebP, com máximo de 2 MB cada.</p>
                </div>

                {submissionError && (
                  <div role="alert" className="rounded-lg border border-[#7F1D1D] bg-[#2A1010] px-4 py-3 text-sm text-[#FCA5A5]">
                    {submissionError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-lg bg-[#FF5A1F] hover:bg-[#FF7340] text-black font-semibold text-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Enviando submissão...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Submeter Entrega</span>
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Step 6: Success Confirmation */}
        {step === 'success' && (
          <div className="w-full max-w-3xl mx-auto space-y-8 animate-fade-in text-center py-10">
            <div className="w-20 h-20 rounded-2xl bg-[#142316] border border-[#27502B] flex items-center justify-center text-[#22C55E] mx-auto shadow-xl">
              <CheckCircle2 className="w-10 h-10" />
            </div>

            <div className="space-y-3">
              <div className="text-xs font-mono text-[#22C55E] uppercase tracking-wider">
                SUBMISSÃO REGISTRADA COM SUCESSO
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                Projeto enviado para avaliação
              </h1>
              <p className="text-sm text-[#A1A1AA] leading-relaxed">
                Sua entrega foi recebida com sucesso. A curadoria técnica da Focus Comunidade analisará seu repositório em breve.
              </p>
            </div>

            <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleRetakeQuiz}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-[#18181D] hover:bg-[#22222B] text-[#D4D4D8] font-semibold text-xs transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Refazer Quiz</span>
              </button>
              <button
                type="button"
                onClick={() => setStep('track')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-[#FF5A1F] hover:bg-[#FF7340] text-black font-semibold text-xs transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Explorar Outros Desafios</span>
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-[#FF5722] min-h-16">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-8 xl:px-12 h-16 flex items-center justify-between gap-4">
          <div className="border-r border-black/25 pr-5 sm:pr-8">
            <FocusLogo
              variant="inverted"
              symbolImageSrc="/assets/aistudio/focus_academy_simbolo_transparente_5da74f44.png"
            />
          </div>
          <div className="flex items-center gap-5 sm:gap-7">
            <a
              href="https://www.linkedin.com/company/focus-tecnologia-co/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="LinkedIn da Focus Comunidade"
              className="text-black hover:text-white transition-colors"
            >
              <Linkedin className="w-6 h-6" />
            </a>
            <a
              href="https://www.instagram.com/comunidadefocus/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram da Focus Comunidade"
              className="text-black hover:text-white transition-colors"
            >
              <Instagram className="w-6 h-6" />
            </a>
            <a
              href="https://discord.gg/4jSzBcJ3M"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Discord da Focus Comunidade"
              className="text-black hover:text-white transition-colors"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" className="w-7 h-7" aria-hidden="true">
                <path d="M20.3 4.5A18.8 18.8 0 0 0 15.7 3l-.6 1.2a17.4 17.4 0 0 0-6.2 0L8.3 3a18.8 18.8 0 0 0-4.6 1.5C1 8.7.3 12.8.7 16.8a18.7 18.7 0 0 0 5.7 2.9l1.2-1.6a7.7 7.7 0 0 1-1.8-.9l.4-.3a13.3 13.3 0 0 0 11.6 0l.4.3a7.7 7.7 0 0 1-1.8.9l1.2 1.6a18.7 18.7 0 0 0 5.7-2.9c.5-4.6-.8-8.7-3-12.3ZM8.1 14.3c-1.1 0-2-1-2-2.3s.9-2.3 2-2.3 2 1 2 2.3-.9 2.3-2 2.3Zm7.8 0c-1.1 0-2-1-2-2.3s.9-2.3 2-2.3 2 1 2 2.3-.9 2.3-2 2.3Z" />
              </svg>
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
