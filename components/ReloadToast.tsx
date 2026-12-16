import React from 'react';
import { Loader2, Check } from 'lucide-react';

export type ReloadToastStatus = 'idle' | 'loading' | 'success';

export interface ReloadToastProps {
  status: ReloadToastStatus;
  loadingMessage?: string;
  successMessage?: string;
}

export const ReloadToast: React.FC<ReloadToastProps> = ({
  status,
  loadingMessage = 'Aktualizace dat…',
  successMessage = 'Data byla úspěšně aktualizována',
}) => {
  if (status === 'idle') return null;

  const isLoading = status === 'loading';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed top-[calc(env(safe-area-inset-top,0px)+12px)] left-1/2 -translate-x-1/2 z-[80] flex items-center gap-2.5 text-xs px-4 py-2 rounded-full glass-chrome border pointer-events-none transition-all duration-300 animate-fade-in whitespace-nowrap ${
        isLoading
          ? 'text-slate-900 dark:text-slate-100'
          : 'text-emerald-800 dark:text-emerald-200 border-emerald-500/35'
      }`}
      data-testid={isLoading ? 'background-refresh-indicator' : 'refresh-success-indicator'}
    >
      {isLoading ? (
        <>
          <Loader2 className="animate-spin text-blue-600 dark:text-cyan-400 shrink-0" size={14} />
          <span className="font-semibold">{loadingMessage}</span>
        </>
      ) : (
        <>
          <div className="bg-emerald-500 text-white rounded-full p-0.5 shrink-0 shadow-xs">
            <Check size={11} strokeWidth={3} />
          </div>
          <span className="font-semibold">{successMessage}</span>
        </>
      )}
    </div>
  );
};
