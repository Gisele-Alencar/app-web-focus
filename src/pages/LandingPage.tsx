import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  BarChart3,
  Code2,
  FileSearch,
  IdCard,
  LogIn,
  Server,
  Shield,
  Trophy,
  UserPlus,
} from 'lucide-react';
import { FocusLogo } from '../components/FocusLogo';
import { sanitizeSafeHttpsUrl } from '../lib/security';
import { dataRepository } from '../repositories';
import {
  DIFFICULTY_LABELS,
  type Category,
  type Project,
  type PublicTechProfile,
} from '../types/domain';

interface LandingPageProps {
  onOpenAuth: (initialMode: 'login' | 'register') => void;
  onOpenPublicTechId: (username: string) => void;
  onExploreCategory: (categorySlug: string) => void;
  onOpenProjectHub: () => void;
  onSelectProject: (project: Project) => void;
}

const CORE_AREAS = [
  {
    key: 'cybersecurity',
    name: 'Cybersecurity',
    icon: Shield,
    summary: 'Investigue, analise e pratique segurança digital.',
  },
  {
    key: 'data-analytics',
    name: 'Data & Analytics',
    icon: BarChart3,
    summary: 'Trabalhe com dados e desenvolva análises.',
  },
  {
    key: 'frontend-development',
    name: 'Front-end',
    icon: Code2,
    summary: 'Crie interfaces e experiências digitais.',
  },
  {
    key: 'backend-development',
    name: 'Back-end',
    icon: Server,
    summary: 'Desenvolva APIs, aplicações, lógica de servidor e soluções com bancos de dados.',
  },
];

export function LandingPage({
  onOpenAuth,
  onOpenPublicTechId,
  onExploreCategory,
  onOpenProjectHub,
  onSelectProject,
}: LandingPageProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [featuredMembers, setFeaturedMembers] = useState<PublicTechProfile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      dataRepository.listProjects(false).catch(() => [] as Project[]),
      dataRepository.listCategories(false).catch(() => [] as Category[]),
      dataRepository.listPublicProfiles(false).catch(() => [] as PublicTechProfile[]),
    ])
      .then(([projs, cats, profs]) => {
        if (!active) return;
        setProjects(projs);
        setCategories(cats);
        setFeaturedMembers(profs.slice(0, 3));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const featuredProjects = projects.slice(0, 4);

  return (
    <div className="min-h-screen bg-[#08080A] text-white">
      {/* 1. Navegação Simplificada */}
      <header className="sticky top-0 z-40 bg-[#08080A]/90 backdrop-blur-md border-b border-[#222228]">
        <div className="max-w-7xl mx-auto h-16 px-4 sm:px-8 flex items-center justify-between gap-8">
          <a href="#inicio" className="whitespace-nowrap shrink-0">
            <FocusLogo symbolImageSrc="/assets/aistudio/focus_academy_simbolo_transparente_5da74f44.png" />
          </a>

          <nav
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#A1A1AA]"
            aria-label="Navegação principal"
          >
            <a href="#inicio" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Início
            </a>
            <a href="#como-funciona" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Como funciona
            </a>
            <a href="#projetos" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Projetos
            </a>
        
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FF5A1F] hover:bg-[#FF7340] text-black font-semibold text-xs transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              <span>Entrar</span>
            </button>
          </div>
        </div>
      </header>

      {/* 2. Hero — Seção Principal */}
      <section id="inicio" className="relative overflow-hidden border-b border-[#222228]">
        <img
          src="/src/assets/images/focus_landing_hero_1795621210602.jpg"
          alt="Ambiente minimalista Focus Comunidade"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#08080A] via-[#08080A]/85 to-[#08080A]/35" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#08080A] via-transparent to-transparent" />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-8 py-20 lg:py-28">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-2xl space-y-6"
          >

            <h1 className="text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold tracking-tight leading-[1.08]">
              Aprenda tecnologia criando projetos reais.
            </h1>

            <p className="text-base sm:text-lg text-[#D4D4D8] leading-relaxed max-w-xl">
              Escolha um desafio, desenvolva seu projeto e compartilhe o que você sabe fazer. Construa seu perfil técnico com experiências que mostram sua evolução.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={onOpenProjectHub}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg bg-[#FF5A1F] hover:bg-[#FF7340] text-black font-semibold text-sm transition-colors whitespace-nowrap"
              >
                <span>Explorar projetos</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById('como-funciona');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-lg bg-[#141418]/90 hover:bg-[#1E1E24] border border-[#2A2A32] text-white font-medium text-sm transition-colors whitespace-nowrap"
              >
                <span>Conhecer a comunidade</span>
              </button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 3 & 4. Seção Como Funciona (Hierarquia dos 4 Cards) */}
      <section id="como-funciona" className="max-w-7xl mx-auto px-4 sm:px-8 py-20 border-b border-[#222228]">
        <div className="max-w-2xl mb-12 space-y-2">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
            Como funciona?
          </h2>
          <p className="text-sm text-[#A1A1AA] leading-relaxed">
            Um espaço para aprender na prática, desenvolver projetos e acompanhar sua evolução.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {/* Card 01 */}
          <div className="bg-[#121215] border border-[#26262C] rounded-xl p-6 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-2xl font-mono font-bold text-[#FF5A1F]">01</span>
                <span className="text-xs font-mono uppercase tracking-wider text-[#71717A]">ESCOLHA</span>
              </div>
              <div className="space-y-2">
                <h3 className="text-lg font-semibold text-white">
                  Encontre um projeto para desenvolver
                </h3>
                <p className="text-xs sm:text-sm text-[#A1A1AA] leading-relaxed">
                  Explore desafios de diferentes áreas e escolha aquele que combina com seus interesses e seu nível de conhecimento.
                </p>
              </div>
            </div>
          </div>

          {/* Card 02 */}
          <div className="bg-[#121215] border border-[#26262C] rounded-xl p-6 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-2xl font-mono font-bold text-[#FF5A1F]">02</span>
                <span className="text-xs font-mono uppercase tracking-wider text-[#71717A]">DESENVOLVA</span>
              </div>
              <div className="space-y-2">
                <h3 className="text-lg font-semibold text-white">
                  Coloque seus conhecimentos em prática
                </h3>
                <p className="text-xs sm:text-sm text-[#A1A1AA] leading-relaxed">
                  Desenvolva o projeto usando as tecnologias que desejar e registre seu trabalho no GitHub.
                </p>
              </div>
            </div>
          </div>

          {/* Card 03 */}
          <div className="bg-[#121215] border border-[#26262C] rounded-xl p-6 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-2xl font-mono font-bold text-[#FF5A1F]">03</span>
                <span className="text-xs font-mono uppercase tracking-wider text-[#71717A]">COMPARTILHE</span>
              </div>
              <div className="space-y-2">
                <h3 className="text-lg font-semibold text-white">
                  Envie seu projeto para avaliação
                </h3>
                <p className="text-xs sm:text-sm text-[#A1A1AA] leading-relaxed">
                  Compartilhe seu repositório. A plataforma identifica as tecnologias utilizadas e permite avaliar sua entrega.
                </p>
              </div>
            </div>
          </div>

          {/* Card 04 */}
          <div className="bg-[#121215] border border-[#26262C] rounded-xl p-6 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-2xl font-mono font-bold text-[#FF5A1F]">04</span>
                <span className="text-xs font-mono uppercase tracking-wider text-[#71717A]">EVOLUA</span>
              </div>
              <div className="space-y-2">
                <h3 className="text-lg font-semibold text-white">
                  Construa seu perfil técnico
                </h3>
                <p className="text-xs sm:text-sm text-[#A1A1AA] leading-relaxed">
                  Acompanhe seus projetos, habilidades demonstradas e conquistas em um perfil que mostra sua evolução.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Áreas de Tecnologia */}
      <section id="areas" className="max-w-7xl mx-auto px-4 sm:px-8 py-20 border-b border-[#222228]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              Explore projetos
            </h2>
            <p className="text-sm text-[#A1A1AA] mt-2">
              Desafios práticos para desenvolver suas habilidades em tecnologia.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenProjectHub}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF5A1F] hover:text-[#FF7340] whitespace-nowrap uppercase tracking-wider"
          >
            <span>VER TODOS</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {CORE_AREAS.map((area) => {
            const Icon = area.icon;
            return (
              <div
                key={area.key}
                onClick={() => onExploreCategory(area.key)}
                className="bg-[#121215] border border-[#26262C] hover:border-[#3A3A44] rounded-xl p-8 flex flex-col justify-between gap-8 cursor-pointer transition-all group"
              >
                <div className="space-y-4">
                  <div className="w-10 h-10 rounded-lg bg-[#1A1A1F] border border-[#2A2A32] flex items-center justify-center text-[#FF5A1F]">
                    {Icon && <Icon className="w-5 h-5" />}
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-xl font-semibold text-white group-hover:text-[#FF5A1F] transition-colors">
                      {area.name}
                    </h3>
                    <p className="text-sm text-[#A1A1AA] leading-relaxed">
                      {area.summary}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs font-semibold text-[#FF5A1F]">
                  <span>Explorar projetos</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Public Tech ID Showcase */}
      {featuredMembers.length > 0 && (
        <section id="comunidade" className="max-w-7xl mx-auto px-4 sm:px-8 py-20 border-b border-[#222228]">
          <div className="mb-10">
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
              Tech IDs em destaque na comunidade
            </h2>
            <p className="text-sm text-[#A1A1AA] mt-2">
              Perfis públicos construídos a partir de projetos aprovados e competências verificadas.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-5">
            {featuredMembers.map((member) => {
              const initials = member.displayName
                .split(' ')
                .slice(0, 2)
                .map((s) => s[0]?.toUpperCase() || '')
                .join('');
              return (
                <div
                  key={member.uid}
                  className="bg-[#121215] border border-[#26262C] rounded-xl p-6 flex flex-col justify-between gap-5"
                >
                  <div className="space-y-3">
                    <div className="flex items-center gap-3.5">
                      {sanitizeSafeHttpsUrl(member.photoUrl, { allowRelativeAssets: true }) ? (
                        <img
                          src={sanitizeSafeHttpsUrl(member.photoUrl, { allowRelativeAssets: true })!}
                          alt={member.displayName}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-xl object-cover border border-[#26262C] shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-[#1A1A1F] border border-[#26262C] flex items-center justify-center text-sm font-semibold text-[#FF5A1F] shrink-0">
                          {initials}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {member.displayName}
                        </div>
                        <div className="text-xs font-mono text-[#A1A1AA] tabular-nums">
                          @{member.username} · Nv.{member.level} · {member.xp} XP
                        </div>
                      </div>
                    </div>
                    <p className="text-xs text-[#A1A1AA] leading-relaxed line-clamp-2">
                      {member.bio}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-[#26262C] flex items-center justify-between text-xs">
                    <span className="text-[#71717A] font-mono tabular-nums">
                      {member.completedProjectsCount} projetos aprovados
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenPublicTechId(member.username)}
                      className="inline-flex items-center gap-1.5 font-medium text-[#FF5A1F] hover:text-[#FF7340]"
                    >
                      <IdCard className="w-3.5 h-3.5" />
                      <span>Ver Tech ID</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 6. Chamada Final */}
      <section className="max-w-7xl mx-auto px-4 sm:px-8 py-20">
        <div className="bg-[#121215] border border-[#26262C] rounded-2xl p-8 sm:p-12 space-y-6">
          <div className="inline-flex items-center px-3.5 py-1 rounded-md bg-[#1F1410] border border-[#3A2218] text-xs font-mono text-[#FF5A1F] uppercase tracking-wider">
            FOCUS COMUNIDADE TECH
          </div>
          <div className="space-y-3 max-w-2xl">
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
              O que você consegue construir?
            </h2>
            <p className="text-base text-[#A1A1AA] leading-relaxed">
              Escolha uma área, encontre seu próximo desafio e transforme conhecimento em experiência.
            </p>
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg bg-[#FF5A1F] hover:bg-[#FF7340] text-black font-semibold text-sm transition-colors whitespace-nowrap"
            >
              <span>Fazer parte da comunidade</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#222228]">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#71717A]">
          <FocusLogo symbolImageSrc="/assets/aistudio/focus_academy_simbolo_transparente_5da74f44.png" />
          <p>© {new Date().getFullYear()} Focus Comunidade. Projetos práticos e evolução profissional.</p>
        </div>
      </footer>
    </div>
  );
}
