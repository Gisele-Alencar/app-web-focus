import React, { useState } from 'react';
import {
  FileSearch,
  FolderKanban,
  GitCommitHorizontal,
  GitPullRequest,
  IdCard,
  LayoutDashboard,
  LogOut,
  Menu,
  Shield,
  Trophy,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { sanitizeSafeHttpsUrl } from '../lib/security';
import { getLevelProgress } from '../types/domain';

import { FocusLogo } from './FocusLogo';

export type AppRoute =
  | 'dashboard'
  | 'projects'
  | 'project-details'
  | 'submissions'
  | 'analyzer'
  | 'tech-id'
  | 'journey'
  | 'gamification'
  | 'admin';

interface NavItem {
  id: AppRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'projects', label: 'Hub', icon: FolderKanban },
  { id: 'submissions', label: 'Submissões', icon: GitPullRequest },
  { id: 'analyzer', label: 'Tech Analyzer', icon: FileSearch },
  { id: 'tech-id', label: 'Tech ID', icon: IdCard },
  { id: 'journey', label: 'Minha Jornada', icon: GitCommitHorizontal },
  { id: 'gamification', label: 'Conquistas', icon: Trophy },
  { id: 'admin', label: 'Painel Admin', icon: Shield, adminOnly: true },
];

const ROUTE_TITLES: Record<AppRoute, string> = {
  dashboard: 'Dashboard',
  projects: 'Hub de Projetos',
  'project-details': 'Detalhes do Projeto',
  submissions: 'Submissões',
  analyzer: 'Tech Analyzer',
  'tech-id': 'Tech ID',
  journey: 'Minha Jornada',
  gamification: 'Conquistas e Ranking',
  admin: 'Painel Administrativo',
};

interface AppShellProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}

export function AppShell({ activeRoute, onNavigate, headerAction, children }: AppShellProps) {
  const { profile, isAdmin, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);
  const levelInfo = getLevelProgress(profile?.xp || 0);
  const initials = (profile?.displayName || 'FC')
    .split(' ')
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() || '')
    .join('');

  const handleSelectRoute = (route: AppRoute) => {
    onNavigate(route);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#08080A] text-white flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-[#0D0D10] border-r border-[#24242A]">
        <div className="h-16 px-5 flex items-center border-b border-[#24242A] shrink-0">
          <FocusLogo />
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Navegação principal">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const isActive =
              activeRoute === item.id ||
              (item.id === 'projects' && activeRoute === 'project-details');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectRoute(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#1A1A20] text-white border border-[#2F2F38]'
                    : 'text-[#A1A1AA] hover:text-white hover:bg-[#141418] border border-transparent'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#FF5A1F]' : 'text-[#71717A]'}`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* User Summary Footer */}
        <div className="p-4 border-t border-[#26262C] space-y-3">
          <div className="flex items-center gap-3">
            {sanitizeSafeHttpsUrl(profile?.photoUrl, { allowRelativeAssets: true }) ? (
              <img
                src={sanitizeSafeHttpsUrl(profile?.photoUrl, { allowRelativeAssets: true })!}
                alt={profile?.displayName || 'Membro'}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover border border-[#26262C] shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-[#1A1A1F] border border-[#26262C] flex items-center justify-center text-xs font-semibold text-[#FF5A1F] shrink-0">
                {initials}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-white truncate">{profile?.displayName}</div>
              <div className="text-xs text-[#A1A1AA] font-mono tabular-nums truncate">
                Nível {levelInfo.level} · {levelInfo.currentXp} XP
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void logout()}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#141418] hover:bg-[#1C1C22] border border-[#26262C] text-xs font-medium text-[#D4D4D8] hover:text-white transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span>Encerrar sessão</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] bg-[#0D0D10] border-r border-[#24242A] flex flex-col h-full z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-[#24242A]">
              <FocusLogo />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-[#A1A1AA] hover:text-white"
              >
                <X className="w-4 h-4" />
                <span>Fechar</span>
              </button>
            </div>

            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const isActive =
                  activeRoute === item.id ||
                  (item.id === 'projects' && activeRoute === 'project-details');
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectRoute(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#1A1A1F] text-white border border-[#2F2F38]'
                        : 'text-[#A1A1AA] hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#FF5A1F]' : 'text-[#71717A]'}`}
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="p-4 border-t border-[#26262C]">
              <button
                type="button"
                onClick={() => void logout()}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-[#141418] border border-[#26262C] text-xs font-medium text-[#D4D4D8]"
              >
                <LogOut className="w-4 h-4" />
                <span>Encerrar sessão</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="h-16 sticky top-0 z-30 bg-[#09090B]/95 backdrop-blur-sm border-b border-[#26262C] px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-[#121215] border border-[#26262C] text-xs font-medium text-white shrink-0"
            >
              <Menu className="w-4 h-4" />
              <span>Menu</span>
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#71717A] hidden sm:inline whitespace-nowrap">Focus</span>
              <span className="text-[#52525B] hidden sm:inline">/</span>
              <span className="font-medium text-white truncate">{ROUTE_TITLES[activeRoute]}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">{headerAction}</div>
        </header>

        <main className="flex-1 w-full max-w-[1600px] mx-auto px-4 sm:px-8 xl:px-12 py-8">{children}</main>
      </div>
    </div>
  );
}
