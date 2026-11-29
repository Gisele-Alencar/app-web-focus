import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  Plus,
  Save,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { sanitizeGithubRepoUrl, sanitizeSafeHttpsUrl } from '../lib/security';
import {
  DIFFICULTY_LABELS,
  getLevelProgress,
  sanitizeSlug,
  type ActivityEvent,
  type Badge,
  type PublicTechProfile,
  type Submission,
  type TechnologyItem,
  type UserSkill,
} from '../types/domain';
import { dataRepository } from '../repositories';
import { FocusLogo } from '../components/FocusLogo';

interface TechIdPageProps {
  targetProfile: PublicTechProfile;
  isOwnProfile: boolean;
  badges: Badge[];
  activities?: ActivityEvent[];
  userSkills?: UserSkill[];
  technologies?: TechnologyItem[];
  onProfileUpdated?: () => Promise<void>;
  onBackToOwnProfile?: () => void;
  isPublicStandalone?: boolean;
  onEnterPlatform?: () => void;
}

export function TechIdPage({
  targetProfile,
  isOwnProfile,
  badges,
  activities = [],
  userSkills = [],
  technologies = [],
  onProfileUpdated,
  onBackToOwnProfile,
  isPublicStandalone = false,
  onEnterPlatform,
}: TechIdPageProps) {
  const [approvedSubmissions, setApprovedSubmissions] = useState<Submission[]>([]);
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);

  const [displayName, setDisplayName] = useState(targetProfile.displayName);
  const [username, setUsername] = useState(targetProfile.username);
  const [photoUrl, setPhotoUrl] = useState(targetProfile.photoUrl);
  const [bio, setBio] = useState(targetProfile.bio);
  const [interestsInput, setInterestsInput] = useState(targetProfile.interests.join(', '));
  const [isPublic, setIsPublic] = useState(targetProfile.isPublic);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [newSkillName, setNewSkillName] = useState('');
  const [addingSkill, setAddingSkill] = useState(false);

  useEffect(() => {
    setDisplayName(targetProfile.displayName);
    setUsername(targetProfile.username);
    setPhotoUrl(targetProfile.photoUrl);
    setBio(targetProfile.bio);
    setInterestsInput(targetProfile.interests.join(', '));
    setIsPublic(targetProfile.isPublic);

    let active = true;
    dataRepository
      .listApprovedSubmissionsByUser(targetProfile.uid)
      .then((subs) => {
        if (active) setApprovedSubmissions(subs);
      })
      .catch(() => {
        if (active) setApprovedSubmissions([]);
      });
    return () => {
      active = false;
    };
  }, [targetProfile]);

  const levelInfo = getLevelProgress(targetProfile.xp);
  const unlockedBadges = badges.filter((b) => targetProfile.badges.includes(b.id));
  const shareUrl = `${window.location.origin}/?techid=${encodeURIComponent(targetProfile.username)}`;

  const initials = targetProfile.displayName
    .split(' ')
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() || '')
    .join('');

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaving(true);
    try {
      const interests = interestsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 8);
      await dataRepository.updateOwnTechProfile(targetProfile.uid, {
        displayName,
        username,
        photoUrl,
        bio,
        interests,
        isPublic,
      });
      if (onProfileUpdated) await onProfileUpdated();
      setEditing(false);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Erro ao atualizar seu Tech ID.');
    } finally {
      setSaving(false);
    }
  };

  const inDevelopmentSkills = userSkills.filter((s) => s.status !== 'demonstrated');

  const handleAddInDevSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newSkillName.trim();
    if (!clean || !isOwnProfile) return;
    const slug = sanitizeSlug(clean);
    if (!slug) return;
    setAddingSkill(true);
    try {
      const matchedTech = technologies.find((t) => sanitizeSlug(t.name) === slug);
      const skillId = `${targetProfile.uid}_${slug}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
      await dataRepository.upsertUserSkill({
        id: skillId,
        userId: targetProfile.uid,
        technologyId: matchedTech?.id || `tech-${slug}`.slice(0, 64),
        technologyName: matchedTech?.name || clean.slice(0, 80),
        status: 'in_development',
        evidence: 'Declarada pelo membro como competência em desenvolvimento.',
      });
      setNewSkillName('');
      if (onProfileUpdated) await onProfileUpdated();
    } finally {
      setAddingSkill(false);
    }
  };

  const handleRemoveInDevSkill = async (skillId: string) => {
    if (!isOwnProfile) return;
    await dataRepository.deleteUserSkill(skillId);
    if (onProfileUpdated) await onProfileUpdated();
  };

  return (
    <div className={isPublicStandalone ? 'min-h-screen bg-[#09090B] text-white px-4 sm:px-8 py-10' : ''}>
      <div className={isPublicStandalone ? 'max-w-5xl mx-auto space-y-6' : 'space-y-6'}>
        {isPublicStandalone && (
          <div className="flex items-center justify-between pb-4 border-b border-[#26262C]">
            <FocusLogo />
            {onEnterPlatform && (
              <button
                type="button"
                onClick={onEnterPlatform}
                className="px-4 py-2 rounded-lg bg-[#FF5A1F] hover:bg-[#FF7340] text-black font-semibold text-xs whitespace-nowrap"
              >
                Acessar plataforma
              </button>
            )}
          </div>
        )}

        {!isOwnProfile && onBackToOwnProfile && (
          <button
            type="button"
            onClick={onBackToOwnProfile}
            className="inline-flex items-center gap-2 text-xs font-medium text-[#A1A1AA] hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar para meu Tech ID</span>
          </button>
        )}

        {/* Tech ID Hero Identity Card */}
        <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6 sm:p-8">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
            <div className="flex flex-col sm:flex-row items-start gap-5">
              {sanitizeSafeHttpsUrl(targetProfile.photoUrl, { allowRelativeAssets: true }) ? (
                <img
                  src={sanitizeSafeHttpsUrl(targetProfile.photoUrl, { allowRelativeAssets: true })!}
                  alt={targetProfile.displayName}
                  referrerPolicy="no-referrer"
                  className="w-20 h-20 rounded-xl object-cover border border-[#26262C] shrink-0"
                />
              ) : (
                <div className="w-20 h-20 rounded-xl bg-[#1A1A1F] border border-[#26262C] flex items-center justify-center text-2xl font-display font-semibold text-[#FF5A1F] shrink-0">
                  {initials}
                </div>
              )}

              <div className="space-y-2 max-w-2xl">
                <div className="text-xs font-mono text-[#FF5A1F]">
                  @{targetProfile.username} · Tech ID {targetProfile.isPublic ? 'Público' : 'Privado'}
                </div>
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                  {targetProfile.displayName}
                </h1>
                <p className="text-sm text-[#D4D4D8] leading-relaxed">{targetProfile.bio}</p>
                {targetProfile.interests.length > 0 && (
                  <p className="text-xs text-[#A1A1AA] pt-1">
                    Especialidades: <span className="text-white">{targetProfile.interests.join(' · ')}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopyShareLink()}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#1A1A1F] hover:bg-[#23232A] border border-[#26262C] text-xs font-medium text-white transition-colors whitespace-nowrap"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Share2 className="w-4 h-4 text-[#FF5A1F]" />}
                <span>{copied ? 'Link copiado' : 'Compartilhar Tech ID'}</span>
              </button>

              {isOwnProfile && (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#FF5A1F] hover:bg-[#FF7340] text-black font-semibold text-xs transition-colors whitespace-nowrap"
                >
                  <Edit3 className="w-4 h-4" />
                  <span>Editar perfil</span>
                </button>
              )}
            </div>
          </div>

          {/* Shareable Link Strip & Level Metrics */}
          <div className="mt-6 pt-6 border-t border-[#26262C] grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <div className="text-xs text-[#A1A1AA]">Nível técnico</div>
              <div className="text-xl font-mono font-semibold tabular-nums mt-1">
                Nível {levelInfo.level} · {levelInfo.title}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#A1A1AA]">XP verificado</div>
              <div className="text-xl font-mono font-semibold text-[#FF5A1F] tabular-nums mt-1">
                {targetProfile.xp} XP
              </div>
            </div>
            <div>
              <div className="text-xs text-[#A1A1AA]">Projetos concluídos</div>
              <div className="text-xl font-mono font-semibold tabular-nums mt-1">
                {Math.max(targetProfile.completedProjectsCount, approvedSubmissions.length)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#A1A1AA]">Link público</div>
              <button
                type="button"
                onClick={() => void handleCopyShareLink()}
                className="mt-1 inline-flex items-center gap-1.5 text-xs font-mono text-[#D4D4D8] hover:text-[#FF5A1F] max-w-full truncate"
              >
                <Copy className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">/?techid={targetProfile.username}</span>
              </button>
            </div>
          </div>
        </section>

        {/* Technical Capabilities Split */}
        <div className="grid lg:grid-cols-2 gap-6">
          <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6 space-y-4">
            <div className="space-y-1.5">
              <h2 className="text-base font-semibold">Tecnologias utilizadas</h2>
              <p className="text-xs text-[#71717A]">
                Extraídas de manifestos e linguagens em projetos aprovados no Tech Analyzer.
              </p>
              {targetProfile.detectedTechnologies.length === 0 ? (
                <p className="text-sm text-[#A1A1AA] pt-1">
                  Ainda sem tecnologias verificadas por aprovação.
                </p>
              ) : (
                <p className="text-sm text-[#E4E4E7] leading-relaxed pt-1">
                  {targetProfile.detectedTechnologies.join(' · ')}
                </p>
              )}
            </div>

            {isOwnProfile && (
              <div className="pt-4 border-t border-[#26262C] space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">Skills em desenvolvimento</h3>
                  <p className="text-xs text-[#71717A]">
                    Tecnologias que você está estudando ou aplicando em projetos em andamento (separadas das competências já comprovadas).
                  </p>
                </div>

                {inDevelopmentSkills.length > 0 ? (
                  <div className="divide-y divide-[#26262C] border border-[#26262C] rounded-lg bg-[#09090B]">
                    {inDevelopmentSkills.map((sk) => (
                      <div key={sk.id} className="px-3 py-2 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-white truncate">
                            {sk.technologyName}
                          </div>
                          <div className="text-[11px] text-[#71717A] truncate">{sk.evidence}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleRemoveInDevSkill(sk.id)}
                          className="inline-flex items-center gap-1 text-[11px] text-[#71717A] hover:text-red-400 shrink-0"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remover</span>
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#71717A]">
                    Nenhuma tecnologia em desenvolvimento registrada ainda.
                  </p>
                )}

                <form onSubmit={handleAddInDevSkill} className="flex gap-2">
                  <input
                    type="text"
                    value={newSkillName}
                    onChange={(e) => setNewSkillName(e.target.value)}
                    placeholder="Ex.: Kubernetes, Go, GraphQL..."
                    list="focus-tech-catalog"
                    className="flex-1 px-3 py-1.5 rounded-lg bg-[#09090B] border border-[#26262C] text-xs text-white placeholder:text-[#52525B] focus:outline-none focus:border-[#FF5A1F]"
                  />
                  <datalist id="focus-tech-catalog">
                    {technologies.map((t) => (
                      <option key={t.id} value={t.name} />
                    ))}
                  </datalist>
                  <button
                    type="submit"
                    disabled={addingSkill || !newSkillName.trim()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#1A1A1F] hover:bg-[#23232A] border border-[#26262C] text-xs font-medium text-white disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#FF5A1F]" />
                    <span>Adicionar</span>
                  </button>
                </form>
              </div>
            )}
          </section>

          <section className="bg-[#121215] border border-[#26262C] rounded-xl p-6 space-y-3">
            <h2 className="text-base font-semibold">Skills demonstradas</h2>
            <p className="text-xs text-[#71717A]">
              Competências comprovadas por evidências concretas de código, testes, CI/CD e arquitetura.
            </p>
            {targetProfile.demonstratedSkills.length === 0 ? (
              <p className="text-sm text-[#A1A1AA] pt-2">
                Ainda sem competências demonstradas registradas.
              </p>
            ) : (
              <ul className="space-y-2 pt-1">
                {targetProfile.demonstratedSkills.map((skill) => (
                  <li key={skill} className="flex items-center gap-2 text-sm text-white">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>{skill}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Approved Projects & Badges */}
        <div className="grid lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 bg-[#121215] border border-[#26262C] rounded-xl p-6">
            <h2 className="text-base font-semibold mb-4">Projetos desenvolvidos e aprovados</h2>
            {approvedSubmissions.length === 0 ? (
              <p className="text-sm text-[#A1A1AA]">
                Os projetos aprovados pela curadoria técnica aparecem automaticamente nesta vitrine.
              </p>
            ) : (
              <div className="divide-y divide-[#26262C]">
                {approvedSubmissions.map((sub) => (
                  <div key={sub.id} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#A1A1AA]">
                      <span>
                        {sub.categoryName} · {DIFFICULTY_LABELS[sub.difficulty]}
                      </span>
                      <span className="font-mono text-[#FF5A1F] tabular-nums">
                        +{sub.xpAwarded} XP
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-white">{sub.projectTitle}</h3>
                    {sub.solutionDescription && (
                      <p className="text-xs text-[#A1A1AA] leading-relaxed">
                        {sub.solutionDescription}
                      </p>
                    )}
                    <div className="flex items-center justify-between gap-3 pt-1">
                      <span className="text-xs text-[#71717A] truncate">
                        {sub.technologiesUsed.join(' · ')}
                      </span>
                      {sanitizeGithubRepoUrl(sub.githubUrl) && (
                        <a
                          href={sanitizeGithubRepoUrl(sub.githubUrl)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-white hover:text-[#FF5A1F] shrink-0"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Repositório</span>
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="lg:col-span-5 bg-[#121215] border border-[#26262C] rounded-xl p-6 space-y-6">
            <div>
              <h2 className="text-base font-semibold mb-4">Badges conquistadas</h2>
              {unlockedBadges.length === 0 ? (
                <p className="text-sm text-[#A1A1AA]">Nenhuma badge conquistada ainda.</p>
              ) : (
                <div className="divide-y divide-[#26262C]">
                  {unlockedBadges.map((b) => (
                    <div key={b.id} className="py-3 first:pt-0 last:pb-0 flex items-start gap-3">
                      <Award className="w-4 h-4 text-[#FF5A1F] shrink-0 mt-0.5" />
                      <div>
                        <div className="text-sm font-medium text-white">{b.name}</div>
                        <div className="text-xs text-[#A1A1AA] mt-0.5">{b.description}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {activities.length > 0 && (
              <div className="pt-5 border-t border-[#26262C]">
                <h2 className="text-base font-semibold mb-3">Histórico recente de evolução</h2>
                <div className="divide-y divide-[#26262C]">
                  {activities.slice(0, 4).map((act) => (
                    <div key={act.id} className="py-2.5 first:pt-0 last:pb-0">
                      <div className="text-xs font-medium text-white">{act.title}</div>
                      <div className="text-xs text-[#71717A] mt-0.5">
                        {act.area} · {new Date(act.createdAt).toLocaleDateString('pt-BR')}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Edit Profile Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/80"
            onClick={() => setEditing(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-lg bg-[#121215] border border-[#26262C] rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">Editar informações do Tech ID</h2>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="inline-flex items-center gap-1 text-xs text-[#A1A1AA] hover:text-white"
              >
                <X className="w-4 h-4" />
                <span>Fechar</span>
              </button>
            </div>

            {saveError && (
              <div className="p-3 rounded-lg bg-red-950/40 border border-red-800/60 text-xs text-red-200">
                {saveError}
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <label htmlFor="ed-name" className="block text-xs font-medium text-[#D4D4D8] mb-1">
                  Nome exibido
                </label>
                <input
                  id="ed-name"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white focus:outline-none focus:border-[#FF5A1F]"
                />
              </div>

              <div>
                <label htmlFor="ed-user" className="block text-xs font-medium text-[#D4D4D8] mb-1">
                  Username (link compartilhável)
                </label>
                <input
                  id="ed-user"
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm font-mono text-white focus:outline-none focus:border-[#FF5A1F]"
                />
              </div>

              <div>
                <label htmlFor="ed-photo" className="block text-xs font-medium text-[#D4D4D8] mb-1">
                  URL da foto (opcional)
                </label>
                <input
                  id="ed-photo"
                  type="text"
                  value={photoUrl}
                  onChange={(e) => setPhotoUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white focus:outline-none focus:border-[#FF5A1F]"
                />
              </div>

              <div>
                <label htmlFor="ed-bio" className="block text-xs font-medium text-[#D4D4D8] mb-1">
                  Biografia técnica
                </label>
                <textarea
                  id="ed-bio"
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white focus:outline-none focus:border-[#FF5A1F]"
                />
              </div>

              <div>
                <label htmlFor="ed-int" className="block text-xs font-medium text-[#D4D4D8] mb-1">
                  Especialidades (separadas por vírgula)
                </label>
                <input
                  id="ed-int"
                  type="text"
                  value={interestsInput}
                  onChange={(e) => setInterestsInput(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white focus:outline-none focus:border-[#FF5A1F]"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs text-[#D4D4D8] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="accent-[#FF5A1F]"
                />
                <span>Permitir visualização pública pelo link compartilhável do Tech ID</span>
              </label>

              <div className="pt-3 border-t border-[#26262C] flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="px-4 py-2 rounded-lg bg-[#1A1A1F] border border-[#26262C] text-xs font-medium text-[#D4D4D8]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF5A1F] hover:bg-[#FF7340] text-black font-semibold text-xs disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'Salvando...' : 'Salvar alterações'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
