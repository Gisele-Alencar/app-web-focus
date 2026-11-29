import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileCode2,
  FileSearch,
  GitBranch,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  ANALYSIS_STATUS_LABELS,
  generateSafeId,
  type AnalysisReport,
  type AnalysisStatus,
  type Project,
  type Submission,
} from '../types/domain';
import { dataRepository } from '../repositories';
import { sanitizeGithubRepoUrl } from '../lib/security';
import { reprocessStaticTechAnalyzer, runStaticTechAnalyzer } from '../services/apiClient';

interface TechAnalyzerPageProps {
  userUid: string;
  projects?: Project[];
  submissions: Submission[];
  reports: AnalysisReport[];
  initialReportId?: string | null;
  onRefreshData: () => Promise<void>;
}

const ANALYSIS_STATUS_STYLE: Record<AnalysisStatus, string> = {
  pending: 'text-[#A1A1AA]',
  processing: 'text-sky-400',
  completed: 'text-emerald-400',
  requires_review: 'text-amber-400',
  failed: 'text-red-400',
};

export function TechAnalyzerPage({
  userUid,
  projects = [],
  submissions,
  reports,
  initialReportId,
  onRefreshData,
}: TechAnalyzerPageProps) {
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string>(
    submissions[0]?.id || ''
  );
  const [githubUrl, setGithubUrl] = useState<string>(submissions[0]?.githubUrl || '');
  const [showPrivateToken, setShowPrivateToken] = useState(false);
  const [githubAccessToken, setGithubAccessToken] = useState('');
  const [selectedReportId, setSelectedReportId] = useState<string | null>(
    initialReportId || reports[0]?.id || null
  );
  const [liveStatus, setLiveStatus] = useState<AnalysisStatus | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialReportId) {
      setSelectedReportId(initialReportId);
    } else if (!selectedReportId && reports[0]) {
      setSelectedReportId(reports[0].id);
    }
  }, [initialReportId, reports, selectedReportId]);

  const activeReport =
    reports.find((r) => r.id === selectedReportId) || reports[0] || null;

  const handleSelectSubmission = (subId: string) => {
    setSelectedSubmissionId(subId);
    const found = submissions.find((s) => s.id === subId);
    if (found?.githubUrl) {
      setGithubUrl(found.githubUrl);
    }
  };

  const executeAnalysis = async (
    targetSub: Submission,
    targetUrl: string,
    isReprocess: boolean
  ) => {
    setError(null);
    const cleanUrl = targetUrl.trim();
    if (!/^https:\/\/(?:www\.)?github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\.git)?\/?$/.test(cleanUrl)) {
      setError('Informe um repositório válido no formato https://github.com/usuario/repositorio.');
      return;
    }

    const tokenForRun = githubAccessToken.trim();
    setGithubAccessToken(''); // Immediately clear from component state (memory-only)
    setRunning(true);
    setLiveStatus('pending');

    const reportId = generateSafeId('rep');
    const linkedProject = projects.find((p) => p.id === targetSub.projectId);
    const projectTitle = linkedProject?.title || targetSub.projectTitle;

    try {
      setLiveStatus('processing');
      await dataRepository.createProcessingAnalysisReport({
        id: reportId,
        submissionId: targetSub.id,
        projectId: targetSub.projectId,
        projectTitle,
        userId: userUid,
        githubUrl: cleanUrl,
      });

      const runner = isReprocess ? reprocessStaticTechAnalyzer : runStaticTechAnalyzer;
      const rawReport = await runner(cleanUrl, {
        projectTitle,
        projectRequirements: linkedProject?.requirements || [],
        declaredTechnologies: targetSub.technologiesUsed,
        githubAccessToken: tokenForRun || undefined,
      });

      const mergedTechs = Array.from(
        new Set([...targetSub.technologiesUsed, ...rawReport.detectedTechnologies])
      ).slice(0, 20);

      const shouldUpdateSub = targetSub.status !== 'approved' && targetSub.status !== 'in_review';
      await dataRepository.finalizeAnalysisReportAtomic({
        reportId,
        submissionId: targetSub.id,
        userId: userUid,
        projectTitle,
        githubUrl: cleanUrl,
        updateSubmissionFields: shouldUpdateSub
          ? {
              status: targetSub.status,
              solutionDescription: targetSub.solutionDescription,
              technologiesUsed: mergedTechs,
              evidenceUrls: targetSub.evidenceUrls,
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
      setLiveStatus(finalStatus);

      await dataRepository.createActivityEvent({
        id: generateSafeId('act'),
        userId: userUid,
        type: 'analysis_completed',
        title: `${isReprocess ? 'Reanálise' : 'Análise estática'}: ${rawReport.repositoryFullName}`,
        description: `Inspeção Python (${ANALYSIS_STATUS_LABELS[finalStatus]}) em ${rawReport.filesScanned} arquivos (${rawReport.detectedTechnologies.length} tecnologias, ${rawReport.demonstratedSkills.length} competências).`,
        area: targetSub.categoryName,
        projectId: targetSub.projectId,
        submissionId: targetSub.id,
        xpDelta: 0,
        technologies: rawReport.detectedTechnologies.slice(0, 15),
        skills: rawReport.demonstratedSkills.slice(0, 15),
      });

      await onRefreshData();
      setSelectedReportId(reportId);
    } catch (err) {
      const errMessage =
        err instanceof Error ? err.message : 'Erro ao executar a análise estática.';
      setLiveStatus('failed');
      setError(errMessage);
      try {
        await dataRepository.finalizeAnalysisReportAtomic({
          reportId,
          submissionId: targetSub.id,
          userId: userUid,
          projectTitle,
          githubUrl: cleanUrl,
          failedErrorMessage: errMessage,
          syncInDevelopmentSkills: false,
        });
        await onRefreshData();
        setSelectedReportId(reportId);
      } catch {
        // Ignore secondary failure if pending doc could not be created
      }
    } finally {
      setRunning(false);
    }
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    const sub = submissions.find((s) => s.id === selectedSubmissionId);
    if (!sub) {
      setError('Inicie ao menos um projeto no Project Hub para vincular o relatório do Tech Analyzer.');
      return;
    }
    await executeAnalysis(sub, githubUrl, false);
  };

  const handleReprocessActive = async () => {
    if (!activeReport) return;
    const sub =
      submissions.find((s) => s.id === activeReport.submissionId) ||
      submissions.find((s) => s.id === selectedSubmissionId);
    if (!sub) {
      setError('Submissão vinculada não encontrada para reprocessamento.');
      return;
    }
    await executeAnalysis(sub, activeReport.repositoryUrl, true);
  };

  const activeStatus: AnalysisStatus = activeReport?.analysisStatus || 'completed';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Tech Analyzer</h1>
        <p className="text-sm text-[#A1A1AA] mt-1">
          Inspeção estática real via Python e GitHub REST API. Identifica linguagens, frameworks, bibliotecas, ferramentas e evidências sem executar código e destaca pontos para revisão humana.
        </p>
      </div>

      {/* Run Analyzer Form */}
      <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6">
        <form onSubmit={handleAnalyze} className="space-y-4">
          <div className="grid md:grid-cols-12 gap-4">
            <div className="md:col-span-4">
              <label htmlFor="an-sub" className="block text-xs font-medium text-[#D4D4D8] mb-1.5">
                Submissão vinculada
              </label>
              <select
                id="an-sub"
                value={selectedSubmissionId}
                onChange={(e) => handleSelectSubmission(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white focus:outline-none focus:border-[#FF5A1F]"
              >
                {submissions.length === 0 && (
                  <option value="">Inicie um projeto primeiro</option>
                )}
                {submissions.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.projectTitle}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-5">
              <label htmlFor="an-url" className="block text-xs font-medium text-[#D4D4D8] mb-1.5">
                URL do repositório no GitHub
              </label>
              <div className="relative">
                <GitBranch className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="an-url"
                  type="url"
                  required
                  value={githubUrl}
                  onChange={(e) => setGithubUrl(e.target.value)}
                  placeholder="https://github.com/usuario/repositorio"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white placeholder:text-[#52525B] focus:outline-none focus:border-[#FF5A1F]"
                />
              </div>
            </div>

            <div className="md:col-span-3 flex items-end">
              <button
                type="submit"
                disabled={running || submissions.length === 0}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#FF5A1F] hover:bg-[#FF7340] text-black font-semibold text-sm transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                <FileSearch className="w-4 h-4 shrink-0" />
                <span>
                  {running
                    ? liveStatus === 'processing'
                      ? 'Processando...'
                      : 'Iniciando...'
                    : 'Analisar repositório'}
                </span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowPrivateToken((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs text-[#A1A1AA] hover:text-white transition-colors"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#FF5A1F]" />
              <span>
                {showPrivateToken
                  ? 'Ocultar autorização para repositório privado'
                  : 'Repositório privado? Informar token temporário de leitura'}
              </span>
            </button>

            {liveStatus && (
              <span className={`text-xs font-mono ${ANALYSIS_STATUS_STYLE[liveStatus]}`}>
                Estado atual: {ANALYSIS_STATUS_LABELS[liveStatus]}
              </span>
            )}
          </div>

          {showPrivateToken && (
            <div className="p-3.5 rounded-lg bg-[#09090B] border border-[#26262C] space-y-2">
              <label htmlFor="an-token" className="block text-xs font-medium text-[#D4D4D8]">
                GitHub Personal Access Token (somente leitura · uso em memória, nunca armazenado)
              </label>
              <input
                id="an-token"
                type="password"
                autoComplete="off"
                value={githubAccessToken}
                onChange={(e) => setGithubAccessToken(e.target.value)}
                placeholder="github_pat_... ou ghp_..."
                className="w-full px-3.5 py-2 rounded-lg bg-[#121215] border border-[#26262C] text-xs font-mono text-white placeholder:text-[#52525B] focus:outline-none focus:border-[#FF5A1F]"
              />
              <p className="text-[11px] text-[#71717A]">
                O token é transmitido apenas para esta consulta à GitHub API e descartado imediatamente após a análise — jamais salvo no banco de dados ou nos relatórios.
              </p>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-lg bg-red-950/40 border border-red-800/60 text-red-200 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
              <span>{error}</span>
            </div>
          )}
        </form>
      </section>

      {/* Report History & Detailed Breakdown */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 bg-[#121215] border border-[#26262C] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#26262C] flex items-center justify-between">
            <h2 className="text-sm font-semibold">Histórico de relatórios</h2>
            <span className="text-xs font-mono text-[#A1A1AA] tabular-nums">{reports.length}</span>
          </div>

          {reports.length === 0 ? (
            <div className="p-6 text-xs text-[#A1A1AA] leading-relaxed">
              Nenhum relatório gerado ainda. Informe a URL de um repositório do GitHub acima para iniciar sua primeira análise estática.
            </div>
          ) : (
            <div className="divide-y divide-[#26262C]">
              {reports.map((rep) => {
                const isCurrent = activeReport?.id === rep.id;
                const repStatus: AnalysisStatus = rep.analysisStatus || 'completed';
                return (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => setSelectedReportId(rep.id)}
                    className={`w-full text-left px-5 py-4 transition-colors ${
                      isCurrent ? 'bg-[#1A1A1F]' : 'hover:bg-[#16161B]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-sm font-medium text-white truncate">
                        {rep.projectTitle || rep.repositoryFullName}
                      </div>
                      <span className={`text-[11px] font-medium shrink-0 ${ANALYSIS_STATUS_STYLE[repStatus]}`}>
                        {ANALYSIS_STATUS_LABELS[repStatus]}
                      </span>
                    </div>
                    <div className="text-xs text-[#A1A1AA] font-mono truncate mt-0.5">
                      {rep.repositoryFullName}
                    </div>
                    <div className="text-xs text-[#71717A] font-mono tabular-nums mt-1">
                      {rep.detectedTechnologies.length} techs · {rep.demonstratedSkills.length} skills ·{' '}
                      {new Date(rep.createdAt).toLocaleDateString('pt-BR')}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-8">
          {!activeReport ? (
            <div className="bg-[#121215] border border-[#26262C] rounded-xl p-12 text-center">
              <FileCode2 className="w-8 h-8 text-[#52525B] mx-auto mb-3" />
              <p className="text-sm text-[#A1A1AA]">
                Selecione um relatório no histórico ou execute uma nova análise para visualizar os resultados detalhados.
              </p>
            </div>
          ) : (
            <div className="bg-[#121215] border border-[#26262C] rounded-xl p-6 space-y-6">
              {/* Report Header */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-[#26262C]">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                    <span className={ANALYSIS_STATUS_STYLE[activeStatus]}>
                      {ANALYSIS_STATUS_LABELS[activeStatus]}
                    </span>
                    <span className="text-[#52525B]">·</span>
                    <span className="text-[#FF5A1F]">{activeReport.analyzerVersion}</span>
                    <span className="text-[#52525B]">·</span>
                    <span className="text-[#A1A1AA]">Branch {activeReport.defaultBranch}</span>
                    {activeReport.isPrivateRepo && (
                      <>
                        <span className="text-[#52525B]">·</span>
                        <span className="text-[#D4D4D8]">Privado</span>
                      </>
                    )}
                  </div>
                  <h2 className="text-xl font-semibold text-white">
                    {activeReport.projectTitle || activeReport.repositoryFullName}
                  </h2>
                  <div className="text-xs font-mono text-[#A1A1AA]">
                    Repositório: {activeReport.repositoryFullName} · Execução de código: Desabilitada
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={running}
                    onClick={() => void handleReprocessActive()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1A1A1F] hover:bg-[#23232A] border border-[#26262C] text-xs font-medium text-white whitespace-nowrap disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-[#FF5A1F] ${running ? 'animate-spin' : ''}`} />
                    <span>Reprocessar</span>
                  </button>
                  {sanitizeGithubRepoUrl(activeReport.repositoryUrl) && (
                    <a
                      href={sanitizeGithubRepoUrl(activeReport.repositoryUrl)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1A1A1F] hover:bg-[#23232A] border border-[#26262C] text-xs font-medium text-white whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>GitHub</span>
                    </a>
                  )}
                </div>
              </div>

              {/* Failed Diagnostic Banner */}
              {activeStatus === 'failed' && activeReport.errorMessage && (
                <div className="p-4 rounded-lg bg-red-950/40 border border-red-800/60 text-xs text-red-200 space-y-1.5">
                  <div className="font-semibold text-red-300 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>Falha no processamento desta análise</span>
                  </div>
                  <p>{activeReport.errorMessage}</p>
                </div>
              )}

              {/* Secret Redaction Notice */}
              {(activeReport.secretsRedactedCount || 0) > 0 && (
                <div className="p-3.5 rounded-lg bg-amber-950/30 border border-amber-800/50 text-xs text-amber-200 flex items-start gap-2.5">
                  <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    Proteção ativa: {activeReport.secretsRedactedCount} padrão(ões) compatível(is) com segredo ou credencial foram detectados no repositório e omitidos do relatório.
                  </span>
                </div>
              )}

              {/* Quick Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-[#26262C]">
                <div>
                  <div className="text-xs text-[#A1A1AA]">Arquivos na árvore</div>
                  <div className="text-xl font-mono font-semibold tabular-nums mt-1">
                    {activeReport.filesScanned}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#A1A1AA]">Tecnologias detectadas</div>
                  <div className="text-xl font-mono font-semibold tabular-nums mt-1">
                    {activeReport.detectedTechnologies.length}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#A1A1AA]">Skills demonstradas</div>
                  <div className="text-xl font-mono font-semibold text-[#FF5A1F] tabular-nums mt-1">
                    {activeReport.demonstratedSkills.length}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#A1A1AA]">Documentação README</div>
                  <div className="text-sm font-medium mt-2">
                    {activeReport.readmePresent
                      ? `Presente (${activeReport.readmeLength} chars)`
                      : 'Ausente'}
                  </div>
                </div>
              </div>

              {/* Section: Technologies by Area */}
              <div className="space-y-3 pb-5 border-b border-[#26262C]">
                <h3 className="text-base font-semibold">Tecnologias por área técnica</h3>
                <div className="grid sm:grid-cols-2 gap-4 text-xs">
                  <div className="p-3.5 rounded-lg bg-[#09090B] border border-[#26262C] space-y-1">
                    <div className="text-[#71717A] font-medium">Front-end</div>
                    <div className="text-[#E4E4E7]">
                      {activeReport.frontendTechnologies && activeReport.frontendTechnologies.length > 0
                        ? activeReport.frontendTechnologies.join(' · ')
                        : 'Nenhuma evidência direta'}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-lg bg-[#09090B] border border-[#26262C] space-y-1">
                    <div className="text-[#71717A] font-medium">Back-end</div>
                    <div className="text-[#E4E4E7]">
                      {activeReport.backendTechnologies && activeReport.backendTechnologies.length > 0
                        ? activeReport.backendTechnologies.join(' · ')
                        : 'Nenhuma evidência direta'}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-lg bg-[#09090B] border border-[#26262C] space-y-1">
                    <div className="text-[#71717A] font-medium">Data & Analytics</div>
                    <div className="text-[#E4E4E7]">
                      {activeReport.dataAnalyticsTechnologies && activeReport.dataAnalyticsTechnologies.length > 0
                        ? activeReport.dataAnalyticsTechnologies.join(' · ')
                        : 'Nenhuma evidência direta'}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-lg bg-[#09090B] border border-[#26262C] space-y-1">
                    <div className="text-[#71717A] font-medium">Cybersecurity</div>
                    <div className="text-[#E4E4E7]">
                      {activeReport.cybersecurityTechnologies && activeReport.cybersecurityTechnologies.length > 0
                        ? activeReport.cybersecurityTechnologies.join(' · ')
                        : 'Nenhuma ferramenta com artefato comprovado'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Section: Demonstrated Skills, Evidences & Requirements */}
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#FF5A1F]" />
                  <h3 className="text-base font-semibold">
                    Competências demonstradas e evidências encontradas
                  </h3>
                </div>

                {activeReport.demonstratedSkills.length === 0 ? (
                  <p className="text-sm text-[#71717A]">
                    Nenhuma competência estrutural adicional comprovada ainda. Considere adicionar README completo, testes automatizados ou configuração de ambiente.
                  </p>
                ) : (
                  <ul className="grid sm:grid-cols-2 gap-2.5">
                    {activeReport.demonstratedSkills.map((skill) => (
                      <li
                        key={skill}
                        className="flex items-center gap-2 text-sm text-white py-1"
                      >
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span>{skill}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {activeReport.evidenceSummary.length > 0 && (
                  <div className="pt-3 border-t border-[#26262C]">
                    <div className="text-xs font-medium text-[#D4D4D8] mb-2">
                      Evidências estáticas registradas
                    </div>
                    <ul className="space-y-1.5 text-xs text-[#A1A1AA] list-disc pl-5">
                      {activeReport.evidenceSummary.map((ev, i) => (
                        <li key={i}>{ev}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {((activeReport.requirementsMet && activeReport.requirementsMet.length > 0) ||
                  (activeReport.requirementsMissing &&
                    activeReport.requirementsMissing.length > 0)) && (
                  <div className="pt-4 border-t border-[#26262C] grid sm:grid-cols-2 gap-4">
                    <div>
                      <div className="text-xs font-medium text-emerald-400 mb-2">
                        Requisitos atendidos ({activeReport.requirementsMet?.length || 0})
                      </div>
                      {activeReport.requirementsMet && activeReport.requirementsMet.length > 0 ? (
                        <ul className="space-y-1.5 text-xs text-[#D4D4D8] list-disc pl-4">
                          {activeReport.requirementsMet.map((req, i) => (
                            <li key={i}>{req}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-[#71717A]">Nenhum requisito confirmado ainda.</p>
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-medium text-amber-400 mb-2">
                        Requisitos não identificados ({activeReport.requirementsMissing?.length || 0})
                      </div>
                      {activeReport.requirementsMissing && activeReport.requirementsMissing.length > 0 ? (
                        <ul className="space-y-1.5 text-xs text-[#A1A1AA] list-disc pl-4">
                          {activeReport.requirementsMissing.map((req, i) => (
                            <li key={i}>{req}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-emerald-400">Todos os requisitos verificados!</p>
                      )}
                    </div>
                  </div>
                )}

                {/* Human Review Points */}
                {activeReport.humanReviewPoints && activeReport.humanReviewPoints.length > 0 && (
                  <div className="pt-4 border-t border-[#26262C]">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#FF5A1F] mb-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Pontos que precisam de avaliação humana ({activeReport.humanReviewPoints.length})</span>
                    </div>
                    <ul className="space-y-1.5 text-xs text-[#D4D4D8] list-disc pl-5">
                      {activeReport.humanReviewPoints.map((point, idx) => (
                        <li key={idx}>{point}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Section: Detected Stack Taxonomy & Inspected Files */}
              <div className="pt-5 border-t border-[#26262C] space-y-4">
                <h3 className="text-base font-semibold">Detalhamento técnico do repositório</h3>

                <div className="grid sm:grid-cols-2 gap-4 text-sm">
                  <div className="space-y-1">
                    <div className="text-xs text-[#71717A]">Linguagens detectadas</div>
                    <div className="text-[#D4D4D8]">
                      {activeReport.languages.length > 0
                        ? activeReport.languages.join(' · ')
                        : 'Nenhuma detectada'}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs text-[#71717A]">Frameworks identificados</div>
                    <div className="text-[#D4D4D8]">
                      {activeReport.frameworks.length > 0
                        ? activeReport.frameworks.join(' · ')
                        : 'Nenhum identificado'}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs text-[#71717A]">Bibliotecas encontradas</div>
                    <div className="text-[#D4D4D8]">
                      {activeReport.libraries.length > 0
                        ? activeReport.libraries.join(' · ')
                        : 'Nenhuma encontrada'}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs text-[#71717A]">Ferramentas identificadas</div>
                    <div className="text-[#D4D4D8]">
                      {activeReport.tools.length > 0
                        ? activeReport.tools.join(' · ')
                        : 'Nenhuma identificada'}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs text-[#71717A]">Tecnologias de infraestrutura</div>
                    <div className="text-[#D4D4D8]">
                      {activeReport.infrastructure.length > 0
                        ? activeReport.infrastructure.join(' · ')
                        : 'Nenhuma identificada'}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs text-[#71717A]">Arquivos de configuração</div>
                    <div className="text-[#D4D4D8] font-mono text-xs">
                      {activeReport.configFiles.length > 0
                        ? activeReport.configFiles.join(', ')
                        : 'Nenhum detectado'}
                    </div>
                  </div>
                </div>

                {activeReport.analyzedFiles && activeReport.analyzedFiles.length > 0 && (
                  <div className="pt-3 border-t border-[#26262C]">
                    <div className="text-xs text-[#71717A] mb-1.5">
                      Arquivos analisados estaticamente ({activeReport.analyzedFiles.length})
                    </div>
                    <p className="text-xs font-mono text-[#A1A1AA] leading-relaxed">
                      {activeReport.analyzedFiles.join(', ')}
                    </p>
                  </div>
                )}

                {activeReport.dependencies.length > 0 && (
                  <div className="pt-3 border-t border-[#26262C]">
                    <div className="text-xs text-[#71717A] mb-1.5">
                      Dependências mapeadas ({activeReport.dependencies.length})
                    </div>
                    <p className="text-xs font-mono text-[#A1A1AA] leading-relaxed">
                      {activeReport.dependencies.join(', ')}
                    </p>
                  </div>
                )}

                {activeReport.readmeSections.length > 0 && (
                  <div className="pt-3 border-t border-[#26262C]">
                    <div className="text-xs text-[#71717A] mb-1.5">Seções detectadas no README</div>
                    <p className="text-xs text-[#A1A1AA]">
                      {activeReport.readmeSections.join(' · ')}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
