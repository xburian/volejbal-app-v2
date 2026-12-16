import React, { useState } from 'react';
import { SportEvent, BankAccount, maskAccountNumber } from '@/types.ts';
import { Wallet, AlertTriangle, Check, Copy, ChevronDown, Users } from 'lucide-react';
import * as QRCodeModule from 'react-qr-code';
import type { EventPricing } from '@/utils/pricing';
import { formatPaymentReminder } from '@/utils/shareSummary';

const QRCode: React.ComponentType<any> =
  (QRCodeModule as any).default?.render ? (QRCodeModule as any).default
  : (QRCodeModule as any).QRCode?.render ? (QRCodeModule as any).QRCode
  : (QRCodeModule as any).default?.default?.render ? (QRCodeModule as any).default.default
  : (QRCodeModule as any).default ?? (QRCodeModule as any);

interface PaymentSectionProps {
  event: SportEvent;
  bankAccounts: BankAccount[];
  effectiveAccountNumber: string;
  selectedAccountOwner: string;
  iban: string | null;
  qrString: string | null;
  costPerPerson: number;
  countJoined: number;
  isCopied: boolean;
  onCopyToClipboard: () => void;
  onBankAccountChange: (value: string) => void;
  multisportUsers?: { name: string }[];
  pricing?: EventPricing;
  currentUserHasMultisport?: boolean;
  onOpenUnpaidOverview?: () => void;
}

export const PaymentSection: React.FC<PaymentSectionProps> = ({
  event,
  bankAccounts,
  effectiveAccountNumber,
  selectedAccountOwner,
  iban,
  qrString,
  costPerPerson,
  countJoined,
  isCopied,
  onCopyToClipboard,
  onBankAccountChange,
  multisportUsers = [],
  pricing,
  currentUserHasMultisport = false,
  onOpenUnpaidOverview,
}) => {
  const [reminderCopied, setReminderCopied] = useState(false);

  const unpaidCount =
    (event.participants || []).filter(p => p.status === 'joined' && !p.hasPaid).length +
    (event.guests || []).filter(g => g.status === 'joined' && !g.hasPaid).length;

  const handleCopyReminder = async () => {
    const text = formatPaymentReminder(event, costPerPerson, effectiveAccountNumber);
    try {
      await navigator.clipboard.writeText(text);
      setReminderCopied(true);
      setTimeout(() => setReminderCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
  <div className="bg-slate-50 p-6 rounded-xl border border-slate-200 h-fit">
    <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
      <h3 className="text-lg font-semibold text-slate-700 flex items-center gap-2">
        <Wallet size={20} className="text-blue-600" />
        Platební údaje
      </h3>
      <div className="flex items-center gap-1.5">
        {unpaidCount > 0 && (
          <button
            type="button"
            onClick={handleCopyReminder}
            data-testid="payment-copy-reminder-btn"
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors cursor-pointer"
          >
            {reminderCopied ? <Check size={13} className="text-green-600" /> : <Copy size={13} />}
            {reminderCopied ? 'Zkopírováno!' : 'Kopírovat upomínku'}
          </button>
        )}
        {onOpenUnpaidOverview && (
          <button
            type="button"
            onClick={onOpenUnpaidOverview}
            data-testid="open-unpaid-overview-btn"
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-600 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <Users size={13} />
            Přehled dlužníků
          </button>
        )}
      </div>
    </div>

    <div className="space-y-4">
      {/* Bank Account Selector */}
      <div className="bg-white p-4 rounded-lg border border-slate-200">
        <p className="text-xs text-slate-500 uppercase tracking-wide mb-2">Bankovní účet</p>

        {bankAccounts.length > 0 ? (
          <div className="relative">
            <select
              value={event.selectedBankAccountId || ''}
              onChange={(e) => onBankAccountChange(e.target.value)}
              className="w-full px-3 py-2 bg-white text-slate-900 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm appearance-none pr-8 cursor-pointer"
            >
              <option value="" disabled>Vyberte účet...</option>
              {bankAccounts.map(a => (
                <option key={a.id} value={a.id}>
                  {a.ownerName} — {maskAccountNumber(a.accountNumber)}
                </option>
              ))}
            </select>
            <ChevronDown size={16} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>
        ) : (
          <p className="text-sm text-slate-400 italic">
            Žádné účty. Přidejte si účet v nastavení (⚙️).
          </p>
        )}

        {effectiveAccountNumber && (
          <div className="mt-3 flex items-center gap-2">
            {selectedAccountOwner && (
              <span className="text-xs text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                {selectedAccountOwner}
              </span>
            )}
            <p className="text-sm font-mono text-slate-700 tracking-wider select-all truncate flex-1">
              {maskAccountNumber(effectiveAccountNumber)}
            </p>
            <button
              onClick={onCopyToClipboard}
              className="text-slate-400 hover:text-blue-600 hover:bg-blue-50 p-1.5 rounded transition-colors flex-shrink-0"
              title="Zkopírovat číslo účtu"
            >
              {isCopied ? (
                <Check size={16} className="text-green-600" />
              ) : (
                <Copy size={16} />
              )}
            </button>
          </div>
        )}

        {effectiveAccountNumber && !iban && (
          <p className="text-xs text-red-500 mt-2 flex items-center gap-1">
            <AlertTriangle size={12} /> Neplatný formát pro QR platbu
          </p>
        )}
      </div>

      <div className="bg-white p-4 rounded-lg border border-slate-200">
        <p className="text-xs text-slate-500 uppercase tracking-wide mb-1">
          {currentUserHasMultisport && pricing && pricing.multisportCostPerPerson !== pricing.regularCostPerPerson
            ? 'Váš podíl (s MultiSport)'
            : 'Částka na osobu'}
        </p>
        <p className="text-3xl font-bold text-blue-600" data-testid="payment-cost-per-person">
          {costPerPerson} Kč
        </p>

        {pricing && pricing.totalDiscount > 0 && (
          <div className="mt-2 pt-2 border-t border-slate-100 text-xs text-slate-600 space-y-0.5" data-testid="multisport-pricing-breakdown">
            <div className="flex justify-between">
              <span>MultiSport sleva ({pricing.multisportCount}×):</span>
              <span className="font-semibold text-purple-700">-{pricing.totalDiscount} Kč</span>
            </div>
            <div className="flex justify-between">
              <span>Efektivní celková cena:</span>
              <span className="font-semibold text-slate-800">{pricing.effectiveTotalCost} Kč</span>
            </div>
            {pricing.multisportCostPerPerson !== pricing.regularCostPerPerson && (
              <div className="flex justify-between">
                <span>Běžný podíl / MultiSport:</span>
                <span className="font-semibold text-slate-800">
                  {pricing.regularCostPerPerson} Kč / {pricing.multisportCostPerPerson} Kč
                </span>
              </div>
            )}
          </div>
        )}

        {multisportUsers.length > 0 && (
          <div className="relative group mt-2">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-purple-700 bg-purple-50 border border-purple-200 px-2 py-1 rounded-full cursor-default">
              🎫 {multisportUsers.length}× Multisport
            </span>
            <div className="absolute left-0 bottom-full mb-1 hidden group-hover:block z-10 bg-slate-800 text-white text-xs rounded-lg px-3 py-2 shadow-lg whitespace-nowrap">
              {multisportUsers.map((u, i) => (
                <div key={i}>{u.name}</div>
              ))}
            </div>
          </div>
        )}
      </div>

      {countJoined > 0 && effectiveAccountNumber && qrString && (
        <div className="flex flex-col items-center bg-white p-4 rounded-lg border border-slate-200">
          <p className="text-sm text-slate-500 mb-3">QR Platba</p>
          <div className="bg-white p-2 rounded-lg shadow-sm border border-slate-100">
            <QRCode
              value={qrString}
              size={160}
              level="M"
              viewBox={`0 0 256 256`}
            />
          </div>
          <p className="text-xs text-slate-400 mt-2 text-center max-w-[200px]">
            Naskenujte ve svém bankovnictví
          </p>
        </div>
      )}

      {(!countJoined || !effectiveAccountNumber || (effectiveAccountNumber && !qrString)) && (
        <div className="text-center p-4 text-slate-400 text-sm italic">
          {!countJoined ? "Přidejte účastníky pro výpočet ceny." :
            !effectiveAccountNumber ? "Vyberte bankovní účet." :
              "Nelze vygenerovat QR kód (chybné číslo účtu)."}
        </div>
      )}
    </div>
  </div>
  );
};
