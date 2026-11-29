import React, { useMemo } from 'react';
import {
  Award,
  CheckCircle2,
  FileSearch,
  GitCommitHorizontal,
  Play,
  Send,
  TrendingUp,
} from 'lucide-react';
import {
  ANALYSIS_STATUS_LABELS,
  type ActivityEvent,
  type ActivityType,
  type AnalysisReport,
  type Category,
  type PublicTechProfile,
  type Submission,
} from '../types/domain';

interface TechJourneyPageProps {
  profile: PublicTechProfile;
  categories: Category[];
  submissions: Submission[];
  activities: ActivityEvent[];
  reports?: AnalysisReport[];
  onInspectReport?: (reportId: string) => void;
}

const EVENT_META: Record<
  ActivityType,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  project_started: { label: 'Projeto iniciado', icon: Play },
  submission_sent: { label: 'Submissão enviada', icon: Send },
  analysis_completed: { label: 'Tech Analyzer', icon: FileSearch },
  project_approved: { label: 'Projeto aprovado', icon: CheckCircle2 },
  badge_earned: { label: 'Badge desbloqueada', icon: Award },
  level_up: { label: 'Evolução de nível', icon: TrendingUp },
  changes_requested: { label: 'Ajustes solicitados', icon: GitCommitHorizontal },
};

export function TechJourneyPage({
  profile,
  categories,
  submissions,
  activities,
  reports = [],
  onInspectReport,
}: TechJourneyPageProps) {
  const areaEvolution = useMemo(() => {
    return categories.map((cat) => {
      const areaSubs = submissions.filter((s) => s.categoryId === cat.id);
      const completed = areaSubs.filter((s) => s.status === 'approved').length;
      const inProgress = areaSubs.filter((s) => s.status !== 'approved').length;
      const areaXp = areaSubs.reduce((sum, s) => sum + (s.xpAwarded || 0), 0);
      const areaTechs = Array.from(
        new Set(areaSubs.flatMap((s) => s.technologiesUsed))
      ).slice(0, 6);

      return {
        category: cat,
        completed,
        inProgress,
        areaXp,
        areaTechs,
      };
    });
  }, [categories, submissions]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Minha Jornada</h1>
        <p className="text-sm text-[#A1A1AA] mt-1">
          Linha do tempo visual dos seus projetos, novas tecnologias adotadas, competências desenvolvidas e evolução por área profissional.
        </p>
      </div>

      {/* Evolution by Professional Area */}
      <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6">
        <h2 className="text-base font-semibold mb-4">Evolução por área profissional</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#26262C] text-xs text-[#71717A]">
                <th className="py-2.5 pr-4 font-medium">Área técnica</th>
                <th className="py-2.5 px-4 font-medium text-right">Concluídos</th>
                <th className="py-2.5 px-4 font-medium text-right">Em andamento</th>
                <th className="py-2.5 px-4 font-medium text-right">XP na área</th>
                <th className="py-2.5 pl-4 font-medium">Tecnologias aplicadas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#26262C] text-sm">
              {areaEvolution.map(({ category, completed, inProgress, areaXp, areaTechs }) => {
                const totalArea = completed + inProgress;
                const progressPct = totalArea > 0 ? Math.round((completed / totalArea) * 100) : 0;
                return (
                  <tr key={category.id} className="hover:bg-[#16161B] transition-colors">
                    <td className="py-3.5 pr-4 font-medium text-white whitespace-nowrap">
                      <div>{category.name}</div>
                      <div className="w-28 h-1 bg-[#1E1E24] rounded-full overflow-hidden mt-1.5">
                        <div
                          className="h-full bg-[#FF5A1F] transition-all duration-300"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-emerald-400">
                      {completed}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#D4D4D8]">
                      {inProgress}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#FF5A1F]">
                      {areaXp} XP
                    </td>
                    <td className="py-3.5 pl-4 text-xs text-[#A1A1AA]">
                      {areaTechs.length > 0 ? areaTechs.join(' · ') : 'Sem entregas registradas'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Summary of Skills & Techs Acquired */}
      <div className="grid md:grid-cols-2 gap-6">
        <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6">
          <h2 className="text-base font-semibold mb-3">Novas tecnologias consolidadas</h2>
          {profile.detectedTechnologies.length === 0 ? (
            <p className="text-xs text-[#A1A1AA]">
              Conclua projetos com análise estática para registrar sua evolução de stack.
            </p>
          ) : (
            <p className="text-sm text-[#D4D4D8] leading-relaxed">
              {profile.detectedTechnologies.join(' · ')}
            </p>
          )}
        </section>

        <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6">
          <h2 className="text-base font-semibold mb-3">Habilidades desenvolvidas</h2>
          {profile.demonstratedSkills.length === 0 ? (
            <p className="text-xs text-[#A1A1AA]">
              Suas competências comprovadas pelo Tech Analyzer e curadoria serão acumuladas aqui.
            </p>
          ) : (
            <ul className="space-y-1.5 text-sm text-[#D4D4D8]">
              {profile.demonstratedSkills.map((skill) => (
                <li key={skill} className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>{skill}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Analyzed Repositories Summary */}
      {reports.length > 0 && (
        <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Relatórios do Tech Analyzer na sua jornada</h2>
            <span className="text-xs font-mono text-[#71717A] tabular-nums">
              {reports.length} análise(s)
            </span>
          </div>
          <div className="divide-y divide-[#26262C]">
            {reports.slice(0, 6).map((rep) => (
              <div
                key={rep.id}
                className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="text-sm font-medium text-white truncate">
                    {rep.projectTitle || rep.repositoryFullName}
                  </div>
                  <div className="text-xs text-[#A1A1AA] font-mono tabular-nums">
                    {rep.repositoryFullName} ·{' '}
                    {ANALYSIS_STATUS_LABELS[rep.analysisStatus || 'completed']} ·{' '}
                    {rep.detectedTechnologies.length} tecnologias
                  </div>
                </div>
                {onInspectReport && (
                  <button
                    type="button"
                    onClick={() => onInspectReport(rep.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FF5A1F] hover:text-[#FF7340] shrink-0"
                  >
                    <FileSearch className="w-3.5 h-3.5" />
                    <span>Ver relatório</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Chronological Timeline */}
      <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6">
        <h2 className="text-base font-semibold mb-6">Linha do tempo técnica</h2>

        {activities.length === 0 ? (
          <p className="text-sm text-[#A1A1AA]">
            Sua jornada começará a ser registrada assim que você iniciar seu primeiro projeto no Project Hub.
          </p>
        ) : (
          <ol className="relative border-l border-[#26262C] ml-3 space-y-6">
            {activities.map((event) => {
              const meta = EVENT_META[event.type] || EVENT_META.project_started;
              const Icon = meta.icon;
              return (
                <li key={event.id} className="pl-7 relative">
                  <span className="absolute -left-3.5 top-0.5 w-7 h-7 rounded-full bg-[#1A1A1F] border border-[#2F2F38] flex items-center justify-center">
                    <Icon className="w-3.5 h-3.5 text-[#FF5A1F]" />
                  </span>

                  <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                    <div className="text-xs text-[#A1A1AA]">
                      {meta.label} · {event.area}
                    </div>
                    <div className="text-xs font-mono text-[#71717A] tabular-nums">
                      {new Date(event.createdAt).toLocaleString('pt-BR')}
                    </div>
                  </div>

                  <div className="flex items-baseline justify-between gap-3 mt-1">
                    <h3 className="text-sm font-semibold text-white">{event.title}</h3>
                    {event.xpDelta > 0 && (
                      <span className="text-xs font-mono font-semibold text-[#FF5A1F] tabular-nums shrink-0">
                        +{event.xpDelta} XP
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[#A1A1AA] leading-relaxed mt-1">
                    {event.description}
                  </p>

                  {event.technologies.length > 0 && (
                    <div className="text-xs text-[#71717A] mt-2">
                      Tecnologias: <span className="text-[#D4D4D8]">{event.technologies.join(' · ')}</span>
                    </div>
                  )}

                  {event.skills.length > 0 && (
                    <div className="text-xs text-[#71717A] mt-1">
                      Competências: <span className="text-emerald-400">{event.skills.join(' · ')}</span>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
