import React, { useState, useMemo } from 'react';
import { DebtItem, BankAccount, maskAccountNumber } from '../types';
import { groupDebtsByAccount } from '../utils/debt';
import { AlertCircle, ChevronDown, ChevronUp, Calendar, QrCode, Copy, Check, CheckCircle2, Loader2 } from 'lucide-react';
import { format } from 'date-fns';
import { cs } from 'date-fns/locale';
import * as QRCodeModule from 'react-qr-code';

const QRCode: React.ComponentType<any> =
  (QRCodeModule as any).default?.render ? (QRCodeModule as any).default
  : (QRCodeModule as any).QRCode?.render ? (QRCodeModule as any).QRCode
  : (QRCodeModule as any).default?.default?.render ? (QRCodeModule as any).default.default
  : (QRCodeModule as any).default ?? (QRCodeModule as any);

interface UnpaidBannerProps {
  debts: DebtItem[];
  bankAccounts?: BankAccount[];
  onSelectEvent?: (eventId: string, initialTab?: 'roster' | 'game' | 'payment') => void;
  onMarkDebtsPaid?: (eventIds: string[]) => Promise<void> | void;
}

export const UnpaidBanner: React.FC<UnpaidBannerProps> = ({
  debts,
  bankAccounts = [],
  onSelectEvent,
  onMarkDebtsPaid,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isQrExpanded, setIsQrExpanded] = useState(false);
  const [copiedAccountKey, setCopiedAccountKey] = useState<string | null>(null);
  const [isMarkingPaid, setIsMarkingPaid] = useState(false);

  const groupedDebts = useMemo(
    () => groupDebtsByAccount(debts, bankAccounts),
    [debts, bankAccounts],
  );

  if (debts.length === 0) return null;

  const totalDebt = debts.reduce((sum, item) => sum + item.amount, 0);

  const handleCopyAccount = async (accountKey: string, accountNumber: string) => {
    try {
      await navigator.clipboard.writeText(accountNumber);
      setCopiedAccountKey(accountKey);
      setTimeout(() => setCopiedAccountKey(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleMarkPaid = async (eventIds: string[]) => {
    if (!onMarkDebtsPaid || eventIds.length === 0) return;
    setIsMarkingPaid(true);
    try {
      await onMarkDebtsPaid(eventIds);
    } finally {
      setIsMarkingPaid(false);
    }
  };

  return (
    <div className="bg-red-50 border-b border-red-200 shadow-sm animate-in slide-in-from-top duration-300" data-testid="unpaid-banner">
      <div
        onClick={() => setIsExpanded(!isExpanded)}
        className="p-4 flex items-center justify-between cursor-pointer hover:bg-red-100/50 transition-colors"
        data-testid="unpaid-banner-toggle"
      >
        <div className="flex items-center gap-3 text-red-700">
          <div className="bg-red-200 p-2 rounded-full shrink-0">
            <AlertCircle size={20} />
          </div>
          <div>
            <p className="font-bold text-sm">
              Máte {debts.length} nezaplacené {debts.length === 1 ? 'událost' : debts.length < 5 ? 'události' : 'událostí'}
            </p>
            <p className="text-xs text-red-600 mt-0.5">
              Celkem k úhradě: <span className="font-bold">{totalDebt} Kč</span>
            </p>
          </div>
        </div>

        <button type="button" className="text-red-500" aria-label={isExpanded ? 'Sbalit dluhy' : 'Rozbalit dluhy'}>
          {isExpanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
        </button>
      </div>

      {isExpanded && (
        <div className="bg-white border-t border-red-100 p-4 space-y-3">
          <p className="text-xs text-slate-500 mb-2 uppercase tracking-wide font-semibold">Seznam dlužných akcí</p>
          <div className="divide-y divide-slate-100">
            {debts.map(({ event, amount, daysOverdue }) => (
              <button
                key={event.id}
                type="button"
                onClick={() => onSelectEvent?.(event.id, 'payment')}
                data-testid={`unpaid-debt-row-${event.id}`}
                className="w-full flex justify-between items-center py-2.5 px-2 -mx-2 rounded-lg hover:bg-red-50/60 transition-colors text-left cursor-pointer"
              >
                <div className="flex flex-col min-w-0 pr-2">
                  <span className="font-medium text-slate-800 text-sm truncate">{event.title}</span>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="flex items-center gap-1">
                      <Calendar size={12} />
                      {format(new Date(event.date), 'd. M.', { locale: cs })}
                    </span>
                    <span className="text-red-500 font-medium bg-red-50 px-1.5 py-0.5 rounded">
                      {daysOverdue} dní po
                    </span>
                  </div>
                </div>
                <span className="font-bold text-red-600 text-sm shrink-0">{amount} Kč</span>
              </button>
            ))}
          </div>

          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsQrExpanded(prev => !prev)}
              data-testid="unpaid-combined-qr-toggle"
              className="flex-1 min-w-[160px] py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <QrCode size={15} />
              {isQrExpanded ? 'Skrýt hromadné QR' : 'Zaplatit najednou (QR)'}
            </button>

            {onMarkDebtsPaid && (
              <button
                type="button"
                onClick={() => handleMarkPaid(debts.map(d => d.event.id))}
                disabled={isMarkingPaid}
                data-testid="mark-my-debts-paid-btn"
                className="flex-1 min-w-[160px] py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {isMarkingPaid ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={15} />}
                Označit moje dluhy zaplacené
              </button>
            )}
          </div>

          {isQrExpanded && (
            <div className="space-y-3 pt-2" data-testid="unpaid-combined-qr-panel">
              {groupedDebts.map(group => (
                <div key={group.accountKey} className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 truncate">
                        {group.ownerName ? `${group.ownerName} • ` : ''}
                        {group.accountNumber ? maskAccountNumber(group.accountNumber) : 'Účet nenastaven'}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {group.debts.length} {group.debts.length === 1 ? 'akce' : group.debts.length < 5 ? 'akce' : 'akcí'} • Celkem <strong>{group.totalAmount} Kč</strong>
                      </p>
                    </div>
                    {group.accountNumber && (
                      <button
                        type="button"
                        onClick={() => handleCopyAccount(group.accountKey, group.accountNumber)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-600 hover:text-blue-600 cursor-pointer shrink-0"
                        title="Zkopírovat číslo účtu"
                        data-testid={`copy-group-account-${group.accountKey}`}
                      >
                        {copiedAccountKey === group.accountKey ? <Check size={13} className="text-green-600" /> : <Copy size={13} />}
                        <span>{copiedAccountKey === group.accountKey ? 'Zkopírováno' : 'Kopírovat účet'}</span>
                      </button>
                    )}
                  </div>

                  {group.spaydString ? (
                    <div className="flex flex-col items-center bg-white p-3 rounded-lg border border-slate-100">
                      <QRCode value={group.spaydString} size={140} level="M" viewBox="0 0 256 256" />
                      <p className="text-[11px] text-slate-400 mt-1.5 text-center">
                        Kombinovaná QR platba ({group.totalAmount} Kč)
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2">
                      Pro tuto skupinu chybí platné číslo účtu pro QR platbu.
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
