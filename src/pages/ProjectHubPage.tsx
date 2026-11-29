import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Filter,
  Play,
  Search,
  X,
} from 'lucide-react';
import {
  DIFFICULTY_LABELS,
  SUBMISSION_STATUS_LABELS,
  type Category,
  type Project,
  type ProjectDifficulty,
  type Submission,
} from '../types/domain';

interface ProjectHubPageProps {
  categories: Category[];
  projects: Project[];
  submissions: Submission[];
  onSelectProject: (project: Project) => void;
  onStartProject: (project: Project) => Promise<void>;
  onGoToSubmissions: () => void;
  startingProjectId: string | null;
  initialCategorySlug?: string | null;
}

export function ProjectHubPage({
  categories,
  projects,
  submissions,
  onSelectProject,
  onStartProject,
  onGoToSubmissions,
  startingProjectId,
  initialCategorySlug,
}: ProjectHubPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>(() => {
    if (!initialCategorySlug || initialCategorySlug === 'all') return 'all';
    const target = initialCategorySlug.toLowerCase();
    const found = categories.find((c) => {
      const slug = c.slug.toLowerCase();
      const id = c.id.toLowerCase();
      if (slug === target || id === target) return true;
      if (target === 'data' && slug.includes('data')) return true;
      if ((target === 'frontend-uiux' || target === 'frontend') && slug.includes('frontend')) return true;
      if ((target === 'backend' || target === 'backend-development') && slug.includes('backend')) return true;
      if (target === 'cybersecurity' && slug.includes('cyber')) return true;
      return false;
    });
    return found ? found.id : 'all';
  });

  React.useEffect(() => {
    if (!initialCategorySlug || initialCategorySlug === 'all') return;
    const target = initialCategorySlug.toLowerCase();
    const found = categories.find((c) => {
      const slug = c.slug.toLowerCase();
      const id = c.id.toLowerCase();
      if (slug === target || id === target) return true;
      if (target === 'data' && slug.includes('data')) return true;
      if ((target === 'frontend-uiux' || target === 'frontend') && slug.includes('frontend')) return true;
      if ((target === 'backend' || target === 'backend-development') && slug.includes('backend')) return true;
      if (target === 'cybersecurity' && slug.includes('cyber')) return true;
      return false;
    });
    if (found) {
      setSelectedCategory(found.id);
    }
  }, [initialCategorySlug, categories]);
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('all');
  const [selectedTech, setSelectedTech] = useState<string>('all');

  const publishedProjects = useMemo(
    () => projects.filter((p) => p.status === 'published'),
    [projects]
  );

  const allTechnologies = useMemo(() => {
    const set = new Set<string>();
    publishedProjects.forEach((p) => p.suggestedTechnologies.forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [publishedProjects]);

  const submissionByProject = useMemo(() => {
    const map = new Map<string, Submission>();
    submissions.forEach((s) => {
      if (!map.has(s.projectId)) map.set(s.projectId, s);
    });
    return map;
  }, [submissions]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return publishedProjects.filter((p) => {
      if (selectedCategory !== 'all' && p.categoryId !== selectedCategory) return false;
      if (selectedDifficulty !== 'all' && p.difficulty !== selectedDifficulty) return false;
      if (selectedTech !== 'all' && !p.suggestedTechnologies.includes(selectedTech)) return false;
      if (q) {
        const hay = `${p.title} ${p.description} ${p.categoryName} ${p.suggestedTechnologies.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [publishedProjects, searchQuery, selectedCategory, selectedDifficulty, selectedTech]);

  const hasFilters =
    searchQuery.trim() !== '' ||
    selectedCategory !== 'all' ||
    selectedDifficulty !== 'all' ||
    selectedTech !== 'all';

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Hub de Projetos</h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Explore projetos práticos em Análise de Dados, Cybersecurity, Front-end, Back-end e Cloud. Clique em qualquer projeto para abrir sua página completa.
          </p>
        </div>
        <div className="text-xs font-mono text-[#A1A1AA] tabular-nums">
          {filteredProjects.length} de {publishedProjects.length} projetos disponíveis
        </div>
      </div>

      {/* Filters Toolbar */}
      <section className="bg-[#121215] border border-[#26262C] rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2 relative">
            <Search className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Pesquisar por projeto, área ou tecnologia..."
              className="w-full pl-10 pr-3.5 py-2.5 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white placeholder:text-[#52525B] focus:outline-none focus:border-[#FF5A1F]"
            />
          </div>

          <div>
            <label htmlFor="filter-difficulty" className="sr-only">
              Filtrar por dificuldade
            </label>
            <select
              id="filter-difficulty"
              value={selectedDifficulty}
              onChange={(e) => setSelectedDifficulty(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white focus:outline-none focus:border-[#FF5A1F]"
            >
              <option value="all">Todas as dificuldades</option>
              {(['iniciante', 'intermediario', 'avancado', 'especialista'] as ProjectDifficulty[]).map(
                (diff) => (
                  <option key={diff} value={diff}>
                    {DIFFICULTY_LABELS[diff]}
                  </option>
                )
              )}
            </select>
          </div>

          <div>
            <label htmlFor="filter-tech" className="sr-only">
              Filtrar por tecnologia
            </label>
            <select
              id="filter-tech"
              value={selectedTech}
              onChange={(e) => setSelectedTech(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#09090B] border border-[#26262C] text-sm text-white focus:outline-none focus:border-[#FF5A1F]"
            >
              <option value="all">Todas as tecnologias</option>
              {allTechnologies.map((tech) => (
                <option key={tech} value={tech}>
                  {tech}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Category Filter Buttons */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#26262C]">
          <span className="inline-flex items-center gap-1.5 text-xs text-[#71717A] mr-1">
            <Filter className="w-3.5 h-3.5" />
            <span>Áreas:</span>
          </span>
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              selectedCategory === 'all'
                ? 'bg-[#FF5A1F] text-black'
                : 'bg-[#1A1A1F] text-[#D4D4D8] hover:text-white'
            }`}
          >
            Todas
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                selectedCategory === cat.id
                  ? 'bg-[#FF5A1F] text-black'
                  : 'bg-[#1A1A1F] text-[#D4D4D8] hover:text-white'
              }`}
            >
              {cat.name}
            </button>
          ))}

          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
                setSelectedDifficulty('all');
                setSelectedTech('all');
              }}
              className="ml-auto inline-flex items-center gap-1 text-xs text-[#A1A1AA] hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
              <span>Limpar filtros</span>
            </button>
          )}
        </div>
      </section>

      {/* Project Grid */}
      {filteredProjects.length === 0 ? (
        <div className="bg-[#121215] border border-[#26262C] rounded-xl p-12 text-center">
          <p className="text-sm text-[#A1A1AA] mb-2">
            Nenhum projeto encontrado para os filtros aplicados.
          </p>
          <p className="text-xs text-[#71717A]">
            Ajuste a área, o nível de dificuldade ou a tecnologia selecionada.
          </p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {filteredProjects.map((project) => {
            const existingSub = submissionByProject.get(project.id);
            return (
              <article
                key={project.id}
                className="bg-[#121215] border border-[#26262C] hover:border-[#3A3A44] rounded-xl p-6 flex flex-col justify-between gap-5 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#A1A1AA]">
                    <span>
                      {project.categoryName} · {DIFFICULTY_LABELS[project.difficulty]}
                    </span>
                    <span className="font-mono text-[#FF5A1F] tabular-nums shrink-0">
                      +{project.xpReward} XP
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectProject(project)}
                    className="text-left text-lg font-semibold text-white hover:text-[#FF5A1F] leading-snug transition-colors"
                  >
                    {project.title}
                  </button>

                  <p className="text-sm text-[#A1A1AA] leading-relaxed line-clamp-3">
                    {project.description}
                  </p>

                  <div className="text-xs text-[#71717A] pt-1">
                    Tecnologias:{' '}
                    <span className="text-[#D4D4D8]">
                      {project.suggestedTechnologies.join(' · ')}
                    </span>
                  </div>

                  {project.deadline && (
                    <div className="inline-flex items-center gap-1.5 text-xs text-[#71717A] font-mono tabular-nums">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Prazo sugerido: {project.deadline}</span>
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-[#26262C] flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onSelectProject(project)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D4D4D8] hover:text-white transition-colors whitespace-nowrap"
                  >
                    <span>Ver detalhes</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>

                  {existingSub ? (
                    <button
                      type="button"
                      onClick={onGoToSubmissions}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1A1A1F] hover:bg-[#23232A] border border-[#26262C] text-xs font-medium text-white transition-colors whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#FF5A1F]" />
                      <span>{SUBMISSION_STATUS_LABELS[existingSub.status]}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={startingProjectId === project.id}
                      onClick={() => void onStartProject(project)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FF5A1F] hover:bg-[#FF7340] text-black font-semibold text-xs transition-colors whitespace-nowrap disabled:opacity-60"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>
                        {startingProjectId === project.id ? 'Iniciando...' : 'Iniciar projeto'}
                      </span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
