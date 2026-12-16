import React, { useState } from 'react';
import { SportEvent, BankAccount, maskAccountNumber } from '@/types.ts';
import { Wallet, AlertTriangle, Check, Copy, ChevronDown } from 'lucide-react';
import * as QRCodeModule from 'react-qr-code';

// Safely resolve QRCode component — handles CJS/ESM interop differences
// between Vite dev (esbuild) and production (Rollup) builds.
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
}) => {
  const [isMultisportExpanded, setIsMultisportExpanded] = useState(false);

  return (
    <div className="glass-surface p-5 sm:p-6 rounded-2xl h-fit">
      <h3 className="text-lg font-semibold text-slate-800 dark:text-slate-100 mb-4 flex items-center gap-2">
        <Wallet size={20} className="text-blue-600 dark:text-blue-400" />
        Platební údaje
      </h3>

      <div className="space-y-4">
        {/* Bank Account Selector */}
        <div className="bg-white/90 dark:bg-slate-800/80 p-4 rounded-xl border border-slate-200/80 dark:border-white/10">
          <p className="text-xs text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-2">
            Bankovní účet
          </p>

          {bankAccounts.length > 0 ? (
            <div className="relative">
              <select
                value={event.selectedBankAccountId || ''}
                onChange={e => onBankAccountChange(e.target.value)}
                className="w-full px-3 py-2 min-h-[40px] bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm appearance-none pr-8 cursor-pointer"
              >
                <option value="" disabled>
                  Vyberte účet...
                </option>
                {bankAccounts.map(a => (
                  <option key={a.id} value={a.id}>
                    {a.ownerName} — {maskAccountNumber(a.accountNumber)}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={16}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
            </div>
          ) : (
            <p className="text-sm text-slate-400 dark:text-slate-500 italic">
              Žádné účty. Přidejte si účet v nastavení (⚙️).
            </p>
          )}

          {effectiveAccountNumber && (
            <div className="mt-3 flex items-center gap-2">
              {selectedAccountOwner && (
                <span className="text-xs text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-700/80 px-2 py-0.5 rounded-md">
                  {selectedAccountOwner}
                </span>
              )}
              <p className="text-sm font-mono text-slate-700 dark:text-slate-200 tracking-wider select-all truncate flex-1">
                {maskAccountNumber(effectiveAccountNumber)}
              </p>
              <button
                type="button"
                onClick={onCopyToClipboard}
                className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg transition-colors flex-shrink-0 cursor-pointer"
                title="Zkopírovat číslo účtu"
              >
                {isCopied ? (
                  <Check size={16} className="text-green-600 dark:text-green-400" />
                ) : (
                  <Copy size={16} />
                )}
              </button>
            </div>
          )}

          {effectiveAccountNumber && !iban && (
            <p className="text-xs text-red-500 dark:text-red-400 mt-2 flex items-center gap-1">
              <AlertTriangle size={12} /> Neplatný formát pro QR platbu
            </p>
          )}
        </div>

        <div className="bg-white/90 dark:bg-slate-800/80 p-4 rounded-xl border border-slate-200/80 dark:border-white/10">
          <p className="text-xs text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-1">
            Částka na osobu
          </p>
          <p className="text-3xl font-bold text-blue-600 dark:text-blue-400">{costPerPerson} Kč</p>

          {multisportUsers.length > 0 && (
            <div className="relative group mt-2.5">
              <button
                type="button"
                onClick={() => setIsMultisportExpanded(prev => !prev)}
                aria-expanded={isMultisportExpanded}
                data-testid="multisport-toggle-pill"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-700/50 px-2.5 py-1.5 rounded-full cursor-pointer hover:bg-purple-100 dark:hover:bg-purple-900/60 transition-colors"
              >
                <span>🎫 {multisportUsers.length}× Multisport</span>
                <ChevronDown
                  size={13}
                  className={`transition-transform ${isMultisportExpanded ? 'rotate-180' : ''}`}
                />
              </button>

              {/* Desktop hover tooltip */}
              <div className="hidden md:group-hover:block absolute left-0 bottom-full mb-1.5 z-10 bg-slate-900 text-white text-xs rounded-xl px-3 py-2 shadow-lg whitespace-nowrap pointer-events-none">
                {multisportUsers.map((u, i) => (
                  <div key={i}>{u.name}</div>
                ))}
              </div>

              {/* Tap-expandable list for mobile & desktop */}
              {isMultisportExpanded && (
                <div
                  data-testid="multisport-users-list"
                  className="mt-2 p-2.5 rounded-xl bg-purple-50/70 dark:bg-purple-950/40 border border-purple-200/70 dark:border-purple-700/40 text-xs text-purple-900 dark:text-purple-200 space-y-1 animate-fade-in"
                >
                  {multisportUsers.map((u, i) => (
                    <div key={i} className="font-medium">
                      • {u.name}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {countJoined > 0 && effectiveAccountNumber && qrString && (
          <div className="flex flex-col items-center bg-white/90 dark:bg-slate-800/80 p-4 rounded-xl border border-slate-200/80 dark:border-white/10">
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-3 font-medium">QR Platba</p>
            {/* Opaque pure white QR mat so bank scanners reliably decode in dark mode */}
            <div className="bg-[#ffffff] p-3 rounded-2xl shadow-sm border border-slate-200/80">
              <QRCode
                value={qrString}
                size={160}
                level="M"
                bgColor="#ffffff"
                fgColor="#0f172a"
                viewBox="0 0 256 256"
              />
            </div>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-2.5 text-center max-w-[200px]">
              Naskenujte ve svém bankovnictví
            </p>
          </div>
        )}

        {(!countJoined || !effectiveAccountNumber || (effectiveAccountNumber && !qrString)) && (
          <div className="text-center p-4 text-slate-400 dark:text-slate-500 text-sm italic">
            {!countJoined
              ? 'Přidejte účastníky pro výpočet ceny.'
              : !effectiveAccountNumber
                ? 'Vyberte bankovní účet.'
                : 'Nelze vygenerovat QR kód (chybné číslo účtu).'}
          </div>
        )}
      </div>
    </div>
  );
};
