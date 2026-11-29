import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Award,
  BarChart3,
  CheckCircle2,
  Cpu,
  Database,
  Edit3,
  FileSearch,
  FolderKanban,
  GitPullRequest,
  IdCard,
  Layers,
  Plus,
  RotateCcw,
  Save,
  Shield,
  Target,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { sanitizeGithubRepoUrl } from '../lib/security';
import {
  ANALYSIS_STATUS_LABELS,
  DIFFICULTY_LABELS,
  generateSafeId,
  PROJECT_STATUS_LABELS,
  sanitizeSlug,
  SUBMISSION_STATUS_LABELS,
  type AnalysisReport,
  type AuditLog,
  type Badge,
  type BadgeTier,
  type Category,
  type Mission,
  type Project,
  type ProjectDifficulty,
  type ProjectStatus,
  type PublicTechProfile,
  type Submission,
  type TechnologyItem,
  type TechnologyType,
  type UserAccount,
} from '../types/domain';
import { dataRepository } from '../repositories';
import {
  evaluateApprovalOnServer,
  fetchAdminSystemStatus,
  fetchServerProcessingLogs,
  runStaticTechAnalyzer,
  type AdminSystemStatus,
  type ServerLogEntry,
} from '../services/apiClient';
import { ConfirmDialog } from '../components/ConfirmDialog';

type AdminTab =
  | 'overview'
  | 'projects'
  | 'submissions'
  | 'categories'
  | 'technologies'
  | 'badges'
  | 'members';

interface AdminPanelPageProps {
  adminUid: string;
  isAdmin: boolean;
  onGlobalRefresh: () => Promise<void>;
  onViewMemberTechId: (member: PublicTechProfile) => void;
}

export function AdminPanelPage({
  adminUid,
  isAdmin,
  onGlobalRefresh,
  onViewMemberTechId,
}: AdminPanelPageProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<Category[]>([]);
  const [technologies, setTechnologies] = useState<TechnologyItem[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [reports, setReports] = useState<AnalysisReport[]>([]);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [missions, setMissions] = useState<Mission[]>([]);
  const [members, setMembers] = useState<PublicTechProfile[]>([]);
  const [accounts, setAccounts] = useState<UserAccount[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [serverLogs, setServerLogs] = useState<ServerLogEntry[]>([]);
  const [systemStatus, setSystemStatus] = useState<AdminSystemStatus | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    tone: 'primary' | 'danger';
    action: () => Promise<void>;
  } | null>(null);

  // Project form state
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [projectFormOpen, setProjectFormOpen] = useState(false);
  const [pTitle, setPTitle] = useState('');
  const [pDescription, setPDescription] = useState('');
  const [pCategoryId, setPCategoryId] = useState('');
  const [pDifficulty, setPDifficulty] = useState<ProjectDifficulty>('intermediario');
  const [pXp, setPXp] = useState(300);
  const [pTechs, setPTechs] = useState('');
  const [pObjectives, setPObjectives] = useState('');
  const [pRequirements, setPRequirements] = useState('');
  const [pSteps, setPSteps] = useState('');
  const [pCriteria, setPCriteria] = useState('');
  const [pDeadline, setPDeadline] = useState('');
  const [pStatus, setPStatus] = useState<ProjectStatus>('published');

  // Category form state
  const [cName, setCName] = useState('');
  const [cDescription, setCDescription] = useState('');
  const [cAreaCode, setCAreaCode] = useState('');

  // Technology form state
  const [tName, setTName] = useState('');
  const [tCategory, setTCategory] = useState('Back-end');
  const [tType, setTType] = useState<TechnologyType>('framework');

  // Badge form state
  const [bName, setBName] = useState('');
  const [bDescription, setBDescription] = useState('');
  const [bCriteria, setBCriteria] = useState('');
  const [bCategory, setBCategory] = useState('Geral');
  const [bXpBonus, setBXpBonus] = useState(100);
  const [bTier, setBTier] = useState<BadgeTier>('ouro');

  // Mission form state
  const [mTitle, setMTitle] = useState('');
  const [mDescription, setMDescription] = useState('');
  const [mArea, setMArea] = useState('Geral');
  const [mXpReward, setMXpReward] = useState(150);
  const [mTargetCount, setMTargetCount] = useState(1);
  const [mActionType, setMActionType] = useState<Mission['actionType']>('complete_projects');

  // Submission review state
  const [reviewingSub, setReviewingSub] = useState<Submission | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');

  const loadAdminData = async () => {
    setLoading(true);
    try {
      const [cats, techs, projs, subs, reps, bgs, miss, profs, accs, logs] = await Promise.all([
        dataRepository.listCategories(true),
        dataRepository.listTechnologies(true).catch(() => []),
        dataRepository.listProjects(true),
        dataRepository.listAllSubmissionsForAdmin(),
        dataRepository.listAllReportsForAdmin(),
        dataRepository.listBadges(true),
        dataRepository.listMissions(true),
        dataRepository.listPublicProfiles(true),
        dataRepository.listAllUserAccountsForAdmin(),
        dataRepository.listAuditLogsForAdmin(),
      ]);
      setCategories(cats);
      setTechnologies(techs);
      setProjects(projs);
      setSubmissions(subs);
      setReports(reps);
      setBadges(bgs);
      setMissions(miss);
      setMembers(profs);
      setAccounts(accs);
      setAuditLogs(logs);
      if (!pCategoryId && cats[0]) setPCategoryId(cats[0].id);

      fetchServerProcessingLogs()
        .then(setServerLogs)
        .catch(() => setServerLogs([]));
      fetchAdminSystemStatus()
        .then(setSystemStatus)
        .catch(() => setSystemStatus(null));
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao carregar dados administrativos.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      void loadAdminData();
    }
  }, [isAdmin]);

  if (!isAdmin) {
    return (
      <div className="bg-[#121215] border border-[#26262C] rounded-xl p-10 text-center max-w-xl mx-auto">
        <Shield className="w-8 h-8 text-[#FF5A1F] mx-auto mb-3" />
        <h1 className="text-xl font-semibold mb-2">Acesso restrito a administradores</h1>
        <p className="text-sm text-[#A1A1AA]">
          Esta área é protegida por controle de permissões (RBAC) no servidor e nas regras do Firestore.
        </p>
      </div>
    );
  }

  const openNewProjectForm = () => {
    setEditingProjectId(null);
    setPTitle('');
    setPDescription('');
    setPCategoryId(categories[0]?.id || '');
    setPDifficulty('intermediario');
    setPXp(300);
    setPTechs('TypeScript, Node.js, Docker');
    setPObjectives('Entregar solução funcional e documentada.');
    setPRequirements('Código modular\nREADME completo com instruções');
    setPSteps('Modelar domínio\nImplementar funcionalidades\nValidar testes');
    setPCriteria('Qualidade do código\nDocumentação técnica');
    setPDeadline('');
    setPStatus('published');
    setProjectFormOpen(true);
  };

  const openEditProjectForm = (proj: Project) => {
    setEditingProjectId(proj.id);
    setPTitle(proj.title);
    setPDescription(proj.description);
    setPCategoryId(proj.categoryId);
    setPDifficulty(proj.difficulty);
    setPXp(proj.xpReward);
    setPTechs(proj.suggestedTechnologies.join(', '));
    setPObjectives(proj.objectives.join('\n'));
    setPRequirements(proj.requirements.join('\n'));
    setPSteps(proj.executionSteps.join('\n'));
    setPCriteria(proj.evaluationCriteria.join('\n'));
    setPDeadline(proj.deadline || '');
    setPStatus(proj.status);
    setProjectFormOpen(true);
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    const cat = categories.find((c) => c.id === pCategoryId);
    if (!cat) {
      setBanner({ type: 'error', text: 'Selecione uma categoria válida.' });
      return;
    }

    const splitLines = (txt: string) =>
      txt
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);

    setBusyAction('save-project');
    try {
      const id = editingProjectId || generateSafeId('proj');
      await dataRepository.saveProject(
        {
          id,
          title: pTitle,
          description: pDescription,
          categoryId: cat.id,
          categoryName: cat.name,
          difficulty: pDifficulty,
          xpReward: Math.max(50, Math.min(5000, Number(pXp) || 200)),
          suggestedTechnologies: pTechs
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
          objectives: splitLines(pObjectives),
          requirements: splitLines(pRequirements),
          executionSteps: splitLines(pSteps),
          evaluationCriteria: splitLines(pCriteria),
          deadline: pDeadline,
          status: pStatus,
          createdBy: adminUid,
        },
        !editingProjectId
      );

      await dataRepository.recordAuditLog({
        id: generateSafeId('audit'),
        actorUid: adminUid,
        action: editingProjectId ? 'project_updated' : 'project_created',
        targetType: 'project',
        targetId: id,
        summary: `${editingProjectId ? 'Projeto atualizado' : 'Projeto criado'}: ${pTitle}`,
      });

      setProjectFormOpen(false);
      await Promise.all([loadAdminData(), onGlobalRefresh()]);
      setBanner({ type: 'success', text: 'Projeto salvo com sucesso no Project Hub.' });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao salvar projeto.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteProject = async (proj: Project) => {
    setBusyAction(`del-proj-${proj.id}`);
    setBanner(null);
    try {
      await dataRepository.deleteProject(proj.id);
      await dataRepository.recordAuditLog({
        id: generateSafeId('audit'),
        actorUid: adminUid,
        action: 'project_deleted',
        targetType: 'project',
        targetId: proj.id,
        summary: `Projeto removido: ${proj.title}`,
      });
      await Promise.all([loadAdminData(), onGlobalRefresh()]);
      setBanner({ type: 'success', text: `Projeto "${proj.title}" excluído.` });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao excluir projeto.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    setBusyAction('create-cat');
    try {
      const slug = sanitizeSlug(cName);
      const id = `cat-${slug || Date.now()}`;
      await dataRepository.saveCategory(
        {
          id,
          name: cName,
          slug: slug || 'nova-categoria',
          description: cDescription,
          areaCode: (cAreaCode || slug.slice(0, 5)).toUpperCase(),
          sortOrder: categories.length + 1,
          active: true,
        },
        true
      );
      setCName('');
      setCDescription('');
      setCAreaCode('');
      await Promise.all([loadAdminData(), onGlobalRefresh()]);
      setBanner({ type: 'success', text: 'Categoria criada com sucesso.' });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao criar categoria.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateTechnology = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    setBusyAction('create-tech');
    try {
      const slug = sanitizeSlug(tName);
      const id = `tech-${slug || Date.now()}`.slice(0, 64);
      await dataRepository.saveTechnology(
        {
          id,
          name: tName,
          category: tCategory,
          type: tType,
          active: true,
        },
        true
      );
      await dataRepository.recordAuditLog({
        id: generateSafeId('audit'),
        actorUid: adminUid,
        action: 'technology_created',
        targetType: 'technology',
        targetId: id,
        summary: `Tecnologia adicionada ao catálogo: ${tName} (${tType})`,
      });
      setTName('');
      await Promise.all([loadAdminData(), onGlobalRefresh()]);
      setBanner({ type: 'success', text: 'Tecnologia adicionada ao catálogo.' });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao cadastrar tecnologia.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateBadge = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    setBusyAction('create-badge');
    try {
      const id = generateSafeId('badge');
      await dataRepository.saveBadge(
        {
          id,
          name: bName,
          description: bDescription,
          criteria: bCriteria,
          category: bCategory,
          xpBonus: Math.max(0, Number(bXpBonus) || 50),
          tier: bTier,
          iconName: 'award',
          active: true,
        },
        true
      );
      setBName('');
      setBDescription('');
      setBCriteria('');
      await Promise.all([loadAdminData(), onGlobalRefresh()]);
      setBanner({ type: 'success', text: 'Badge cadastrada com sucesso.' });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao criar badge.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateMission = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    setBusyAction('create-mission');
    try {
      const id = generateSafeId('mission');
      await dataRepository.saveMission(
        {
          id,
          title: mTitle,
          description: mDescription,
          area: mArea,
          xpReward: Math.max(20, Math.min(2000, Number(mXpReward) || 100)),
          targetCount: Math.max(1, Math.min(50, Number(mTargetCount) || 1)),
          actionType: mActionType,
          active: true,
        },
        true
      );
      setMTitle('');
      setMDescription('');
      await Promise.all([loadAdminData(), onGlobalRefresh()]);
      setBanner({ type: 'success', text: 'Missão cadastrada com sucesso na aba Conquistas.' });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao criar missão.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleAdminRunAnalyzer = async (sub: Submission) => {
    if (!sub.githubUrl) {
      setBanner({ type: 'error', text: 'Esta submissão não possui link de repositório GitHub.' });
      return;
    }
    setBusyAction(`analyze-${sub.id}`);
    setBanner(null);
    const reportId = generateSafeId('rep');
    const linkedProj = projects.find((p) => p.id === sub.projectId);
    const projectTitle = linkedProj?.title || sub.projectTitle;
    try {
      await dataRepository.createProcessingAnalysisReport({
        id: reportId,
        submissionId: sub.id,
        projectId: sub.projectId,
        projectTitle,
        userId: sub.userId,
        githubUrl: sub.githubUrl,
      });
      const rawReport = await runStaticTechAnalyzer(sub.githubUrl, {
        projectTitle,
        projectRequirements: linkedProj?.requirements || [],
        declaredTechnologies: sub.technologiesUsed,
      });
      await dataRepository.finalizeAnalysisReportAtomic({
        reportId,
        submissionId: sub.id,
        userId: sub.userId,
        projectTitle,
        githubUrl: sub.githubUrl,
        reportData: {
          ...rawReport,
          projectTitle,
          codeExecuted: false,
        },
        syncInDevelopmentSkills: false,
      });
      await dataRepository.adminReviewSubmission({
        submission: sub,
        status: sub.status === 'pending_review' ? 'in_review' : sub.status,
        reviewerNotes: sub.reviewerNotes,
        reviewerUid: adminUid,
        latestReportId: reportId,
      });
      await loadAdminData();
      setBanner({
        type: 'success',
        text: `Análise estática concluída (${ANALYSIS_STATUS_LABELS[rawReport.analysisStatus || 'completed']}) para ${rawReport.repositoryFullName} e vinculada à submissão.`,
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Erro ao executar análise estática.';
      try {
        await dataRepository.finalizeAnalysisReportAtomic({
          reportId,
          submissionId: sub.id,
          userId: sub.userId,
          projectTitle,
          githubUrl: sub.githubUrl,
          failedErrorMessage: errMsg,
          syncInDevelopmentSkills: false,
        });
      } catch {
        // Ignore secondary cleanup error
      }
      setBanner({
        type: 'error',
        text: errMsg,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleReviewDecision = async (
    sub: Submission,
    decision: 'in_review' | 'needs_changes' | 'approved'
  ) => {
    setBusyAction(`review-${sub.id}`);
    setBanner(null);
    try {
      if (decision === 'approved') {
        const proj = projects.find((p) => p.id === sub.projectId);
        const cat = categories.find((c) => c.id === sub.categoryId);
        const memberProfile = members.find((m) => m.uid === sub.userId);
        const report = sub.latestReportId
          ? reports.find((r) => r.id === sub.latestReportId)
          : undefined;

        const evaluation = await evaluateApprovalOnServer({
          submissionId: sub.id,
          projectTitle: sub.projectTitle,
          difficulty: sub.difficulty,
          projectXpReward: proj?.xpReward || 250,
          currentXp: memberProfile?.xp || 0,
          completedProjectsCount: memberProfile?.completedProjectsCount || 0,
          existingBadges: memberProfile?.badges || [],
          existingTechnologies: memberProfile?.detectedTechnologies || [],
          existingSkills: memberProfile?.demonstratedSkills || [],
          reportDetectedTechnologies: report?.detectedTechnologies || sub.technologiesUsed,
          reportDemonstratedSkills: report?.demonstratedSkills || [],
          reportReadmePresent: Boolean(report?.readmePresent),
          reportHasTestsOrCi: Boolean(
            report?.demonstratedSkills.some(
              (s) => s.includes('Testes') || s.includes('CI/CD')
            )
          ),
          categorySlug: cat?.slug || 'geral',
        });

        await dataRepository.adminApproveSubmissionAtomic({
          submission: sub,
          reviewerUid: adminUid,
          reviewerNotes: reviewNotes || 'Submissão aprovada pela curadoria técnica Focus.',
          xpAwarded: evaluation.xpAwarded,
          xpReason: evaluation.xpLedgerReason,
          newTotalXp: evaluation.newTotalXp,
          newLevel: evaluation.newLevel,
          mergedTechnologies: evaluation.mergedTechnologies,
          mergedSkills: evaluation.mergedSkills,
          newlyUnlockedBadges: evaluation.newlyUnlockedBadges,
          allBadges: evaluation.allBadges,
          verifiedTechnologies: report?.detectedTechnologies || sub.technologiesUsed,
        });

        await dataRepository.createActivityEvent({
          id: generateSafeId('act'),
          userId: sub.userId,
          type: 'project_approved',
          title: `Projeto aprovado: ${sub.projectTitle}`,
          description:
            reviewNotes ||
            `Entrega validada com +${evaluation.xpAwarded} XP (incluindo +${evaluation.bonusXp} XP de bônus de qualidade).`,
          area: sub.categoryName,
          projectId: sub.projectId,
          submissionId: sub.id,
          xpDelta: evaluation.xpAwarded,
          technologies: (report?.detectedTechnologies || sub.technologiesUsed).slice(0, 15),
          skills: (report?.demonstratedSkills || []).slice(0, 15),
        });

        if (evaluation.leveledUp) {
          await dataRepository.createActivityEvent({
            id: generateSafeId('act'),
            userId: sub.userId,
            type: 'level_up',
            title: `Subiu para o Nível ${evaluation.newLevel}`,
            description: `Evolução verificada alcançando ${evaluation.newTotalXp} XP acumulados.`,
            area: 'Gamificação',
            projectId: sub.projectId,
            submissionId: sub.id,
            xpDelta: 0,
            technologies: [],
            skills: [],
          });
        }

        await dataRepository.recordAuditLog({
          id: generateSafeId('audit'),
          actorUid: adminUid,
          action: 'submission_approved',
          targetType: 'submission',
          targetId: sub.id,
          summary: `Submissão de ${sub.userDisplayName} aprovada atomicamente (+${evaluation.xpAwarded} XP).`,
        });

        setBanner({
          type: 'success',
          text: `Submissão aprovada atomicamente! +${evaluation.xpAwarded} XP, extrato de XP e competências aplicadas ao Tech ID de ${sub.userDisplayName}.`,
        });
      } else {
        await dataRepository.adminReviewSubmission({
          submission: sub,
          status: decision,
          reviewerNotes:
            reviewNotes ||
            (decision === 'needs_changes'
              ? 'Ajustes solicitados pela curadoria. Revise os requisitos e reenvie.'
              : 'Submissão em análise pela equipe técnica.'),
          reviewerUid: adminUid,
        });

        if (decision === 'needs_changes') {
          await dataRepository.createActivityEvent({
            id: generateSafeId('act'),
            userId: sub.userId,
            type: 'changes_requested',
            title: `Ajustes solicitados: ${sub.projectTitle}`,
            description:
              reviewNotes || 'Verifique o parecer da curadoria para ajustar sua submissão.',
            area: sub.categoryName,
            projectId: sub.projectId,
            submissionId: sub.id,
            xpDelta: 0,
            technologies: [],
            skills: [],
          });
        }

        setBanner({
          type: 'success',
          text:
            decision === 'needs_changes'
              ? 'Solicitação de ajustes enviada ao membro.'
              : 'Status atualizado para Em análise.',
        });
      }

      setReviewingSub(null);
      setReviewNotes('');
      await Promise.all([loadAdminData(), onGlobalRefresh()]);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao processar revisão.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSeedDemo = async () => {
    setBusyAction('seed');
    setBanner(null);
    try {
      const res = await dataRepository.seedDemoCatalogAndCommunity(adminUid);
      await Promise.all([loadAdminData(), onGlobalRefresh()]);
      setBanner({
        type: 'success',
        text: res.seeded
          ? 'Dados demonstrativos populados com sucesso no Cloud Firestore.'
          : 'O catálogo demonstrativo já está completamente populado.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao popular catálogo demonstrativo.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const approvedSubsCount = submissions.filter((s) => s.status === 'approved').length;
  const pendingSubsCount = submissions.filter(
    (s) => s.status === 'pending_review' || s.status === 'in_review'
  ).length;

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Indicadores', icon: BarChart3 },
    { id: 'projects', label: 'Projetos', icon: FolderKanban },
    { id: 'submissions', label: `Submissões (${pendingSubsCount})`, icon: GitPullRequest },
    { id: 'categories', label: 'Categorias', icon: Layers },
    { id: 'technologies', label: 'Tecnologias', icon: Cpu },
    { id: 'badges', label: 'Conquistas', icon: Award },
    { id: 'members', label: 'Membros', icon: Users },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Painel Administrativo</h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Gestão do Project Hub, revisão de submissões, relatórios do Tech Analyzer, gamificação e estatísticas da comunidade.
          </p>
        </div>

        <button
          type="button"
          disabled={busyAction === 'seed'}
          onClick={() => void handleSeedDemo()}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#1A1A1F] hover:bg-[#23232A] border border-[#26262C] text-xs font-medium text-white transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Database className="w-4 h-4 text-[#FF5A1F]" />
          <span>{busyAction === 'seed' ? 'Sincronizando...' : 'Popular dados demonstrativos'}</span>
        </button>
      </div>

      {/* Admin Sub-Navigation */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#121215] border border-[#26262C] rounded-xl">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                active ? 'bg-[#FF5A1F] text-black font-semibold' : 'text-[#A1A1AA] hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {banner && (
        <div
          className={`p-3.5 rounded-lg text-xs flex items-start gap-2.5 border ${
            banner.type === 'error'
              ? 'bg-red-950/40 border-red-800/60 text-red-200'
              : 'bg-emerald-950/40 border-emerald-800/60 text-emerald-200'
          }`}
        >
          {banner.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-[#121215] border border-[#26262C] rounded-xl p-10 text-center text-sm text-[#A1A1AA]">
          Carregando painel administrativo...
        </div>
      ) : (
        <>
          {/* TAB: OVERVIEW */}
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-[#121215] border border-[#26262C] rounded-xl p-5">
                  <div className="text-xs text-[#A1A1AA]">Membros na comunidade</div>
                  <div className="text-2xl font-mono font-semibold tabular-nums mt-2">
                    {members.length}
                  </div>
                </div>
                <div className="bg-[#121215] border border-[#26262C] rounded-xl p-5">
                  <div className="text-xs text-[#A1A1AA]">Projetos no catálogo</div>
                  <div className="text-2xl font-mono font-semibold tabular-nums mt-2">
                    {projects.length}
                  </div>
                </div>
                <div className="bg-[#121215] border border-[#26262C] rounded-xl p-5">
                  <div className="text-xs text-[#A1A1AA]">Aguardando revisão</div>
                  <div className="text-2xl font-mono font-semibold text-[#FF5A1F] tabular-nums mt-2">
                    {pendingSubsCount}
                  </div>
                </div>
                <div className="bg-[#121215] border border-[#26262C] rounded-xl p-5">
                  <div className="text-xs text-[#A1A1AA]">Submissões aprovadas</div>
                  <div className="text-2xl font-mono font-semibold text-emerald-400 tabular-nums mt-2">
                    {approvedSubsCount}
                  </div>
                </div>
              </div>

              {systemStatus && (
                <div className="bg-[#121215] border border-[#26262C] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4 text-xs">
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[#D4D4D8]">
                    <span>
                      GitHub API:{' '}
                      <strong className={systemStatus.githubTokenConfigured ? 'text-emerald-400' : 'text-amber-400'}>
                        {systemStatus.githubTokenConfigured ? 'Autenticada (GITHUB_TOKEN)' : 'Modo público (60 req/h)'}
                      </strong>
                    </span>
                    <span>
                      Transações atômicas:{' '}
                      <strong className="text-emerald-400">Ativas</strong>
                    </span>
                    <span>
                      Rate limiting:{' '}
                      <strong className="text-emerald-400">Ativo</strong>
                    </span>
                  </div>
                  <span className="font-mono text-[#71717A] tabular-nums">
                    {technologies.length} tecnologias no catálogo · {reports.length} relatórios
                  </span>
                </div>
              )}

              <div className="grid lg:grid-cols-2 gap-6">
                <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6">
                  <h2 className="text-base font-semibold mb-4">Trilha de auditoria (Firestore)</h2>
                  {auditLogs.length === 0 ? (
                    <p className="text-xs text-[#A1A1AA]">Nenhum registro de auditoria ainda.</p>
                  ) : (
                    <div className="divide-y divide-[#26262C]">
                      {auditLogs.slice(0, 8).map((log) => (
                        <div key={log.id} className="py-3 first:pt-0 last:pb-0">
                          <div className="text-xs font-medium text-white">{log.summary}</div>
                          <div className="text-xs font-mono text-[#71717A] mt-0.5">
                            {log.action} · {new Date(log.createdAt).toLocaleString('pt-BR')}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6">
                  <h2 className="text-base font-semibold mb-4">Logs de processamento (API &amp; Python)</h2>
                  {serverLogs.length === 0 ? (
                    <p className="text-xs text-[#A1A1AA]">
                      Eventos do Tech Analyzer e do motor de gamificação aparecem aqui durante a execução.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#26262C]">
                      {serverLogs.slice(0, 8).map((log) => (
                        <div key={log.id} className="py-2.5 first:pt-0 last:pb-0">
                          <div className="text-xs text-[#D4D4D8]">{log.message}</div>
                          <div className="text-xs font-mono text-[#71717A] mt-0.5">
                            {log.module} · {new Date(log.timestamp).toLocaleTimeString('pt-BR')}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {/* TAB: PROJECTS */}
          {tab === 'projects' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">Catálogo de projetos ({projects.length})</h2>
                <button
                  type="button"
                  onClick={openNewProjectForm}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FF5A1F] hover:bg-[#FF7340] text-black font-semibold text-xs whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Novo projeto</span>
                </button>
              </div>

              {projectFormOpen && (
                <form
                  onSubmit={handleSaveProject}
                  className="bg-[#121215] border border-[#26262C] rounded-xl p-6 space-y-4"
                >
                  <div className="flex items-center justify-between pb-3 border-b border-[#26262C]">
                    <h3 className="text-sm font-semibold">
                      {editingProjectId ? 'Editar projeto' : 'Cadastrar novo projeto'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setProjectFormOpen(false)}
                      className="inline-flex items-center gap-1 text-xs text-[#A1A1AA] hover:text-white"
                    >
                      <X className="w-4 h-4" />
                      <span>Cancelar</span>
                    </button>
                  </div>

                  <div className="grid md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-[#D4D4D8] mb-1">Nome do projeto</label>
                      <input
                        type="text"
                        required
                        value={pTitle}
                        onChange={(e) => setPTitle(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#D4D4D8] mb-1">Categoria</label>
                      <select
                        value={pCategoryId}
                        onChange={(e) => setPCategoryId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white"
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-[#D4D4D8] mb-1">Dificuldade</label>
                      <select
                        value={pDifficulty}
                        onChange={(e) => setPDifficulty(e.target.value as ProjectDifficulty)}
                        className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white"
                      >
                        {(['iniciante', 'intermediario', 'avancado', 'especialista'] as ProjectDifficulty[]).map(
                          (d) => (
                            <option key={d} value={d}>
                              {DIFFICULTY_LABELS[d]}
                            </option>
                          )
                        )}
                      </select>
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs text-[#D4D4D8] mb-1">XP Base</label>
                        <input
                          type="number"
                          min={50}
                          max={5000}
                          value={pXp}
                          onChange={(e) => setPXp(Number(e.target.value))}
                          className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm font-mono text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#D4D4D8] mb-1">Status</label>
                        <select
                          value={pStatus}
                          onChange={(e) => setPStatus(e.target.value as ProjectStatus)}
                          className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white"
                        >
                          <option value="published">Publicado</option>
                          <option value="draft">Rascunho</option>
                          <option value="archived">Arquivado</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs text-[#D4D4D8] mb-1">Prazo</label>
                        <input
                          type="date"
                          value={pDeadline}
                          onChange={(e) => setPDeadline(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-[#D4D4D8] mb-1">Descrição</label>
                    <textarea
                      rows={3}
                      required
                      value={pDescription}
                      onChange={(e) => setPDescription(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-[#D4D4D8] mb-1">
                      Tecnologias sugeridas (separadas por vírgula)
                    </label>
                    <input
                      type="text"
                      value={pTechs}
                      onChange={(e) => setPTechs(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white"
                    />
                  </div>

                  <div className="grid md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-[#D4D4D8] mb-1">
                        Objetivos (um por linha)
                      </label>
                      <textarea
                        rows={3}
                        value={pObjectives}
                        onChange={(e) => setPObjectives(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#D4D4D8] mb-1">
                        Requisitos (um por linha)
                      </label>
                      <textarea
                        rows={3}
                        value={pRequirements}
                        onChange={(e) => setPRequirements(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#D4D4D8] mb-1">
                        Etapas de execução (uma por linha)
                      </label>
                      <textarea
                        rows={3}
                        value={pSteps}
                        onChange={(e) => setPSteps(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#D4D4D8] mb-1">
                        Critérios de avaliação (um por linha)
                      </label>
                      <textarea
                        rows={3}
                        value={pCriteria}
                        onChange={(e) => setPCriteria(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-xs text-white"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="submit"
                      disabled={busyAction === 'save-project'}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FF5A1F] hover:bg-[#FF7340] text-black font-semibold text-xs"
                    >
                      <Save className="w-4 h-4" />
                      <span>Salvar projeto</span>
                    </button>
                  </div>
                </form>
              )}

              <div className="bg-[#121215] border border-[#26262C] rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#26262C] text-xs text-[#71717A]">
                      <th className="py-3 px-4 font-medium">Projeto</th>
                      <th className="py-3 px-4 font-medium">Categoria</th>
                      <th className="py-3 px-4 font-medium">Dificuldade</th>
                      <th className="py-3 px-4 font-medium text-right">XP</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-4 font-medium text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#26262C] text-sm">
                    {projects.map((proj) => (
                      <tr key={proj.id} className="hover:bg-[#16161B]">
                        <td className="py-3.5 px-4 font-medium text-white">{proj.title}</td>
                        <td className="py-3.5 px-4 text-xs text-[#A1A1AA]">{proj.categoryName}</td>
                        <td className="py-3.5 px-4 text-xs text-[#D4D4D8]">
                          {DIFFICULTY_LABELS[proj.difficulty]}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-[#FF5A1F]">
                          {proj.xpReward}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#D4D4D8]">
                          {PROJECT_STATUS_LABELS[proj.status]}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => openEditProjectForm(proj)}
                              className="inline-flex items-center gap-1 text-xs text-[#D4D4D8] hover:text-white"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Editar</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyAction === `del-proj-${proj.id}`}
                              onClick={() =>
                                setConfirmDialog({
                                  title: 'Excluir projeto do catálogo?',
                                  description: `O projeto "${proj.title}" será removido permanentemente do Hub. Esta ação será registrada na trilha de auditoria.`,
                                  confirmLabel: 'Excluir projeto',
                                  tone: 'danger',
                                  action: () => handleDeleteProject(proj),
                                })
                              }
                              className="inline-flex items-center gap-1 text-xs text-red-400 hover:text-red-300"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Excluir</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB: SUBMISSIONS & REVIEW */}
          {tab === 'submissions' && (
            <div className="space-y-5">
              <h2 className="text-base font-semibold">
                Fila de submissões e revisões ({submissions.length})
              </h2>

              {submissions.length === 0 ? (
                <div className="bg-[#121215] border border-[#26262C] rounded-xl p-10 text-center text-sm text-[#A1A1AA]">
                  Nenhuma submissão registrada pelos membros até o momento.
                </div>
              ) : (
                <div className="space-y-4">
                  {submissions.map((sub) => {
                    const rep = sub.latestReportId
                      ? reports.find((r) => r.id === sub.latestReportId)
                      : undefined;
                    const isOpen = reviewingSub?.id === sub.id;
                    return (
                      <div
                        key={sub.id}
                        className="bg-[#121215] border border-[#26262C] rounded-xl p-5 space-y-4"
                      >
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                          <div>
                            <div className="text-xs text-[#A1A1AA]">
                              {sub.userDisplayName} (@{sub.username}) · {sub.categoryName} ·{' '}
                              <span className="text-[#FF5A1F] font-medium">
                                {SUBMISSION_STATUS_LABELS[sub.status]}
                              </span>
                            </div>
                            <h3 className="text-base font-semibold text-white mt-0.5">
                              {sub.projectTitle}
                            </h3>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {sub.githubUrl && (
                              <button
                                type="button"
                                disabled={busyAction === `analyze-${sub.id}`}
                                onClick={() => void handleAdminRunAnalyzer(sub)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1A1A1F] hover:bg-[#23232A] border border-[#26262C] text-xs font-medium text-white whitespace-nowrap"
                              >
                                <FileSearch className="w-3.5 h-3.5 text-[#FF5A1F]" />
                                <span>
                                  {busyAction === `analyze-${sub.id}`
                                    ? 'Analisando...'
                                    : 'Executar Tech Analyzer'}
                                </span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setReviewingSub(isOpen ? null : sub);
                                setReviewNotes(sub.reviewerNotes || '');
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF5A1F] hover:bg-[#FF7340] text-black font-semibold text-xs whitespace-nowrap"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{isOpen ? 'Ocultar revisão' : 'Revisar entrega'}</span>
                            </button>
                          </div>
                        </div>

                        {sanitizeGithubRepoUrl(sub.githubUrl) && (
                          <div className="text-xs font-mono text-[#D4D4D8]">
                            Repositório:{' '}
                            <a
                              href={sanitizeGithubRepoUrl(sub.githubUrl)!}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#FF5A1F] hover:underline"
                            >
                              {sanitizeGithubRepoUrl(sub.githubUrl)}
                            </a>
                          </div>
                        )}

                        {rep && (
                          <div className="p-3.5 rounded-lg bg-[#09090B] border border-[#26262C] text-xs space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="font-medium text-white">
                                Relatório Tech Analyzer ({rep.repositoryFullName}) — {rep.filesScanned} arquivos
                              </div>
                              <span className="font-mono text-[#FF5A1F]">
                                {ANALYSIS_STATUS_LABELS[rep.analysisStatus || 'completed']}
                              </span>
                            </div>
                            <div className="text-[#A1A1AA]">
                              Detectadas: {rep.detectedTechnologies.join(' · ') || 'Nenhuma'}
                            </div>
                            <div className="text-emerald-400">
                              Skills demonstradas: {rep.demonstratedSkills.join(' · ') || 'Nenhuma'}
                            </div>
                            {rep.humanReviewPoints && rep.humanReviewPoints.length > 0 && (
                              <div className="text-amber-300 pt-1">
                                Pontos de revisão humana: {rep.humanReviewPoints.slice(0, 2).join(' | ')}
                              </div>
                            )}
                          </div>
                        )}

                        {isOpen && (
                          <div className="pt-4 border-t border-[#26262C] space-y-3">
                            {sub.solutionDescription && (
                              <p className="text-xs text-[#D4D4D8] leading-relaxed">
                                <strong className="text-white">Descrição do membro:</strong>{' '}
                                {sub.solutionDescription}
                              </p>
                            )}

                            <div>
                              <label className="block text-xs text-[#D4D4D8] mb-1">
                                Parecer da curadoria técnica
                              </label>
                              <textarea
                                rows={3}
                                value={reviewNotes}
                                onChange={(e) => setReviewNotes(e.target.value)}
                                placeholder="Informe feedback técnico objetivo para aprovação ou ajustes..."
                                className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white"
                              />
                            </div>

                            <div className="flex flex-wrap justify-end gap-2.5">
                              <button
                                type="button"
                                disabled={busyAction === `review-${sub.id}`}
                                onClick={() => void handleReviewDecision(sub, 'in_review')}
                                className="px-3.5 py-2 rounded-lg bg-[#1A1A1F] border border-[#26262C] text-xs font-medium text-white"
                              >
                                Marcar Em análise
                              </button>
                              <button
                                type="button"
                                disabled={busyAction === `review-${sub.id}`}
                                onClick={() => void handleReviewDecision(sub, 'needs_changes')}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-medium"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Solicitar ajustes</span>
                              </button>
                              <button
                                type="button"
                                disabled={busyAction === `review-${sub.id}`}
                                onClick={() =>
                                  setConfirmDialog({
                                    title: 'Aprovar entrega e conceder XP?',
                                    description: `A submissão de ${sub.userDisplayName} para "${sub.projectTitle}" será aprovada, concedendo XP, atualizando competências e badges no Tech ID.`,
                                    confirmLabel: 'Confirmar aprovação',
                                    tone: 'primary',
                                    action: () => handleReviewDecision(sub, 'approved'),
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-xs"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Aprovar e conceder XP</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB: CATEGORIES */}
          {tab === 'categories' && (
            <div className="grid lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleCreateCategory}
                className="lg:col-span-4 bg-[#121215] border border-[#26262C] rounded-xl p-5 space-y-4"
              >
                <h2 className="text-sm font-semibold">Nova categoria</h2>
                <div>
                  <label className="block text-xs text-[#D4D4D8] mb-1">Nome</label>
                  <input
                    type="text"
                    required
                    value={cName}
                    onChange={(e) => setCName(e.target.value)}
                    placeholder="Ex.: Mobile & Cross-Platform"
                    className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#D4D4D8] mb-1">Código da área</label>
                  <input
                    type="text"
                    required
                    value={cAreaCode}
                    onChange={(e) => setCAreaCode(e.target.value)}
                    placeholder="Ex.: MOB"
                    className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#D4D4D8] mb-1">Descrição</label>
                  <textarea
                    rows={3}
                    required
                    value={cDescription}
                    onChange={(e) => setCDescription(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyAction === 'create-cat'}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#FF5A1F] hover:bg-[#FF7340] text-black font-semibold text-xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>Adicionar categoria</span>
                </button>
              </form>

              <div className="lg:col-span-8 bg-[#121215] border border-[#26262C] rounded-xl divide-y divide-[#26262C]">
                {categories.map((cat) => (
                  <div key={cat.id} className="p-4 flex items-start justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {cat.name}{' '}
                        <span className="text-xs font-mono text-[#71717A]">({cat.areaCode})</span>
                      </div>
                      <p className="text-xs text-[#A1A1AA] mt-1">{cat.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDialog({
                          title: 'Excluir categoria?',
                          description: `A categoria "${cat.name}" será removida do catálogo. Verifique se nenhum projeto publicado depende dela.`,
                          confirmLabel: 'Excluir categoria',
                          tone: 'danger',
                          action: async () => {
                            await dataRepository.deleteCategory(cat.id);
                            await Promise.all([loadAdminData(), onGlobalRefresh()]);
                            setBanner({ type: 'success', text: `Categoria "${cat.name}" excluída.` });
                          },
                        })
                      }
                      className="inline-flex items-center gap-1 text-xs text-red-400 hover:text-red-300 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Excluir</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB: TECHNOLOGIES */}
          {tab === 'technologies' && (
            <div className="grid lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleCreateTechnology}
                className="lg:col-span-4 bg-[#121215] border border-[#26262C] rounded-xl p-5 space-y-4"
              >
                <h2 className="text-sm font-semibold">Nova tecnologia</h2>
                <div>
                  <label className="block text-xs text-[#D4D4D8] mb-1">Nome</label>
                  <input
                    type="text"
                    required
                    value={tName}
                    onChange={(e) => setTName(e.target.value)}
                    placeholder="Ex.: FastAPI, Go, GraphQL"
                    className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#D4D4D8] mb-1">Categoria</label>
                  <input
                    type="text"
                    required
                    value={tCategory}
                    onChange={(e) => setTCategory(e.target.value)}
                    placeholder="Ex.: Back-end, Cloud & DevOps"
                    className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#D4D4D8] mb-1">Tipo</label>
                  <select
                    value={tType}
                    onChange={(e) => setTType(e.target.value as TechnologyType)}
                    className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white"
                  >
                    <option value="language">Linguagem</option>
                    <option value="framework">Framework</option>
                    <option value="library">Biblioteca</option>
                    <option value="tool">Ferramenta</option>
                    <option value="infrastructure">Infraestrutura</option>
                    <option value="database">Banco de Dados</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={busyAction === 'create-tech'}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#FF5A1F] hover:bg-[#FF7340] text-black font-semibold text-xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>Adicionar tecnologia</span>
                </button>
              </form>

              <div className="lg:col-span-8 bg-[#121215] border border-[#26262C] rounded-xl divide-y divide-[#26262C]">
                {technologies.length === 0 ? (
                  <div className="p-6 text-xs text-[#A1A1AA]">
                    Nenhuma tecnologia cadastrada ainda. Clique em &ldquo;Popular dados demonstrativos&rdquo; ou cadastre manualmente.
                  </div>
                ) : (
                  technologies.map((tech) => (
                    <div key={tech.id} className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <div className="text-sm font-semibold text-white">
                          {tech.name}{' '}
                          <span className="text-xs font-mono text-[#FF5A1F]">({tech.type})</span>
                        </div>
                        <div className="text-xs text-[#A1A1AA] mt-0.5">{tech.category}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDialog({
                            title: 'Excluir tecnologia?',
                            description: `A tecnologia "${tech.name}" será removida do catálogo administrativo.`,
                            confirmLabel: 'Excluir tecnologia',
                            tone: 'danger',
                            action: async () => {
                              await dataRepository.deleteTechnology(tech.id);
                              await Promise.all([loadAdminData(), onGlobalRefresh()]);
                              setBanner({ type: 'success', text: `Tecnologia "${tech.name}" excluída.` });
                            },
                          })
                        }
                        className="inline-flex items-center gap-1 text-xs text-red-400 hover:text-red-300 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Excluir</span>
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB: BADGES */}
          {tab === 'badges' && (
            <div className="grid lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleCreateBadge}
                className="lg:col-span-4 bg-[#121215] border border-[#26262C] rounded-xl p-5 space-y-4"
              >
                <h2 className="text-sm font-semibold">Nova badge</h2>
                <div>
                  <label className="block text-xs text-[#D4D4D8] mb-1">Nome</label>
                  <input
                    type="text"
                    required
                    value={bName}
                    onChange={(e) => setBName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#D4D4D8] mb-1">Descrição</label>
                  <textarea
                    rows={2}
                    required
                    value={bDescription}
                    onChange={(e) => setBDescription(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#D4D4D8] mb-1">Critério verificável</label>
                  <input
                    type="text"
                    required
                    value={bCriteria}
                    onChange={(e) => setBCriteria(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#D4D4D8] mb-1">Nível</label>
                    <select
                      value={bTier}
                      onChange={(e) => setBTier(e.target.value as BadgeTier)}
                      className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white"
                    >
                      <option value="bronze">Bronze</option>
                      <option value="prata">Prata</option>
                      <option value="ouro">Ouro</option>
                      <option value="platina">Platina</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-[#D4D4D8] mb-1">Bônus XP</label>
                    <input
                      type="number"
                      min={0}
                      max={2000}
                      value={bXpBonus}
                      onChange={(e) => setBXpBonus(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm font-mono text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-[#D4D4D8] mb-1">Categoria</label>
                  <input
                    type="text"
                    required
                    value={bCategory}
                    onChange={(e) => setBCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyAction === 'create-badge'}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#FF5A1F] hover:bg-[#FF7340] text-black font-semibold text-xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>Cadastrar badge</span>
                </button>
              </form>

              <div className="lg:col-span-8 bg-[#121215] border border-[#26262C] rounded-xl divide-y divide-[#26262C]">
                {badges.map((badge) => (
                  <div key={badge.id} className="p-4 flex items-start justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {badge.name} ·{' '}
                        <span className="text-xs font-mono text-[#FF5A1F] capitalize">
                          {badge.tier} (+{badge.xpBonus} XP)
                        </span>
                      </div>
                      <p className="text-xs text-[#A1A1AA] mt-0.5">{badge.criteria}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDialog({
                          title: 'Excluir badge?',
                          description: `A badge "${badge.name}" será removida do catálogo de conquistas.`,
                          confirmLabel: 'Excluir badge',
                          tone: 'danger',
                          action: async () => {
                            await dataRepository.deleteBadge(badge.id);
                            await Promise.all([loadAdminData(), onGlobalRefresh()]);
                            setBanner({ type: 'success', text: `Badge "${badge.name}" excluída.` });
                          },
                        })
                      }
                      className="inline-flex items-center gap-1 text-xs text-red-400 hover:text-red-300 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Excluir</span>
                    </button>
                  </div>
                ))}
              </div>

              {/* Missions Management Row */}
              <form
                onSubmit={handleCreateMission}
                className="lg:col-span-4 bg-[#121215] border border-[#26262C] rounded-xl p-5 space-y-4"
              >
                <div className="flex items-center gap-2">
                  <Target className="w-4 h-4 text-[#FF5A1F]" />
                  <h2 className="text-sm font-semibold">Nova missão</h2>
                </div>
                <div>
                  <label className="block text-xs text-[#D4D4D8] mb-1">Título</label>
                  <input
                    type="text"
                    required
                    value={mTitle}
                    onChange={(e) => setMTitle(e.target.value)}
                    placeholder="Ex.: Especialista em Back-end"
                    className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#D4D4D8] mb-1">Descrição</label>
                  <textarea
                    rows={2}
                    required
                    value={mDescription}
                    onChange={(e) => setMDescription(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#D4D4D8] mb-1">Meta (qtd)</label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={mTargetCount}
                      onChange={(e) => setMTargetCount(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#D4D4D8] mb-1">XP recompensa</label>
                    <input
                      type="number"
                      min={20}
                      max={2000}
                      value={mXpReward}
                      onChange={(e) => setMXpReward(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm font-mono text-white"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#D4D4D8] mb-1">Área</label>
                    <input
                      type="text"
                      required
                      value={mArea}
                      onChange={(e) => setMArea(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#D4D4D8] mb-1">Critério</label>
                    <select
                      value={mActionType}
                      onChange={(e) => setMActionType(e.target.value as Mission['actionType'])}
                      className="w-full px-3 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-xs text-white"
                    >
                      <option value="complete_projects">Projetos aprovados</option>
                      <option value="run_analyzer">Execuções Analyzer</option>
                      <option value="earn_badges">Badges conquistadas</option>
                    </select>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busyAction === 'create-mission'}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#FF5A1F] hover:bg-[#FF7340] text-black font-semibold text-xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>Cadastrar missão</span>
                </button>
              </form>

              <div className="lg:col-span-8 bg-[#121215] border border-[#26262C] rounded-xl divide-y divide-[#26262C]">
                {missions.map((mission) => (
                  <div key={mission.id} className="p-4 flex items-start justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {mission.title} ·{' '}
                        <span className="text-xs font-mono text-[#FF5A1F] tabular-nums">
                          +{mission.xpReward} XP (Meta: {mission.targetCount})
                        </span>
                      </div>
                      <p className="text-xs text-[#A1A1AA] mt-0.5">{mission.description}</p>
                    </div>
                    <span className="text-xs font-mono text-[#71717A] shrink-0">{mission.area}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB: MEMBERS */}
          {tab === 'members' && (
            <div className="bg-[#121215] border border-[#26262C] rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#26262C] text-xs text-[#71717A]">
                    <th className="py-3 px-4 font-medium">Membro</th>
                    <th className="py-3 px-4 font-medium">E-mail (Privado)</th>
                    <th className="py-3 px-4 font-medium">Perfil</th>
                    <th className="py-3 px-4 font-medium text-right">Concluídos</th>
                    <th className="py-3 px-4 font-medium text-right">XP</th>
                    <th className="py-3 px-4 font-medium text-right">Tech ID</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#26262C] text-sm">
                  {members.map((m) => {
                    const acc = accounts.find((a) => a.uid === m.uid);
                    return (
                      <tr key={m.uid} className="hover:bg-[#16161B]">
                        <td className="py-3 px-4">
                          <div className="font-medium text-white">{m.displayName}</div>
                          <div className="text-xs font-mono text-[#71717A]">@{m.username}</div>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#A1A1AA]">
                          {acc?.email || 'Perfil demonstrativo'}
                        </td>
                        <td className="py-3 px-4 text-xs capitalize text-[#D4D4D8]">{m.role}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                          {m.completedProjectsCount}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-[#FF5A1F]">
                          {m.xp} XP
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => onViewMemberTechId(m)}
                            className="inline-flex items-center gap-1.5 text-xs text-[#D4D4D8] hover:text-[#FF5A1F]"
                          >
                            <IdCard className="w-3.5 h-3.5" />
                            <span>Abrir</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={Boolean(confirmDialog)}
        title={confirmDialog?.title || ''}
        description={confirmDialog?.description || ''}
        confirmLabel={confirmDialog?.confirmLabel || 'Confirmar'}
        tone={confirmDialog?.tone || 'primary'}
        busy={Boolean(busyAction)}
        onCancel={() => setConfirmDialog(null)}
        onConfirm={async () => {
          if (!confirmDialog) return;
          const fn = confirmDialog.action;
          setConfirmDialog(null);
          await fn();
        }}
      />
    </div>
  );
}
