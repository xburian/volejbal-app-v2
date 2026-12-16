import React from 'react';
import { Trophy, ArrowLeft, RefreshCw } from 'lucide-react';
import { MobileView } from './MobileBottomNav';
import { User, SportEvent, Team } from '../types';

interface MobileHeaderProps {
  mobileView: MobileView;
  currentUser: User;
  selectedEvent: SportEvent | undefined;
  currentTeam?: Team | null;
  onBack: () => void;
  onLogout: () => void;
  onLogoutTeam?: () => void;
  onRefresh?: () => void;
  onOpenMenu?: () => void;
  isRefreshing?: boolean;
}

export const MobileHeader: React.FC<MobileHeaderProps> = ({
  mobileView,
  currentUser,
  selectedEvent,
  currentTeam,
  onBack,
  onLogout: _onLogout,
  onLogoutTeam: _onLogoutTeam,
  onRefresh,
  onOpenMenu,
  isRefreshing = false,
}) => {
  const renderAvatarButton = () =>
    onOpenMenu ? (
      <button
        type="button"
        data-testid="mobile-user-menu"
        onClick={onOpenMenu}
        className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full ring-2 ring-blue-500/25 dark:ring-white/20 hover:ring-blue-500/60 dark:hover:ring-white/40 active:scale-95 transition-all focus:outline-none shrink-0 cursor-pointer"
        title="Menu profilu a týmu"
        aria-label="Menu profilu a týmu"
      >
        {currentUser.photoUrl ? (
          <img
            src={currentUser.photoUrl}
            alt={currentUser.name}
            className="w-8 h-8 rounded-full object-cover shadow-sm"
          />
        ) : (
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-bold text-xs flex items-center justify-center shadow-sm">
            {currentUser.name.charAt(0).toUpperCase()}
          </div>
        )}
      </button>
    ) : currentUser.photoUrl ? (
      <img
        src={currentUser.photoUrl}
        alt={currentUser.name}
        className="w-8 h-8 rounded-full object-cover ring-2 ring-blue-500/25 dark:ring-white/20 shrink-0"
      />
    ) : null;

  return (
    <header className="sticky top-0 z-30 shrink-0 glass-chrome border-b text-slate-900 dark:text-slate-100 pt-[env(safe-area-inset-top,0px)]">
      <div className="h-[56px] px-4 flex items-center justify-between gap-2">
        {mobileView === 'detail' && selectedEvent ? (
          <>
            <button
              type="button"
              data-testid="mobile-back"
              onClick={onBack}
              className="min-w-[44px] min-h-[44px] flex items-center gap-1.5 text-blue-600 dark:text-blue-400 hover:bg-slate-900/5 dark:hover:bg-white/10 px-2.5 py-2 rounded-2xl active:scale-95 transition-all shrink-0 cursor-pointer"
            >
              <ArrowLeft size={18} />
              <span className="text-sm font-semibold">Zpět</span>
            </button>
            <span data-testid="mobile-title" className="font-bold text-sm sm:text-base truncate flex-1 text-center px-2">
              {selectedEvent.title}
            </span>
            <div className="min-w-[44px] shrink-0 flex justify-end">
              {onRefresh && (
                <button
                  type="button"
                  data-testid="mobile-refresh-detail"
                  onClick={onRefresh}
                  className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-2xl glass-pill-control hover:bg-white/80 dark:hover:bg-slate-800/80 active:scale-95 transition-all flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
                  title="Obnovit data"
                  aria-label="Obnovit data"
                >
                  <RefreshCw size={18} className={isRefreshing ? 'animate-spin text-blue-600 dark:text-cyan-400' : ''} />
                </button>
              )}
            </div>
          </>
        ) : mobileView === 'changelog' ? (
          <>
            <button
              type="button"
              data-testid="mobile-back"
              onClick={onBack}
              className="min-w-[44px] min-h-[44px] flex items-center gap-1.5 text-blue-600 dark:text-blue-400 hover:bg-slate-900/5 dark:hover:bg-white/10 px-2.5 py-2 rounded-2xl active:scale-95 transition-all shrink-0 cursor-pointer"
            >
              <ArrowLeft size={18} />
              <span className="text-sm font-semibold">Zpět</span>
            </button>
            <span data-testid="mobile-title" className="font-bold text-sm sm:text-base truncate flex-1 text-center px-2">
              Seznam změn
            </span>
            <div className="min-w-[44px] shrink-0 flex justify-end">
              {renderAvatarButton()}
            </div>
          </>
        ) : mobileView === 'stats' || mobileView === 'profile' ? (
          <>
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm shrink-0">
                <Trophy size={16} className="text-amber-300" />
              </div>
              <span data-testid="mobile-title" className="font-extrabold text-base tracking-tight truncate">
                {mobileView === 'stats' ? 'Statistiky' : 'Můj profil'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {renderAvatarButton()}
              {onRefresh && (
                <button
                  type="button"
                  data-testid="mobile-refresh"
                  onClick={onRefresh}
                  className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-2xl glass-pill-control hover:bg-white/80 dark:hover:bg-slate-800/80 active:scale-95 transition-all flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
                  title="Obnovit data"
                  aria-label="Obnovit data"
                >
                  <RefreshCw size={18} className={`transition-transform ${isRefreshing ? 'animate-spin text-blue-600 dark:text-cyan-400' : ''}`} />
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            {/* Calendar View Header: Team/App info */}
            <div className="flex items-center gap-2.5 min-w-0 flex-1 mr-2">
              <div className="w-9 h-9 bg-gradient-to-br from-blue-600 to-indigo-600 rounded-xl shrink-0 flex items-center justify-center shadow-sm border border-white/25">
                <Trophy size={18} className="text-amber-300 shrink-0" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-extrabold text-sm sm:text-base leading-tight truncate text-slate-900 dark:text-white">
                  Sport Plánovač
                </div>
                {currentTeam ? (
                  <div className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 truncate flex items-center gap-1 mt-0.5">
                    <span className="glass-pill-control px-1.5 py-0.2 rounded-md">
                      Tým: {currentTeam.name}
                    </span>
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Vítejte</div>
                )}
              </div>
            </div>

            {/* Calendar View Actions */}
            <div className="flex items-center gap-1.5 shrink-0">
              {renderAvatarButton()}

              {onRefresh && (
                <button
                  type="button"
                  data-testid="mobile-refresh"
                  onClick={onRefresh}
                  className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-2xl glass-pill-control hover:bg-white/80 dark:hover:bg-slate-800/80 active:scale-95 transition-all flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
                  title="Obnovit data"
                  aria-label="Obnovit data"
                >
                  <RefreshCw size={18} className={`transition-transform ${isRefreshing ? 'animate-spin text-blue-600 dark:text-cyan-400' : ''}`} />
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </header>
  );
};
