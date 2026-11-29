import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileSearch,
  FolderKanban,
  GitBranch,
  History,
  Image as ImageIcon,
  KeyRound,
  Link as LinkIcon,
  Plus,
  RefreshCw,
  Save,
  Send,
  Trash2,
} from 'lucide-react';
import { sanitizeSafeHttpsUrl } from '../lib/security';
import {
  ANALYSIS_STATUS_LABELS,
  DIFFICULTY_LABELS,
  generateSafeId,
  SUBMISSION_STATUS_LABELS,
  type ActivityEvent,
  type AnalysisReport,
  type AnalysisStatus,
  type Project,
  type Submission,
  type SubmissionStatus,
} from '../types/domain';
import { dataRepository } from '../repositories';
import {
  reprocessStaticTechAnalyzer,
  runStaticTechAnalyzer,
  validateGithubRepository,
} from '../services/apiClient';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface SubmissionsPageProps {
  userUid: string;
  projects?: Project[];
  submissions: Submission[];
  reports: AnalysisReport[];
  activities: ActivityEvent[];
  initialSubmissionId?: string | null;
  onRefreshData: () => Promise<void>;
  onGoToProjects: () => void;
  onInspectReport: (reportId: string) => void;
}

const STATUS_STYLE: Record<SubmissionStatus, string> = {
  in_progress: 'text-[#D4D4D8]',
  pending_review: 'text-amber-400',
  in_review: 'text-sky-400',
  approved: 'text-emerald-400',
  needs_changes: 'text-[#FF5A1F]',
};

function isSafeHttpsUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isLikelyImageUrl(value: string): boolean {
  if (!isSafeHttpsUrl(value)) return false;
  try {
    const { pathname, hostname } = new URL(value.trim());
    if (/\.(png|jpe?g|webp|gif|avif|svg)$/i.test(pathname)) return true;
    if (
      hostname.includes('imgur.com') ||
      hostname.includes('user-images.githubusercontent.com') ||
      hostname.includes('raw.githubusercontent.com') ||
      hostname.includes('images.unsplash.com')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function SubmissionsPage({
  userUid,
  projects = [],
  submissions,
  reports,
  activities,
  initialSubmissionId,
  onRefreshData,
  onGoToProjects,
  onInspectReport,
}: SubmissionsPageProps) {
  const [selectedId, setSelectedId] = useState<string | null>(
    initialSubmissionId || submissions[0]?.id || null
  );
  const [githubUrl, setGithubUrl] = useState('');
  const [solutionDescription, setSolutionDescription] = useState('');
  const [techInput, setTechInput] = useState('');
  const [previewImageUrl, setPreviewImageUrl] = useState('');
  const [imageLoadError, setImageLoadError] = useState(false);
  const [evidenceUrls, setEvidenceUrls] = useState<string[]>([]);
  const [newEvidenceUrl, setNewEvidenceUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisPhase, setAnalysisPhase] = useState<AnalysisStatus | null>(null);
  const [showPrivateToken, setShowPrivateToken] = useState(false);
  const [githubAccessToken, setGithubAccessToken] = useState('');
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  useEffect(() => {
    if (initialSubmissionId && submissions.some((s) => s.id === initialSubmissionId)) {
      setSelectedId(initialSubmissionId);
    }
  }, [initialSubmissionId, submissions]);

  const selected = submissions.find((s) => s.id === selectedId) || submissions[0] || null;
  const linkedReport = selected?.latestReportId
    ? reports.find((r) => r.id === selected.latestReportId) || null
    : null;

  const submissionHistory = useMemo(() => {
    if (!selected) return [];
    return activities.filter((a) => a.submissionId === selected.id);
  }, [activities, selected]);

  const submissionReports = useMemo(() => {
    if (!selected) return [];
    return reports.filter((r) => r.submissionId === selected.id);
  }, [reports, selected]);

  useEffect(() => {
    if (!selected) return;
    setSelectedId(selected.id);
    setGithubUrl(selected.githubUrl || '');
    setSolutionDescription(selected.solutionDescription || '');
    setTechInput(selected.technologiesUsed.join(', '));
    const storedEvidences = selected.evidenceUrls || [];
    const firstImg = storedEvidences.find((u) => isLikelyImageUrl(u)) || '';
    setPreviewImageUrl(firstImg);
    setImageLoadError(false);
    setEvidenceUrls(firstImg ? storedEvidences.filter((u) => u !== firstImg) : storedEvidences);
    setFeedback(null);
  }, [selected?.id]);

  const isLocked = selected?.status === 'approved' || selected?.status === 'in_review';

  const buildCombinedEvidences = (): string[] => {
    const cleanImg = previewImageUrl.trim();
    const list: string[] = [];
    if (cleanImg && isSafeHttpsUrl(cleanImg)) {
      list.push(cleanImg);
    }
    for (const url of evidenceUrls) {
      if (url && !list.includes(url)) {
        list.push(url);
      }
    }
    return list.slice(0, 10);
  };

  const handleAddEvidence = () => {
    const trimmed = newEvidenceUrl.trim();
    if (!trimmed) return;
    if (!isSafeHttpsUrl(trimmed)) {
      setFeedback({ type: 'error', text: 'Informe uma URL válida começando com https:// ou http://.' });
      return;
    }
    if (evidenceUrls.length >= 9) {
      setFeedback({ type: 'error', text: 'Limite máximo de anexos de evidência atingido.' });
      return;
    }
    setEvidenceUrls((prev) => [...prev, trimmed]);
    setNewEvidenceUrl('');
    setFeedback(null);
  };

  const handleRemoveEvidence = (index: number) => {
    setEvidenceUrls((prev) => prev.filter((_, i) => i !== index));
  };

  const parseTechnologies = (): string[] =>
    techInput
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 20);

  const validateForReview = (): boolean => {
    const cleanGithub = githubUrl.trim();
    if (!/^https:\/\/(?:www\.)?github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\.git)?\/?$/.test(cleanGithub)) {
      setFeedback({
        type: 'error',
        text: 'Para enviar para análise, informe um link público válido do GitHub (https://github.com/usuario/repositorio).',
      });
      return false;
    }
    if (solutionDescription.trim().length < 20) {
      setFeedback({
        type: 'error',
        text: 'Adicione uma descrição técnica da solução (mínimo 20 caracteres) antes de enviar.',
      });
      return false;
    }
    if (previewImageUrl.trim() && !isSafeHttpsUrl(previewImageUrl.trim())) {
      setFeedback({
        type: 'error',
        text: 'A URL da imagem de demonstração deve começar com https:// ou http://.',
      });
      return false;
    }
    return true;
  };

  const handleRequestSubmitReview = () => {
    setFeedback(null);
    if (!validateForReview()) return;
    setConfirmSubmitOpen(true);
  };

  const handleSave = async (targetStatus: 'in_progress' | 'pending_review') => {
    if (!selected) return;
    setFeedback(null);

    if (previewImageUrl.trim() && !isSafeHttpsUrl(previewImageUrl.trim())) {
      setFeedback({
        type: 'error',
        text: 'A URL da imagem de demonstração deve começar com https:// ou http://.',
      });
      return;
    }

    if (targetStatus === 'pending_review' && !validateForReview()) {
      return;
    }

    const cleanGithub = githubUrl.trim();
    const combinedEvidences = buildCombinedEvidences();

    const tokenForValidation = githubAccessToken.trim();
    setSaving(true);
    try {
      if (targetStatus === 'pending_review') {
        const repoCheck = await validateGithubRepository(
          cleanGithub,
          tokenForValidation || undefined
        );
        if (!repoCheck.valid) {
          setFeedback({
            type: 'error',
            text:
              repoCheck.error ||
              'Repositório não encontrado ou privado no GitHub. Verifique a URL ou informe um token temporário.',
          });
          setConfirmSubmitOpen(false);
          setSaving(false);
          return;
        }
      }

      const techs = parseTechnologies();
      await dataRepository.updateMemberSubmission(selected.id, {
        status: targetStatus,
        githubUrl: cleanGithub,
        solutionDescription: solutionDescription.trim(),
        technologiesUsed: techs,
        evidenceUrls: combinedEvidences,
        latestReportId: selected.latestReportId || '',
      });

      if (targetStatus === 'pending_review') {
        await dataRepository.createActivityEvent({
          id: generateSafeId('act'),
          userId: userUid,
          type: 'submission_sent',
          title: `Submissão enviada: ${selected.projectTitle}`,
          description: `Repositório ${cleanGithub} enviado para avaliação técnica da curadoria.`,
          area: selected.categoryName,
          projectId: selected.projectId,
          submissionId: selected.id,
          xpDelta: 0,
          technologies: techs.slice(0, 15),
          skills: [],
        });
      }

      await onRefreshData();
      setConfirmSubmitOpen(false);
      setFeedback({
        type: 'success',
        text:
          targetStatus === 'pending_review'
            ? 'Projeto enviado para análise técnica! Acompanhe o status e o histórico de entregas nesta tela.'
            : 'Rascunho da submissão salvo com sucesso.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao atualizar a submissão.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRunAnalyzer = async (isReprocess = false) => {
    if (!selected) return;
    setFeedback(null);
    const cleanGithub = githubUrl.trim();
    if (!/^https:\/\/(?:www\.)?github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\.git)?\/?$/.test(cleanGithub)) {
      setFeedback({
        type: 'error',
        text: 'Informe uma URL válida no formato https://github.com/usuario/repositorio.',
      });
      return;
    }

    const tokenForRun = githubAccessToken.trim();
    setGithubAccessToken('');
    setAnalyzing(true);
    setAnalysisPhase('pending');

    const reportId = generateSafeId('rep');
    const linkedProject = projects.find((p) => p.id === selected.projectId);
    const projectTitle = linkedProject?.title || selected.projectTitle;

    try {
      setAnalysisPhase('processing');
      await dataRepository.createProcessingAnalysisReport({
        id: reportId,
        submissionId: selected.id,
        projectId: selected.projectId,
        projectTitle,
        userId: userUid,
        githubUrl: cleanGithub,
      });

      const runner = isReprocess ? reprocessStaticTechAnalyzer : runStaticTechAnalyzer;
      const rawReport = await runner(cleanGithub, {
        projectTitle,
        projectRequirements: linkedProject?.requirements || [],
        declaredTechnologies: parseTechnologies(),
        githubAccessToken: tokenForRun || undefined,
      });

      const mergedTechs = Array.from(
        new Set([...parseTechnologies(), ...rawReport.detectedTechnologies])
      ).slice(0, 20);
      setTechInput(mergedTechs.join(', '));

      await dataRepository.finalizeAnalysisReportAtomic({
        reportId,
        submissionId: selected.id,
        userId: userUid,
        projectTitle,
        githubUrl: cleanGithub,
        updateSubmissionFields: !isLocked
          ? {
              status: selected.status === 'needs_changes' ? 'in_progress' : selected.status,
              solutionDescription: solutionDescription.trim(),
              technologiesUsed: mergedTechs,
              evidenceUrls: buildCombinedEvidences(),
            }
          : undefined,
        reportData: {
          ...rawReport,
          projectTitle,
          codeExecuted: false,
        },
        syncInDevelopmentSkills: true,
      });

      const finalStatus = rawReport.analysisStatus || 'completed';
      setAnalysisPhase(finalStatus);

      await dataRepository.createActivityEvent({
        id: generateSafeId('act'),
        userId: userUid,
        type: 'analysis_completed',
        title: `Tech Analyzer (${ANALYSIS_STATUS_LABELS[finalStatus]}): ${rawReport.repositoryFullName}`,
        description: `${rawReport.filesScanned} arquivos inspecionados estaticamente (${rawReport.detectedTechnologies.length} tecnologias e ${rawReport.demonstratedSkills.length} competências identificadas).`,
        area: selected.categoryName,
        projectId: selected.projectId,
        submissionId: selected.id,
        xpDelta: 0,
        technologies: rawReport.detectedTechnologies.slice(0, 15),
        skills: rawReport.demonstratedSkills.slice(0, 15),
      });

      await onRefreshData();
      setFeedback({
        type: 'success',
        text: `Análise estática concluída (${ANALYSIS_STATUS_LABELS[finalStatus]}) para ${rawReport.repositoryFullName}. Relatório e competências em desenvolvimento atualizados.`,
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Erro ao executar o Tech Analyzer.';
      setAnalysisPhase('failed');
      setFeedback({ type: 'error', text: errMsg });
      try {
        await dataRepository.finalizeAnalysisReportAtomic({
          reportId,
          submissionId: selected.id,
          userId: userUid,
          projectTitle,
          githubUrl: cleanGithub,
          failedErrorMessage: errMsg,
          syncInDevelopmentSkills: false,
        });
        await onRefreshData();
      } catch {
        // Ignore secondary failure
      }
    } finally {
      setAnalyzing(false);
    }
  };

  if (submissions.length === 0) {
    return (
      <div className="bg-[#121215] border border-[#26262C] rounded-xl p-12 text-center max-w-2xl mx-auto">
        <h1 className="text-xl font-semibold mb-2">Nenhuma submissão iniciada</h1>
        <p className="text-sm text-[#A1A1AA] mb-6">
          Selecione um projeto no Hub para iniciar seu desenvolvimento, enviar o link do GitHub, anexar imagem da solução e acompanhar a análise técnica.
        </p>
        <button
          type="button"
          onClick={onGoToProjects}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#FF5A1F] hover:bg-[#FF7340] text-black font-semibold text-sm transition-colors"
        >
          <FolderKanban className="w-4 h-4" />
          <span>Ir para o Hub de Projetos</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Submissões</h1>
        <p className="text-sm text-[#A1A1AA] mt-1">
          Envie o link do GitHub, descreva sua solução, anexe imagem demonstrativa, execute a análise estática e acompanhe o histórico de entregas.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left List of Member Submissions */}
        <div className="lg:col-span-4 bg-[#121215] border border-[#26262C] rounded-xl divide-y divide-[#26262C] overflow-hidden">
          {submissions.map((sub) => {
            const isCurrent = selected?.id === sub.id;
            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => setSelectedId(sub.id)}
                className={`w-full text-left p-4 transition-colors ${
                  isCurrent ? 'bg-[#1A1A1F]' : 'hover:bg-[#16161B]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs mb-1">
                  <span className="text-[#A1A1AA] truncate">{sub.categoryName}</span>
                  <span className={`font-medium shrink-0 ${STATUS_STYLE[sub.status]}`}>
                    {SUBMISSION_STATUS_LABELS[sub.status]}
                  </span>
                </div>
                <div className="text-sm font-medium text-white truncate">{sub.projectTitle}</div>
                <div className="text-xs text-[#71717A] mt-1 font-mono tabular-nums">
                  {DIFFICULTY_LABELS[sub.difficulty]} · Atualizado em{' '}
                  {new Date(sub.updatedAt).toLocaleDateString('pt-BR')}
                </div>
              </button>
            );
          })}
        </div>

        {/* Right Submission Editor + Delivery History */}
        {selected && (
          <div className="lg:col-span-8 space-y-6">
            <div className="bg-[#121215] border border-[#26262C] rounded-xl p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-[#26262C]">
                <div>
                  <div className="text-xs text-[#A1A1AA] mb-1">
                    {selected.categoryName} · {DIFFICULTY_LABELS[selected.difficulty]}
                  </div>
                  <h2 className="text-xl font-semibold text-white">{selected.projectTitle}</h2>
                </div>
                <div className="text-right shrink-0">
                  <div className={`text-sm font-semibold ${STATUS_STYLE[selected.status]}`}>
                    {SUBMISSION_STATUS_LABELS[selected.status]}
                  </div>
                  {selected.xpAwarded > 0 && (
                    <div className="text-xs font-mono text-[#FF5A1F] tabular-nums mt-0.5">
                      +{selected.xpAwarded} XP validados
                    </div>
                  )}
                </div>
              </div>

              {selected.reviewerNotes && (
                <div className="p-4 rounded-lg bg-[#1A1A1F] border border-[#2F2F38] space-y-1">
                  <div className="text-xs font-semibold text-[#FF5A1F]">
                    Parecer da Curadoria Técnica
                  </div>
                  <p className="text-sm text-[#D4D4D8] leading-relaxed">{selected.reviewerNotes}</p>
                </div>
              )}

              {feedback && (
                <div
                  className={`p-3.5 rounded-lg text-xs flex items-start gap-2.5 border ${
                    feedback.type === 'error'
                      ? 'bg-red-950/40 border-red-800/60 text-red-200'
                      : 'bg-emerald-950/40 border-emerald-800/60 text-emerald-200'
                  }`}
                >
                  {feedback.type === 'error' ? (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                  )}
                  <span>{feedback.text}</span>
                </div>
              )}

              {/* GitHub Repository URL + Python Analyzer Trigger */}
              <div className="space-y-2">
                <label htmlFor="sub-github" className="block text-xs font-medium text-[#D4D4D8]">
                  Link do repositório público no GitHub
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <GitBranch className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="sub-github"
                      type="url"
                      disabled={isLocked}
                      value={githubUrl}
                      onChange={(e) => setGithubUrl(e.target.value)}
                      placeholder="https://github.com/usuario/repositorio"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white placeholder:text-[#52525B] focus:outline-none focus:border-[#FF5A1F] disabled:opacity-60"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={analyzing || !githubUrl.trim()}
                    onClick={() => void handleRunAnalyzer(false)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1A1A1F] hover:bg-[#25252D] border border-[#2F2F38] text-xs font-semibold text-white transition-colors whitespace-nowrap disabled:opacity-50"
                  >
                    <FileSearch className="w-4 h-4 text-[#FF5A1F]" />
                    <span>
                      {analyzing
                        ? analysisPhase === 'processing'
                          ? 'Processando...'
                          : 'Preparando...'
                        : 'Executar Tech Analyzer'}
                    </span>
                  </button>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-[#71717A]">
                    A análise estática consulta a GitHub API sem executar código submetido e registra um relatório auditável.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowPrivateToken((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-xs text-[#A1A1AA] hover:text-white"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-[#FF5A1F]" />
                    <span>{showPrivateToken ? 'Ocultar token privado' : 'Repositório privado?'}</span>
                  </button>
                </div>

                {showPrivateToken && (
                  <div className="p-3 rounded-lg bg-[#09090B] border border-[#26262C] space-y-1.5">
                    <label htmlFor="sub-gh-token" className="block text-xs text-[#D4D4D8]">
                      Token GitHub temporário (somente leitura · descartado após o uso)
                    </label>
                    <input
                      id="sub-gh-token"
                      type="password"
                      autoComplete="off"
                      value={githubAccessToken}
                      onChange={(e) => setGithubAccessToken(e.target.value)}
                      placeholder="github_pat_... ou ghp_..."
                      className="w-full px-3 py-2 rounded-lg bg-[#121215] border border-[#26262C] text-xs font-mono text-white placeholder:text-[#52525B] focus:outline-none focus:border-[#FF5A1F]"
                    />
                  </div>
                )}
              </div>

              {/* Linked Report Quick Preview */}
              {linkedReport && (
                <div className="p-4 rounded-lg bg-[#0E0E11] border border-[#26262C] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-xs text-[#A1A1AA] flex flex-wrap items-center gap-1.5">
                      <span>Último relatório</span>
                      <span>·</span>
                      <span className="font-mono text-white">{linkedReport.repositoryFullName}</span>
                      <span>·</span>
                      <span className="font-medium text-[#FF5A1F]">
                        {ANALYSIS_STATUS_LABELS[linkedReport.analysisStatus || 'completed']}
                      </span>
                    </div>
                    <div className="text-xs text-[#71717A] font-mono tabular-nums">
                      {linkedReport.filesScanned} arquivos · {linkedReport.detectedTechnologies.length}{' '}
                      tecnologias · {linkedReport.demonstratedSkills.length} competências ·{' '}
                      {linkedReport.humanReviewPoints?.length || 0} ponto(s) de revisão
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      disabled={analyzing}
                      onClick={() => void handleRunAnalyzer(true)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#A1A1AA] hover:text-white whitespace-nowrap disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${analyzing ? 'animate-spin' : ''}`} />
                      <span>Reprocessar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspectReport(linkedReport.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FF5A1F] hover:text-[#FF7340] whitespace-nowrap"
                    >
                      <FileSearch className="w-3.5 h-3.5" />
                      <span>Abrir relatório completo</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Solution Description */}
              <div className="space-y-2">
                <label htmlFor="sub-desc" className="block text-xs font-medium text-[#D4D4D8]">
                  Descrição técnica da solução
                </label>
                <textarea
                  id="sub-desc"
                  rows={4}
                  disabled={isLocked}
                  value={solutionDescription}
                  onChange={(e) => setSolutionDescription(e.target.value)}
                  placeholder="Explique as decisões de arquitetura, desafios técnicos resolvidos e instruções de validação..."
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white placeholder:text-[#52525B] focus:outline-none focus:border-[#FF5A1F] disabled:opacity-60"
                />
              </div>

              {/* Demonstration Image Field + Live Preview */}
              <div className="space-y-2.5">
                <label htmlFor="sub-image" className="block text-xs font-medium text-[#D4D4D8]">
                  Imagem da solução (URL de captura de tela ou arquitetura)
                </label>
                <div className="relative">
                  <ImageIcon className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="sub-image"
                    type="url"
                    disabled={isLocked}
                    value={previewImageUrl}
                    onChange={(e) => {
                      setPreviewImageUrl(e.target.value);
                      setImageLoadError(false);
                    }}
                    placeholder="https://raw.githubusercontent.com/usuario/repo/main/docs/preview.png"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white placeholder:text-[#52525B] focus:outline-none focus:border-[#FF5A1F] disabled:opacity-60"
                  />
                </div>

                {previewImageUrl.trim() && isSafeHttpsUrl(previewImageUrl.trim()) && (
                  <div className="rounded-lg border border-[#26262C] bg-[#09090B] overflow-hidden">
                    {!imageLoadError ? (
                      <img
                        src={previewImageUrl.trim()}
                        alt={`Prévia visual de ${selected.projectTitle}`}
                        referrerPolicy="no-referrer"
                        onError={() => setImageLoadError(true)}
                        className="w-full max-h-64 object-cover"
                      />
                    ) : (
                      <div className="p-4 text-xs text-[#A1A1AA]">
                        Não foi possível carregar a prévia direta desta URL, mas o link será preservado como evidência da entrega.
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Technologies Used */}
              <div className="space-y-2">
                <label htmlFor="sub-techs" className="block text-xs font-medium text-[#D4D4D8]">
                  Tecnologias utilizadas (separadas por vírgula)
                </label>
                <input
                  id="sub-techs"
                  type="text"
                  disabled={isLocked}
                  value={techInput}
                  onChange={(e) => setTechInput(e.target.value)}
                  placeholder="TypeScript, React, Node.js, Docker, PostgreSQL"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white placeholder:text-[#52525B] focus:outline-none focus:border-[#FF5A1F] disabled:opacity-60"
                />
              </div>

              {/* Complementary Evidence Links */}
              <div className="space-y-2.5">
                <label htmlFor="sub-evidence" className="block text-xs font-medium text-[#D4D4D8]">
                  Links complementares (deploy em produção, documentação ou demonstração)
                </label>
                {!isLocked && (
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <LinkIcon className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="sub-evidence"
                        type="url"
                        value={newEvidenceUrl}
                        onChange={(e) => setNewEvidenceUrl(e.target.value)}
                        placeholder="https://seu-deploy.exemplo.com"
                        className="w-full pl-10 pr-3.5 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white placeholder:text-[#52525B] focus:outline-none focus:border-[#FF5A1F]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleAddEvidence}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1A1A1F] hover:bg-[#23232A] border border-[#26262C] text-xs font-medium text-white whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Anexar</span>
                    </button>
                  </div>
                )}

                {evidenceUrls.length > 0 && (
                  <ul className="divide-y divide-[#26262C] border border-[#26262C] rounded-lg bg-[#09090B]">
                    {evidenceUrls.map((url, idx) => {
                      const safeUrl = sanitizeSafeHttpsUrl(url);
                      return (
                      <li
                        key={idx}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                      >
                        {safeUrl ? (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-[#D4D4D8] hover:text-[#FF5A1F] truncate"
                          >
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{safeUrl}</span>
                          </a>
                        ) : (
                          <span className="text-[#71717A] truncate">URL bloqueada por segurança</span>
                        )}
                        {!isLocked && (
                          <button
                            type="button"
                            onClick={() => handleRemoveEvidence(idx)}
                            className="inline-flex items-center gap-1 text-[#71717A] hover:text-red-400 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remover</span>
                          </button>
                        )}
                      </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Action Buttons */}
              {!isLocked && (
                <div className="pt-4 border-t border-[#26262C] flex flex-wrap items-center justify-end gap-3">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSave('in_progress')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1A1A1F] hover:bg-[#23232A] border border-[#26262C] text-xs font-medium text-white transition-colors disabled:opacity-60"
                  >
                    <Save className="w-4 h-4" />
                    <span>Salvar andamento</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleRequestSubmitReview}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#FF5A1F] hover:bg-[#FF7340] text-black font-semibold text-xs transition-colors disabled:opacity-60"
                  >
                    <Send className="w-4 h-4" />
                    <span>Enviar para análise</span>
                  </button>
                </div>
              )}
            </div>

            {/* Delivery History & Analysis Runs */}
            <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-[#FF5A1F]" />
                  <h3 className="text-base font-semibold">Histórico de entregas</h3>
                </div>
                <span className="text-xs font-mono text-[#71717A] tabular-nums">
                  {submissionHistory.length} evento(s) · {submissionReports.length} análise(s)
                </span>
              </div>

              {submissionHistory.length === 0 ? (
                <p className="text-xs text-[#A1A1AA]">
                  Os envios de repositório, execuções do Tech Analyzer e revisões da curadoria ficam registrados nesta linha do tempo.
                </p>
              ) : (
                <ol className="divide-y divide-[#26262C]">
                  {submissionHistory.map((item) => (
                    <li key={item.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-4">
                      <div className="space-y-0.5 min-w-0">
                        <div className="text-sm font-medium text-white">{item.title}</div>
                        <p className="text-xs text-[#A1A1AA] leading-relaxed">{item.description}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="inline-flex items-center gap-1 text-xs font-mono text-[#71717A] tabular-nums">
                          <Clock className="w-3 h-3" />
                          <span>{new Date(item.createdAt).toLocaleDateString('pt-BR')}</span>
                        </div>
                        {item.xpDelta > 0 && (
                          <div className="text-xs font-mono text-[#FF5A1F] tabular-nums mt-0.5">
                            +{item.xpDelta} XP
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmSubmitOpen}
        title="Enviar submissão para análise técnica?"
        description={`Seu repositório (${githubUrl.trim()}) e a descrição da solução serão enviados à fila da curadoria Focus para revisão e validação de XP.`}
        confirmLabel="Confirmar envio"
        busy={saving}
        onCancel={() => setConfirmSubmitOpen(false)}
        onConfirm={() => handleSave('pending_review')}
      />
    </div>
  );
}
