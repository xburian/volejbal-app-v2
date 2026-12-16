import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { User, SportEvent, PLAYER_POSITIONS, PlayerPosition } from '../../types';
import { computePlayerGamification } from '../../services/gamificationEngine';
import { PlayerHeroCard } from './PlayerHeroCard';
import { PlayerRadarChart } from './PlayerRadarChart';
import { PlayerQuestsCard } from './PlayerQuestsCard';
import { PlayerBadgesShowcase } from './PlayerBadgesShowcase';
import { Settings, X, Save, Sparkles, Loader2 } from 'lucide-react';
import { useOverlayKeybindings } from '../../hooks/useOverlayKeybindings';

interface PlayerDashboardProps {
  currentUser: User;
  events: SportEvent[];
  allUsers?: User[];
  onOpenSettings: () => void;
  onUpdateUser?: (updated: Partial<User>) => Promise<void>;
  onClose?: () => void;
}

export const PlayerDashboard: React.FC<PlayerDashboardProps> = ({
  currentUser,
  events,
  allUsers = [],
  onOpenSettings,
  onUpdateUser,
  onClose,
}) => {
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [selectedPosition, setSelectedPosition] = useState<PlayerPosition>(
    currentUser.preferredPosition || 'allrounder'
  );
  const [mottoText, setMottoText] = useState(currentUser.playerMotto || '');
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const mottoInputRef = useRef<HTMLInputElement>(null);

  useOverlayKeybindings(isEditingProfile, () => setIsEditingProfile(false));

  useEffect(() => {
    if (isEditingProfile) {
      setSelectedPosition(currentUser.preferredPosition || 'allrounder');
      setMottoText(currentUser.playerMotto || '');
      setSaveError(null);
      const timer = setTimeout(() => {
        mottoInputRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isEditingProfile, currentUser.preferredPosition, currentUser.playerMotto]);

  const allUserIds = useMemo(() => allUsers.map(u => u.id), [allUsers]);
  const gamification = useMemo(() => {
    return computePlayerGamification(events, currentUser.id, currentUser, allUserIds);
  }, [events, currentUser, allUserIds]);

  const handleSaveProfile = async () => {
    if (!onUpdateUser) return;
    try {
      setIsSaving(true);
      setSaveError(null);
      await onUpdateUser({
        preferredPosition: selectedPosition,
        playerMotto: mottoText.trim() || undefined,
      });
      setIsEditingProfile(false);
    } catch (err: any) {
      console.error('Failed to update user profile:', err);
      setSaveError(err?.message || 'Nepodařilo se uložit profil. Zkuste to prosím znovu.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div data-testid="player-dashboard" className="space-y-6 pb-20 max-w-5xl mx-auto">
      {/* Top Header with Quick Settings Link */}
      <div className="flex items-center justify-between">
        <div className="hidden md:block">
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-100 tracking-tight">
            Můj hráčský profil
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Tvoje statistiky, herní karta a postup v partě
          </p>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="hidden md:flex min-w-[36px] min-h-[36px] items-center justify-center p-1.5 rounded-xl glass-pill-control text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white text-xs active:scale-95 transition-all cursor-pointer"
              title="Zavřít profil"
              data-testid="player-dashboard-close"
            >
              <X size={16} />
            </button>
          )}
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex items-center gap-1.5 px-3.5 py-2 min-h-[36px] rounded-xl glass-pill-control text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white font-semibold text-xs active:scale-95 transition-all cursor-pointer"
            title="Nastavení účtu a aplikace"
          >
            <Settings size={15} />
            <span>Nastavení</span>
          </button>
        </div>
      </div>

      {/* 1. FUT/RPG Hero Card */}
      <PlayerHeroCard
        currentUser={currentUser}
        gamification={gamification}
        onEditProfile={() => setIsEditingProfile(true)}
      />

      {/* 2. Grid: Radar Chart + Quests */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: 5-Attribute Radar Chart */}
        <div className="lg:col-span-6 glass-surface rounded-3xl p-5 flex flex-col items-center">
          <div className="w-full flex items-center justify-between mb-2">
            <div>
              <h3 className="font-extrabold text-slate-800 dark:text-slate-100 text-base flex items-center gap-2">
                <Sparkles size={18} className="text-blue-600 dark:text-blue-400" />
                Herní atributy
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Soukromá analýza výkonnosti (škála 50–99)
              </p>
            </div>
          </div>

          <div className="my-auto py-2">
            <PlayerRadarChart attributes={gamification.attributes} size={280} />
          </div>
        </div>

        {/* Right: Active Quests */}
        <div className="lg:col-span-6 flex flex-col">
          <PlayerQuestsCard quests={gamification.activeQuests} />
        </div>
      </div>

      {/* 3. Badges Showcase (Síň slávy) */}
      <PlayerBadgesShowcase userBadges={[]} />

      {/* Profile Edit Modal / Bottom Sheet rendered via Portal directly to body */}
      {isEditingProfile &&
        (typeof document !== 'undefined'
          ? createPortal(
              <div
                data-testid="profile-edit-modal-backdrop"
                className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
                onClick={e => {
                  if (e.target === e.currentTarget) setIsEditingProfile(false);
                }}
              >
                <div
                  data-testid="profile-edit-modal"
                  className="glass-surface-elevated w-full sm:max-w-md rounded-t-[32px] sm:rounded-3xl p-6 max-h-[90dvh] overflow-y-auto animate-slide-in-up sm:animate-scale-up pb-[calc(env(safe-area-inset-bottom,0px)+24px)] sm:pb-6"
                >
                  {/* Mobile drag handle */}
                  <div className="w-12 h-1.5 bg-slate-300 dark:bg-slate-600 rounded-full mx-auto mb-4 sm:hidden shrink-0" />

                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-black text-lg text-slate-800 dark:text-slate-100">
                      Upravit hráčskou identitu
                    </h3>
                    <button
                      type="button"
                      data-testid="close-profile-modal-btn"
                      onClick={() => setIsEditingProfile(false)}
                      className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center cursor-pointer active:bg-slate-100 dark:active:bg-slate-800 transition-colors"
                      aria-label="Zavřít"
                    >
                      <X size={20} />
                    </button>
                  </div>

                  {saveError && (
                    <div className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-700/50 text-xs text-red-700 dark:text-red-300 font-medium">
                      {saveError}
                    </div>
                  )}

                  {/* 1. Motto Input */}
                  <div className="mb-5">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                      Osobní volejbalové motto
                    </label>
                    <input
                      ref={mottoInputRef}
                      type="text"
                      data-testid="player-motto-input"
                      value={mottoText}
                      onChange={e => setMottoText(e.target.value)}
                      maxLength={60}
                      placeholder="např. Příjem je základ všeho! 🏐"
                      className="w-full px-3.5 py-3 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 text-base md:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      autoFocus
                    />
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 block text-right">
                      {mottoText.length} / 60 znaků
                    </span>
                  </div>

                  {/* 2. Position Picker */}
                  <div className="mb-6">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                      Preferovaná herní pozice
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {PLAYER_POSITIONS.map(pos => {
                        const isSelected = selectedPosition === pos.type;
                        return (
                          <button
                            key={pos.type}
                            type="button"
                            onClick={() => setSelectedPosition(pos.type)}
                            className={`flex items-center gap-2 p-2.5 rounded-xl border text-left text-xs font-bold transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-blue-50 dark:bg-blue-950/70 border-blue-500 text-blue-700 dark:text-blue-200 shadow-xs'
                                : 'bg-slate-50/80 dark:bg-slate-800/70 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <span className="text-base">{pos.icon}</span>
                            <div className="min-w-0 flex-1">
                              <div className="truncate">{pos.label}</div>
                              <div className="text-[10px] text-slate-400 dark:text-slate-500 font-mono font-normal">
                                {pos.shortLabel}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200/70 dark:border-white/10 sm:border-0 sm:pt-0">
                    <button
                      type="button"
                      onClick={() => setIsEditingProfile(false)}
                      className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-all cursor-pointer flex items-center justify-center"
                    >
                      Zrušit
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveProfile}
                      disabled={isSaving}
                      className="min-h-[44px] flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl glass-btn-primary text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {isSaving ? (
                        <>
                          <Loader2 size={16} className="animate-spin" />
                          <span>Ukládám...</span>
                        </>
                      ) : (
                        <>
                          <Save size={16} />
                          <span>Uložit profil</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>,
              document.body
            )
          : null)}
    </div>
  );
};
