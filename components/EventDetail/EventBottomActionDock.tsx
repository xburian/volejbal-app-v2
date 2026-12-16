import React from 'react';
import { QrCode, Loader2 } from 'lucide-react';

export interface EventBottomActionDockProps {
  isCurrentUserJoined: boolean;
  isWaitlisted: boolean;
  isAtCapacity: boolean;
  countJoined: number;
  maxPlayers: number;
  costPerPerson: number;
  hasPaid: boolean;
  isSaving?: boolean;
  onJoinOrWaitlist: () => void;
  onDecline: () => void;
  onGoToPayment: () => void;
}

export const EventBottomActionDock: React.FC<EventBottomActionDockProps> = ({
  isCurrentUserJoined,
  isWaitlisted,
  isAtCapacity,
  countJoined,
  maxPlayers,
  costPerPerson,
  hasPaid,
  isSaving = false,
  onJoinOrWaitlist,
  onDecline,
  onGoToPayment,
}) => {
  const isRegistered = isCurrentUserJoined || isWaitlisted;

  return (
    <div
      data-testid="event-bottom-action-dock"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 px-3 pt-2 pb-[calc(env(safe-area-inset-bottom,0px)+12px)] pointer-events-none transition-all"
    >
      <div className="max-w-md mx-auto glass-chrome border rounded-3xl p-2 pointer-events-auto">
        {!isRegistered ? (
          !isAtCapacity ? (
            <button
              type="button"
              data-testid="action-dock-join"
              onClick={onJoinOrWaitlist}
              disabled={isSaving}
              className="w-full glass-btn-primary h-12 rounded-2xl font-bold flex items-center justify-between px-4 sm:px-5 disabled:opacity-50 cursor-pointer"
            >
              <span className="flex items-center gap-2 whitespace-nowrap">
                {isSaving ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    <span>Ukládání...</span>
                  </>
                ) : (
                  <span>🏐 Jdu hrát</span>
                )}
              </span>
              <span className="bg-white/20 px-2.5 py-0.5 rounded-full text-xs font-semibold backdrop-blur-xs whitespace-nowrap">
                {countJoined}/{maxPlayers} hráčů
              </span>
            </button>
          ) : (
            <button
              type="button"
              data-testid="action-dock-join"
              onClick={onJoinOrWaitlist}
              disabled={isSaving}
              className="w-full bg-gradient-to-r from-amber-500 to-amber-600 text-white h-12 rounded-2xl font-bold flex items-center justify-between px-4 sm:px-5 active:scale-[0.98] shadow-md shadow-amber-500/25 disabled:opacity-50 transition-all cursor-pointer"
            >
              <span className="flex items-center gap-2 whitespace-nowrap">
                {isSaving ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    <span>Ukládání...</span>
                  </>
                ) : (
                  <span>⏳ Na čekací listinu</span>
                )}
              </span>
              <span className="bg-black/20 px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap">
                {countJoined}/{maxPlayers} plno
              </span>
            </button>
          )
        ) : (
          <div className="flex items-center gap-2 w-full">
            {/* Status card */}
            <div className="bg-emerald-50/90 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-700/50 rounded-2xl px-2.5 h-11 flex items-center justify-between gap-1.5 flex-1 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 animate-pulse ${
                    isWaitlisted
                      ? 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.6)]'
                      : 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]'
                  }`}
                />
                <span
                  className={`text-xs font-bold whitespace-nowrap ${
                    isWaitlisted
                      ? 'text-amber-800 dark:text-amber-200'
                      : 'text-emerald-800 dark:text-emerald-200'
                  }`}
                >
                  {isWaitlisted ? 'Na čekačce' : '✓ Jdeš hrát'}
                </span>
              </div>
              <button
                type="button"
                data-testid="action-dock-decline"
                onClick={onDecline}
                disabled={isSaving}
                className="min-h-[34px] text-xs font-semibold text-rose-600 dark:text-rose-300 hover:text-rose-700 bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/60 border border-rose-200 dark:border-rose-800/60 px-2.5 py-1 rounded-xl transition-colors shrink-0 disabled:opacity-50 cursor-pointer shadow-2xs whitespace-nowrap"
              >
                Odhlásit
              </button>
            </div>

            {/* Payment button */}
            <button
              type="button"
              data-testid="action-dock-pay"
              onClick={onGoToPayment}
              className={`h-11 px-3.5 rounded-2xl font-bold flex items-center gap-1.5 shrink-0 transition-all active:scale-[0.98] cursor-pointer ${
                hasPaid
                  ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700/60'
                  : 'glass-btn-primary'
              }`}
            >
              <QrCode size={17} className={hasPaid ? 'text-emerald-700 dark:text-emerald-300' : 'text-white'} />
              <span className="text-xs font-bold whitespace-nowrap">
                {hasPaid ? 'Zaplaceno ✓' : `Zaplatit ${costPerPerson} Kč`}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
