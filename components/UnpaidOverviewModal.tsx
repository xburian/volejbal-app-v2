import React, { useMemo, useState } from 'react';
import { SportEvent, User, SportConfig, BankAccount } from '../types';
import { computeTeamUnpaidSummary, TeamUnpaidPlayerSummary } from '../utils/debt';
import { X, Wallet, CheckCheck, Copy, Check, Loader2, Calendar } from 'lucide-react';
import { format } from 'date-fns';
import { cs } from 'date-fns/locale';

interface UnpaidOverviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  events: SportEvent[];
  allUsers: User[];
  sportConfigs: SportConfig[];
  bankAccounts?: BankAccount[];
  onMarkUserEventsPaid: (userId: string, eventIds: string[]) => Promise<void>;
  onSelectEvent?: (eventId: string, initialTab?: 'roster' | 'game' | 'payment') => void;
}

export const UnpaidOverviewModal: React.FC<UnpaidOverviewModalProps> = ({
  isOpen,
  onClose,
  events,
  allUsers,
  sportConfigs,
  bankAccounts = [],
  onMarkUserEventsPaid,
  onSelectEvent,
}) => {
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [copiedUserId, setCopiedUserId] = useState<string | null>(null);

  const summaries = useMemo(
    () => computeTeamUnpaidSummary(events, allUsers, sportConfigs),
    [events, allUsers, sportConfigs],
  );

  if (!isOpen) return null;

  const totalTeamOwed = summaries.reduce((sum, s) => sum + s.totalAmount, 0);

  const handleMarkPlayerPaid = async (player: TeamUnpaidPlayerSummary) => {
    setSavingUserId(player.userId);
    try {
      await onMarkUserEventsPaid(
        player.userId,
        player.items.map(i => i.event.id),
      );
    } finally {
      setSavingUserId(null);
    }
  };

  const handleCopyReminder = async (player: TeamUnpaidPlayerSummary) => {
    const lines = [
      `Ahoj ${player.name}, připomínám prosím doplatek za proběhlé akce:`,
      ...player.items.map(i => {
        const acc =
          bankAccounts.find(a => a.id === i.event.selectedBankAccountId)?.accountNumber ||
          i.event.accountNumber;
        return `• ${i.event.title} (${format(new Date(i.event.date), 'd. M.', { locale: cs })}): ${i.amount} Kč${acc ? ` → účet ${acc}` : ''}`;
      }),
      `Celkem: ${player.totalAmount} Kč. Díky!`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedUserId(player.userId);
      setTimeout(() => setCopiedUserId(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[80] flex items-center justify-center p-4 animate-in fade-in duration-200"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
      data-testid="unpaid-overview-modal"
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-red-100 text-red-600">
              <Wallet size={20} />
            </div>
            <div>
              <h3 className="font-bold text-slate-800 text-base">Přehled nezaplacených plateb</h3>
              <p className="text-xs text-slate-500">
                {summaries.length > 0
                  ? `${summaries.length} hráčů • Celkem ${totalTeamOwed} Kč`
                  : 'Všechny minulé akce jsou vyrovnané'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 rounded-lg transition-colors cursor-pointer"
            title="Zavřít"
            data-testid="unpaid-overview-close"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/50">
          {summaries.length === 0 ? (
            <div className="text-center py-10 text-slate-400 text-sm">
              Všichni hráči mají své minulé účasti zaplacené! 🎉
            </div>
          ) : (
            summaries.map(player => {
              const isSaving = savingUserId === player.userId;
              const isCopied = copiedUserId === player.userId;
              return (
                <div
                  key={player.userId}
                  className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-2xs space-y-2.5"
                  data-testid={`unpaid-player-card-${player.userId}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {player.photoUrl ? (
                        <img src={player.photoUrl} alt={player.name} className="w-8 h-8 rounded-full object-cover shrink-0" />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0">
                          {player.name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-bold text-slate-800 text-sm truncate">{player.name}</p>
                        <p className="text-xs text-slate-500">
                          {player.unpaidCount} nezaplacené {player.unpaidCount === 1 ? 'akce' : 'akcí'}
                        </p>
                      </div>
                    </div>
                    <span className="font-black text-red-600 text-base shrink-0">{player.totalAmount} Kč</span>
                  </div>

                  <div className="space-y-1 pl-2 border-l-2 border-red-100">
                    {player.items.map(({ event, amount }) => (
                      <button
                        key={event.id}
                        type="button"
                        onClick={() => {
                          onSelectEvent?.(event.id, 'payment');
                          onClose();
                        }}
                        className="w-full flex items-center justify-between text-xs text-slate-600 hover:text-blue-600 py-0.5 text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 truncate pr-2">
                          <Calendar size={11} className="shrink-0 text-slate-400" />
                          <span className="truncate">{event.title}</span>
                          <span className="text-slate-400 shrink-0">
                            ({format(new Date(event.date), 'd. M.', { locale: cs })})
                          </span>
                        </span>
                        <span className="font-semibold text-slate-700 shrink-0">{amount} Kč</span>
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleMarkPlayerPaid(player)}
                      disabled={isSaving}
                      data-testid={`mark-player-paid-${player.userId}`}
                      className="flex-1 py-1.5 px-3 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      {isSaving ? <Loader2 size={13} className="animate-spin" /> : <CheckCheck size={14} />}
                      Označit zaplaceno
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyReminder(player)}
                      data-testid={`copy-player-reminder-${player.userId}`}
                      className="py-1.5 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {isCopied ? <Check size={13} className="text-green-600" /> : <Copy size={13} />}
                      {isCopied ? 'Zkopírováno' : 'Kopírovat upomínku'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
