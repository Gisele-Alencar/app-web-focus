import React from 'react';
import {
  Award,
  CheckCircle2,
  IdCard,
  Target,
  Trophy,
} from 'lucide-react';
import { sanitizeSafeHttpsUrl } from '../lib/security';
import {
  getLevelProgress,
  LEVEL_THRESHOLDS,
  type ActivityEvent,
  type AnalysisReport,
  type Badge,
  type Mission,
  type PublicTechProfile,
  type Submission,
  type UserAchievement,
  type XpHistoryEntry,
} from '../types/domain';

interface GamificationPageProps {
  profile: PublicTechProfile;
  communityProfiles: PublicTechProfile[];
  badges: Badge[];
  missions: Mission[];
  submissions: Submission[];
  reports: AnalysisReport[];
  activities: ActivityEvent[];
  xpHistory?: XpHistoryEntry[];
  userAchievements?: UserAchievement[];
  onViewMemberTechId: (member: PublicTechProfile) => void;
}

export function GamificationPage({
  profile,
  communityProfiles,
  badges,
  missions,
  submissions,
  reports,
  activities,
  xpHistory = [],
  userAchievements = [],
  onViewMemberTechId,
}: GamificationPageProps) {
  const levelInfo = getLevelProgress(profile.xp);
  const approvedCount = Math.max(
    profile.completedProjectsCount,
    submissions.filter((s) => s.status === 'approved').length
  );

  const getMissionCurrent = (mission: Mission): number => {
    switch (mission.actionType) {
      case 'complete_projects':
      case 'complete_area_project':
        return approvedCount;
      case 'run_analyzer':
        return reports.length;
      case 'earn_badges':
        return profile.badges.length;
      default:
        return 0;
    }
  };

  const achievementHistory = activities.filter(
    (a) => a.xpDelta > 0 || a.type === 'badge_earned' || a.type === 'level_up' || a.type === 'project_approved'
  );

  const rankedMembers = [...communityProfiles].sort((a, b) => b.xp - a.xp);
  const userRank = rankedMembers.findIndex((m) => m.uid === profile.uid) + 1;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Conquistas</h1>
        <p className="text-sm text-[#A1A1AA] mt-1">
          Badges, XP, níveis, missões e ranking da comunidade concedidos exclusivamente por entregas verificadas, análises estáticas e aprovações técnicas.
        </p>
      </div>

      {/* Current Level + Rank Strip */}
      <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6 grid md:grid-cols-3 gap-6 items-center">
        <div className="space-y-1">
          <div className="text-xs text-[#A1A1AA]">Sua posição atual</div>
          <div className="text-2xl font-mono font-semibold tabular-nums">
            Nível {levelInfo.level} · {levelInfo.title}
          </div>
          <div className="text-xs text-[#FF5A1F] font-mono tabular-nums">
            {profile.xp} XP · {userRank > 0 ? `#${userRank} no ranking geral` : 'Sem posição ainda'}
          </div>
        </div>

        <div className="md:col-span-2 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#D4D4D8]">Progresso para o Nível {levelInfo.level + 1}</span>
            <span className="font-mono text-[#A1A1AA] tabular-nums">
              {levelInfo.progressPercent}% ({levelInfo.currentXp} / {levelInfo.nextLevelXp} XP)
            </span>
          </div>
          <div className="h-2.5 w-full bg-[#1E1E24] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#FF5A1F] transition-all duration-300"
              style={{ width: `${levelInfo.progressPercent}%` }}
            />
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#71717A] font-mono tabular-nums pt-1">
            {LEVEL_THRESHOLDS.slice(0, 6).map((lv) => (
              <span
                key={lv.level}
                className={lv.level === levelInfo.level ? 'text-[#FF5A1F] font-medium' : ''}
              >
                Lv.{lv.level} ({lv.minXp})
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Missions & Badges */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Verified Missions */}
        <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-[#FF5A1F]" />
            <h2 className="text-base font-semibold">Missões verificadas</h2>
          </div>

          <div className="divide-y divide-[#26262C]">
            {missions.map((mission) => {
              const current = Math.min(mission.targetCount, getMissionCurrent(mission));
              const pct = Math.round((current / Math.max(1, mission.targetCount)) * 100);
              const done = current >= mission.targetCount;
              return (
                <div key={mission.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-[#71717A]">{mission.area}</div>
                      <h3 className="text-sm font-medium text-white">{mission.title}</h3>
                    </div>
                    <span className="text-xs font-mono text-[#FF5A1F] tabular-nums shrink-0">
                      +{mission.xpReward} XP
                    </span>
                  </div>
                  <p className="text-xs text-[#A1A1AA]">{mission.description}</p>
                  <div className="flex items-center gap-3 pt-1">
                    <div className="flex-1 h-1.5 bg-[#1E1E24] rounded-full overflow-hidden">
                      <div
                        className={`h-full ${done ? 'bg-emerald-500' : 'bg-[#FF5A1F]'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-xs font-mono text-[#D4D4D8] tabular-nums shrink-0">
                      {current}/{mission.targetCount}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Badges Catalog */}
        <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-[#FF5A1F]" />
              <h2 className="text-base font-semibold">Badges da comunidade</h2>
            </div>
            <span className="text-xs font-mono text-[#A1A1AA] tabular-nums">
              {profile.badges.length}/{badges.length} desbloqueadas
            </span>
          </div>

          <div className="divide-y divide-[#26262C]">
            {badges.map((badge) => {
              const unlocked = profile.badges.includes(badge.id);
              return (
                <div key={badge.id} className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      {unlocked ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      ) : (
                        <Award className="w-4 h-4 text-[#52525B] shrink-0" />
                      )}
                      <span className={`text-sm font-medium ${unlocked ? 'text-white' : 'text-[#A1A1AA]'}`}>
                        {badge.name}
                      </span>
                    </div>
                    <p className="text-xs text-[#71717A] pl-6">{badge.criteria}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-mono text-[#D4D4D8] capitalize">{badge.tier}</div>
                    <div className="text-xs text-[#71717A]">
                      {unlocked ? 'Conquistada' : 'Bloqueada'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Community Ranking Table */}
      <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#FF5A1F]" />
            <h2 className="text-base font-semibold">Ranking da comunidade</h2>
          </div>
          <span className="text-xs text-[#A1A1AA] font-mono tabular-nums">
            {rankedMembers.length} perfis públicos
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#26262C] text-xs text-[#71717A]">
                <th className="py-2.5 pr-3 font-medium">Pos.</th>
                <th className="py-2.5 px-3 font-medium">Membro</th>
                <th className="py-2.5 px-3 font-medium text-right">Nível</th>
                <th className="py-2.5 px-3 font-medium text-right">Projetos</th>
                <th className="py-2.5 px-3 font-medium text-right">XP</th>
                <th className="py-2.5 pl-3 font-medium text-right">Perfil</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#26262C] text-sm">
              {rankedMembers.map((member, idx) => {
                const isMe = member.uid === profile.uid;
                const memberInitials = member.displayName
                  .split(' ')
                  .slice(0, 2)
                  .map((s) => s[0]?.toUpperCase() || '')
                  .join('');
                return (
                  <tr
                    key={member.uid}
                    className={`transition-colors ${isMe ? 'bg-[#1A1A1F]' : 'hover:bg-[#16161B]'}`}
                  >
                    <td className="py-3 pr-3 font-mono tabular-nums text-xs text-[#A1A1AA]">
                      #{idx + 1}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-3">
                        {sanitizeSafeHttpsUrl(member.photoUrl, { allowRelativeAssets: true }) ? (
                          <img
                            src={sanitizeSafeHttpsUrl(member.photoUrl, { allowRelativeAssets: true })!}
                            alt={member.displayName}
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-full object-cover border border-[#26262C] shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-[#1F1F26] flex items-center justify-center text-xs font-semibold text-[#FF5A1F] shrink-0">
                            {memberInitials}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-medium text-white truncate">
                            {member.displayName} {isMe ? '(Você)' : ''}
                          </div>
                          <div className="text-xs text-[#71717A] font-mono">@{member.username}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-[#D4D4D8]">
                      Nv.{member.level}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-[#D4D4D8]">
                      {member.completedProjectsCount}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#FF5A1F]">
                      {member.xp}
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => onViewMemberTechId(member)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D4D4D8] hover:text-[#FF5A1F] whitespace-nowrap"
                      >
                        <IdCard className="w-3.5 h-3.5" />
                        <span>Ver Tech ID</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Achievement History & Immutable XP Ledger */}
      <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6 space-y-6">
        <div>
          <div className="flex items-center justify-between gap-4 mb-4">
            <h2 className="text-base font-semibold">Histórico de conquistas e extrato de XP</h2>
            <span className="text-xs font-mono text-[#71717A] tabular-nums">
              {xpHistory.length} lançamento(s) verificado(s) · {userAchievements.length} desbloqueio(s)
            </span>
          </div>

          {xpHistory.length === 0 && achievementHistory.length === 0 ? (
            <p className="text-sm text-[#A1A1AA]">
              Suas aprovações de projetos, ganhos de XP e desbloqueios de badges serão registrados aqui.
            </p>
          ) : (
            <div className="divide-y divide-[#26262C]">
              {xpHistory.map((entry) => (
                <div
                  key={entry.id}
                  className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                >
                  <div>
                    <div className="text-sm font-medium text-white">{entry.reason}</div>
                    <div className="text-xs font-mono text-[#71717A] mt-0.5">
                      Ref: {entry.referenceId} · {new Date(entry.createdAt).toLocaleString('pt-BR')}
                    </div>
                  </div>
                  <span className="text-sm font-mono font-semibold text-[#FF5A1F] tabular-nums shrink-0">
                    +{entry.amount} XP
                  </span>
                </div>
              ))}
              {xpHistory.length === 0 &&
                achievementHistory.map((item) => (
                  <div
                    key={item.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                  >
                    <div>
                      <div className="text-sm font-medium text-white">{item.title}</div>
                      <div className="text-xs text-[#71717A] mt-0.5">
                        {item.area} · {new Date(item.createdAt).toLocaleString('pt-BR')}
                      </div>
                    </div>
                    {item.xpDelta > 0 && (
                      <span className="text-sm font-mono font-semibold text-[#FF5A1F] tabular-nums shrink-0">
                        +{item.xpDelta} XP
                      </span>
                    )}
                  </div>
                ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
