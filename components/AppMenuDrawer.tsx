import React from 'react';
import { User, Team } from '../types';
import {
  X,
  Settings,
  MessageSquarePlus,
  Info,
  Download,
  RefreshCw,
  Users,
  LogOut,
  Trophy,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import { useOverlayKeybindings } from '../hooks/useOverlayKeybindings';
import { ThemeToggle } from './ThemeToggle';

export interface AppMenuDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User;
  currentTeam?: Team | null;
  onOpenSettings: () => void;
  onOpenProfile?: () => void;
  onOpenIssues: () => void;
  onOpenChangelog: () => void;
  onExportICS: () => void;
  onRefreshData?: () => void;
  isRefreshing?: boolean;
  onLogoutTeam?: () => void;
  onLogoutUser: () => void;
}

export const AppMenuDrawer: React.FC<AppMenuDrawerProps> = ({
  isOpen,
  onClose,
  currentUser,
  currentTeam,
  onOpenSettings,
  onOpenProfile,
  onOpenIssues,
  onOpenChangelog,
  onExportICS,
  onRefreshData,
  isRefreshing = false,
  onLogoutTeam,
  onLogoutUser,
}) => {
  useOverlayKeybindings(isOpen, onClose);

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[60] animate-backdrop-in"
        onClick={onClose}
        data-testid="app-menu-backdrop"
      />

      {/* Drawer */}
      <div
        className="fixed inset-y-0 right-0 z-[70] w-full sm:w-[400px] glass-surface-elevated flex flex-col animate-drawer-in"
        data-testid="app-menu-drawer"
      >
        {/* User Card Header */}
        <div className="p-6 pt-[calc(env(safe-area-inset-top,0px)+24px)] bg-gradient-to-br from-blue-700 to-indigo-800 text-white flex-shrink-0 relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-[calc(env(safe-area-inset-top,0px)+16px)] right-4 min-w-[40px] min-h-[40px] flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 rounded-full transition-colors cursor-pointer"
            data-testid="app-menu-close"
            title="Zavřít menu"
          >
            <X size={20} />
          </button>

          <div className="flex items-center gap-3.5 mt-2">
            {currentUser.photoUrl ? (
              <img
                src={currentUser.photoUrl}
                alt={currentUser.name}
                className="w-14 h-14 rounded-full object-cover border-2 border-white/40 shadow-sm"
              />
            ) : (
              <div className="w-14 h-14 rounded-full bg-white/20 text-white font-bold text-xl flex items-center justify-center border-2 border-white/40 shadow-sm">
                {currentUser.name.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <h3
                className="font-bold text-lg leading-tight truncate text-white"
                data-testid="menu-user-name"
              >
                {currentUser.name}
              </h3>
              {currentTeam && (
                <div className="flex items-center gap-1.5 text-xs text-blue-200 mt-0.5 truncate">
                  <Trophy size={13} className="shrink-0" />
                  <span>
                    Tým: <strong className="text-white font-semibold">{currentTeam.name}</strong>
                  </span>
                </div>
              )}
              {currentUser.hasMultisportCard && (
                <span className="inline-block mt-1 text-[11px] bg-purple-500/30 text-purple-200 px-2 py-0.5 rounded-full border border-purple-400/30">
                  🎫 MultiSport karta
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Menu Items List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-6 custom-scrollbar">
          {/* Theme Switcher */}
          <div>
            <p className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider px-1 mb-2">
              Vzhled aplikace
            </p>
            <ThemeToggle variant="full" />
          </div>

          {/* Group: Správa & Nástroje */}
          <div>
            <p className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider px-3 mb-1.5">
              Správa & Nástroje
            </p>
            <div className="space-y-1">
              {onOpenProfile && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenProfile();
                  }}
                  className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-slate-900/5 dark:hover:bg-white/5 transition-colors text-left group cursor-pointer"
                  data-testid="menu-item-profile"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-300 group-hover:bg-amber-100 dark:group-hover:bg-amber-900/60 transition-colors">
                      <Sparkles size={18} />
                    </div>
                    <div>
                      <div className="font-semibold text-slate-800 dark:text-slate-100 text-sm">
                        Hráčská karta & Profil
                      </div>
                      <div className="text-xs text-slate-400 dark:text-slate-500">
                        Statistiky, level, odznaky a pozice
                      </div>
                    </div>
                  </div>
                  <ChevronRight
                    size={16}
                    className="text-slate-300 dark:text-slate-600 group-hover:text-slate-500"
                  />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-slate-900/5 dark:hover:bg-white/5 transition-colors text-left group cursor-pointer"
                data-testid="menu-item-settings"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300 group-hover:bg-blue-100 dark:group-hover:bg-blue-900/60 transition-colors">
                    <Settings size={18} />
                  </div>
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100 text-sm">
                      Nastavení a profil
                    </div>
                    <div className="text-xs text-slate-400 dark:text-slate-500">
                      Účet, platby, sporty, heslo
                    </div>
                  </div>
                </div>
                <ChevronRight
                  size={16}
                  className="text-slate-300 dark:text-slate-600 group-hover:text-slate-500"
                />
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenIssues();
                }}
                className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-slate-900/5 dark:hover:bg-white/5 transition-colors text-left group cursor-pointer"
                data-testid="menu-item-issues"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-300 group-hover:bg-purple-100 dark:group-hover:bg-purple-900/60 transition-colors">
                    <MessageSquarePlus size={18} />
                  </div>
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100 text-sm">
                      Náměty a chyby
                    </div>
                    <div className="text-xs text-slate-400 dark:text-slate-500">
                      Návrhy vylepšení a hlášení chyb
                    </div>
                  </div>
                </div>
                <ChevronRight
                  size={16}
                  className="text-slate-300 dark:text-slate-600 group-hover:text-slate-500"
                />
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenChangelog();
                }}
                className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-slate-900/5 dark:hover:bg-white/5 transition-colors text-left group cursor-pointer"
                data-testid="menu-item-changelog"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-300 group-hover:bg-amber-100 dark:group-hover:bg-amber-900/60 transition-colors">
                    <Info size={18} />
                  </div>
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100 text-sm">
                      Seznam změn
                    </div>
                    <div className="text-xs text-slate-400 dark:text-slate-500">
                      Novinky v aplikaci a verze
                    </div>
                  </div>
                </div>
                <ChevronRight
                  size={16}
                  className="text-slate-300 dark:text-slate-600 group-hover:text-slate-500"
                />
              </button>
            </div>
          </div>

          {/* Group: Data & Export */}
          <div>
            <p className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider px-3 mb-1.5">
              Data & Export
            </p>
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onExportICS();
                }}
                className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-slate-900/5 dark:hover:bg-white/5 transition-colors text-left group cursor-pointer"
                data-testid="menu-item-export"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-300 group-hover:bg-emerald-100 dark:group-hover:bg-emerald-900/60 transition-colors">
                    <Download size={18} />
                  </div>
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100 text-sm">
                      Export do kalendáře
                    </div>
                    <div className="text-xs text-slate-400 dark:text-slate-500">
                      Stáhnout události jako .ics soubor
                    </div>
                  </div>
                </div>
                <ChevronRight
                  size={16}
                  className="text-slate-300 dark:text-slate-600 group-hover:text-slate-500"
                />
              </button>

              {onRefreshData && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRefreshData();
                  }}
                  className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-slate-900/5 dark:hover:bg-white/5 transition-colors text-left group cursor-pointer"
                  data-testid="menu-item-refresh"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-xl bg-cyan-50 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-300 group-hover:bg-cyan-100 dark:group-hover:bg-cyan-900/60 transition-colors">
                      <RefreshCw
                        size={18}
                        className={`transition-transform ${isRefreshing ? 'animate-spin' : ''}`}
                      />
                    </div>
                    <div>
                      <div className="font-semibold text-slate-800 dark:text-slate-100 text-sm">
                        Obnovit data
                      </div>
                      <div className="text-xs text-slate-400 dark:text-slate-500">
                        Aktualizovat ze serveru
                      </div>
                    </div>
                  </div>
                  <ChevronRight
                    size={16}
                    className="text-slate-300 dark:text-slate-600 group-hover:text-slate-500"
                  />
                </button>
              )}
            </div>
          </div>

          {/* Group: Účet & Tým */}
          <div>
            <p className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider px-3 mb-1.5">
              Účet & Tým
            </p>
            <div className="space-y-1">
              {onLogoutTeam && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onLogoutTeam();
                  }}
                  className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-slate-900/5 dark:hover:bg-white/5 transition-colors text-left group cursor-pointer"
                  data-testid="menu-item-change-team"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 group-hover:bg-indigo-100 dark:group-hover:bg-indigo-900/60 transition-colors">
                      <Users size={18} />
                    </div>
                    <div>
                      <div className="font-semibold text-slate-800 dark:text-slate-100 text-sm">
                        Změnit tým
                      </div>
                      <div className="text-xs text-slate-400 dark:text-slate-500">
                        Přepnout do jiného týmu
                      </div>
                    </div>
                  </div>
                  <ChevronRight
                    size={16}
                    className="text-slate-300 dark:text-slate-600 group-hover:text-slate-500"
                  />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLogoutUser();
                }}
                className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-red-50/70 dark:hover:bg-red-950/40 transition-colors text-left group cursor-pointer"
                data-testid="menu-item-logout"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-red-50 dark:bg-red-950/60 text-red-500 dark:text-red-400 group-hover:bg-red-100 dark:group-hover:bg-red-900/60 transition-colors">
                    <LogOut size={18} />
                  </div>
                  <div>
                    <div className="font-semibold text-red-600 dark:text-red-400 text-sm">
                      Odhlásit hráče
                    </div>
                    <div className="text-xs text-slate-400 dark:text-slate-500">
                      Odhlásit z profilu {currentUser.name}
                    </div>
                  </div>
                </div>
                <ChevronRight
                  size={16}
                  className="text-slate-300 dark:text-slate-600 group-hover:text-red-400"
                />
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 pb-[calc(env(safe-area-inset-bottom,0px)+16px)] border-t border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-slate-900/60 text-center text-xs text-slate-400 dark:text-slate-500 flex items-center justify-between">
          <span>Sport Plánovač</span>
          <span className="font-mono text-[11px]">v1.16.0</span>
        </div>
      </div>
    </>
  );
};
