import React from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  FolderKanban,
  IdCard,
  Layers,
  Play,
  Trophy,
} from 'lucide-react';
import {
  DIFFICULTY_LABELS,
  getLevelProgress,
  SUBMISSION_STATUS_LABELS,
  type ActivityEvent,
  type Badge,
  type Project,
  type PublicTechProfile,
  type Submission,
} from '../types/domain';
import type { AppRoute } from '../components/AppShell';

interface DashboardPageProps {
  profile: PublicTechProfile;
  projects: Project[];
  submissions: Submission[];
  activities: ActivityEvent[];
  badges: Badge[];
  onNavigate: (route: AppRoute) => void;
  onSelectProject: (project: Project) => void;
  onOpenSubmission: (submissionId: string) => void;
  onStartProject: (project: Project) => Promise<void>;
  startingProjectId: string | null;
}

export function DashboardPage({
  profile,
  projects,
  submissions,
  activities,
  badges,
  onNavigate,
  onSelectProject,
  onOpenSubmission,
  onStartProject,
  startingProjectId,
}: DashboardPageProps) {
  const levelInfo = getLevelProgress(profile.xp);
  const inProgress = submissions.filter((s) => s.status !== 'approved');
  const completed = submissions.filter((s) => s.status === 'approved');
  const startedProjectIds = new Set(submissions.map((s) => s.projectId));

  const suggestedProjects = projects
    .filter((p) => p.status === 'published' && !startedProjectIds.has(p.id))
    .slice(0, 3);

  const unlockedBadges = badges.filter((b) => profile.badges.includes(b.id));
  const firstName = profile.displayName.split(' ')[0] || profile.displayName;

  return (
    <div className="space-y-8">
      {/* Greeting & Tech ID Summary Banner */}
      <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="text-xs font-mono text-[#FF5A1F]">
            @{profile.username} · {profile.role === 'admin' ? 'Administrador' : 'Membro'}
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
            Olá, {firstName}. Pronto para sua próxima entrega?
          </h1>
          <p className="text-sm text-[#A1A1AA] leading-relaxed">
            {profile.bio || 'Escolha um projeto prático no Hub, submeta seu repositório GitHub e construa seu histórico técnico verificado.'}
          </p>
        </div>

        <div className="lg:w-80 shrink-0 space-y-3 pt-4 lg:pt-0 lg:pl-6 border-t lg:border-t-0 lg:border-l border-[#26262C]">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-medium text-white">
              Nível {levelInfo.level} · {levelInfo.title}
            </span>
            <span className="text-xs font-mono text-[#FF5A1F] tabular-nums">
              {levelInfo.currentXp} / {levelInfo.nextLevelXp} XP
            </span>
          </div>
          <div className="h-2 w-full bg-[#1E1E24] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#FF5A1F] transition-all duration-300"
              style={{ width: `${levelInfo.progressPercent}%` }}
            />
          </div>
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-[#A1A1AA] tabular-nums">
              Faltam {levelInfo.remainingXp} XP para o Nível {levelInfo.level + 1}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('tech-id')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-white hover:text-[#FF5A1F] transition-colors whitespace-nowrap"
            >
              <IdCard className="w-3.5 h-3.5" />
              <span>Abrir Tech ID</span>
            </button>
          </div>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#121215] border border-[#26262C] rounded-xl p-5">
          <div className="flex items-center gap-2 text-xs text-[#A1A1AA] mb-2">
            <Trophy className="w-4 h-4 text-[#FF5A1F]" />
            <span>XP acumulado</span>
          </div>
          <div className="text-2xl font-mono font-semibold tabular-nums">{profile.xp}</div>
          <div className="text-xs text-[#71717A] mt-1">Concedido por ações verificadas</div>
        </div>

        <div className="bg-[#121215] border border-[#26262C] rounded-xl p-5">
          <div className="flex items-center gap-2 text-xs text-[#A1A1AA] mb-2">
            <Clock className="w-4 h-4 text-[#FF5A1F]" />
            <span>Em andamento</span>
          </div>
          <div className="text-2xl font-mono font-semibold tabular-nums">{inProgress.length}</div>
          <div className="text-xs text-[#71717A] mt-1">Projetos ativos na fila</div>
        </div>

        <div className="bg-[#121215] border border-[#26262C] rounded-xl p-5">
          <div className="flex items-center gap-2 text-xs text-[#A1A1AA] mb-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            <span>Projetos concluídos</span>
          </div>
          <div className="text-2xl font-mono font-semibold tabular-nums">
            {Math.max(profile.completedProjectsCount, completed.length)}
          </div>
          <div className="text-xs text-[#71717A] mt-1">Aprovados pela curadoria</div>
        </div>

        <div className="bg-[#121215] border border-[#26262C] rounded-xl p-5">
          <div className="flex items-center gap-2 text-xs text-[#A1A1AA] mb-2">
            <Layers className="w-4 h-4 text-[#FF5A1F]" />
            <span>Tecnologias detectadas</span>
          </div>
          <div className="text-2xl font-mono font-semibold tabular-nums">
            {profile.detectedTechnologies.length}
          </div>
          <div className="text-xs text-[#71717A] mt-1">Confirmadas via Tech Analyzer</div>
        </div>
      </section>

      {/* Main Split: Active Projects + Detected Stack & Recent Activity */}
      <div className="grid lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: In-progress projects & suggestions */}
        <div className="lg:col-span-2 space-y-6">
          <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6">
            <div className="flex items-center justify-between gap-4 mb-5">
              <h2 className="text-base font-semibold">Projetos em andamento</h2>
              <button
                type="button"
                onClick={() => onNavigate('submissions')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A1A1AA] hover:text-white transition-colors whitespace-nowrap"
              >
                <span>Gerenciar submissões</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {inProgress.length === 0 ? (
              <div className="py-8 text-center border-t border-[#26262C]">
                <p className="text-sm text-[#A1A1AA] mb-4">
                  Você ainda não iniciou nenhum projeto ativo. Escolha um desafio no Hub para começar.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('projects')}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FF5A1F] hover:bg-[#FF7340] text-black font-semibold text-xs transition-colors"
                >
                  <FolderKanban className="w-4 h-4" />
                  <span>Explorar Hub</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#26262C]">
                {inProgress.map((sub) => (
                  <div
                    key={sub.id}
                    className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs text-[#A1A1AA] mb-1">
                        {sub.categoryName} · {DIFFICULTY_LABELS[sub.difficulty]} ·{' '}
                        <span className="text-[#FF5A1F] font-medium">
                          {SUBMISSION_STATUS_LABELS[sub.status]}
                        </span>
                      </div>
                      <h3 className="text-sm font-medium text-white truncate">{sub.projectTitle}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenSubmission(sub.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1A1A1F] hover:bg-[#23232A] border border-[#26262C] text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
                    >
                      <span>Abrir entrega</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Suggested New Projects */}
          <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6">
            <div className="flex items-center justify-between gap-4 mb-5">
              <h2 className="text-base font-semibold">Sugestões de novos projetos</h2>
              <button
                type="button"
                onClick={() => onNavigate('projects')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A1A1AA] hover:text-white transition-colors whitespace-nowrap"
              >
                <span>Ver catálogo no Hub</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {suggestedProjects.length === 0 ? (
              <p className="text-sm text-[#A1A1AA] py-4 border-t border-[#26262C]">
                Nenhum projeto novo disponível no momento. Você já iniciou todo o catálogo publicado!
              </p>
            ) : (
              <div className="divide-y divide-[#26262C]">
                {suggestedProjects.map((project) => (
                  <div
                    key={project.id}
                    className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="text-xs text-[#A1A1AA] mb-1">
                        {project.categoryName} · {DIFFICULTY_LABELS[project.difficulty]} ·{' '}
                        <span className="font-mono text-white tabular-nums">+{project.xpReward} XP</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectProject(project)}
                        className="text-left text-sm font-medium text-white hover:text-[#FF5A1F] mb-1 transition-colors"
                      >
                        {project.title}
                      </button>
                      <p className="text-xs text-[#71717A] line-clamp-2">{project.description}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                      <button
                        type="button"
                        onClick={() => onSelectProject(project)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#1A1A1F] hover:bg-[#23232A] border border-[#26262C] text-xs font-medium text-[#D4D4D8] hover:text-white transition-colors whitespace-nowrap"
                      >
                        <span>Detalhes</span>
                      </button>
                      <button
                        type="button"
                        disabled={startingProjectId === project.id}
                        onClick={() => void onStartProject(project)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FF5A1F] hover:bg-[#FF7340] text-black font-semibold text-xs transition-colors whitespace-nowrap disabled:opacity-60"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>{startingProjectId === project.id ? 'Iniciando...' : 'Iniciar'}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Identified Techs, Recent Badges, Recent Activities */}
        <div className="space-y-6">
          <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6">
            <h2 className="text-base font-semibold mb-3">Tecnologias identificadas</h2>
            {profile.detectedTechnologies.length === 0 ? (
              <p className="text-xs text-[#A1A1AA] leading-relaxed">
                As tecnologias detectadas aparecerão aqui após a aprovação das suas submissões analisadas pelo Tech Analyzer.
              </p>
            ) : (
              <p className="text-sm text-[#D4D4D8] leading-relaxed">
                {profile.detectedTechnologies.join(' · ')}
              </p>
            )}
          </section>

          <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold">Conquistas recentes</h2>
              <button
                type="button"
                onClick={() => onNavigate('gamification')}
                className="text-xs text-[#A1A1AA] hover:text-white transition-colors"
              >
                Ver todas
              </button>
            </div>
            {unlockedBadges.length === 0 ? (
              <p className="text-xs text-[#A1A1AA] leading-relaxed">
                Nenhuma badge desbloqueada ainda. Conclua seu primeiro projeto prático para conquistar sua primeira insígnia.
              </p>
            ) : (
              <div className="divide-y divide-[#26262C]">
                {unlockedBadges.slice(0, 4).map((badge) => (
                  <div key={badge.id} className="py-3 first:pt-0 last:pb-0 flex items-start gap-3">
                    <Award className="w-4 h-4 text-[#FF5A1F] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-white">{badge.name}</div>
                      <div className="text-xs text-[#A1A1AA] mt-0.5">
                        {badge.category} · Nível {badge.tier}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold">Atividades recentes</h2>
              <button
                type="button"
                onClick={() => onNavigate('journey')}
                className="text-xs text-[#A1A1AA] hover:text-white transition-colors"
              >
                Ver jornada
              </button>
            </div>
            {activities.length === 0 ? (
              <p className="text-xs text-[#A1A1AA]">
                Suas ações verificadas (início de projetos, análises estáticas e aprovações) serão registradas aqui.
              </p>
            ) : (
              <div className="divide-y divide-[#26262C]">
                {activities.slice(0, 5).map((act) => (
                  <div key={act.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-medium text-white">{act.title}</span>
                      {act.xpDelta > 0 && (
                        <span className="text-xs font-mono text-[#FF5A1F] tabular-nums shrink-0">
                          +{act.xpDelta} XP
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#71717A] mt-0.5">
                      {act.area} · {new Date(act.createdAt).toLocaleDateString('pt-BR')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
