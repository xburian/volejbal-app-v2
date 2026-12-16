import React, { useState, useRef } from 'react';
import {
  SportEvent,
  SportConfig,
  SportType,
  SPORT_EMOJI,
  BankAccount,
  maskAccountNumber,
  resolveSportConfig,
} from '../types';
import { X, Users, ChevronDown, Repeat } from 'lucide-react';
import { format } from 'date-fns';
import { generateRecurringDates, RecurrenceConfig } from '../utils/recurrence';
import { useOverlayKeybindings } from '../hooks/useOverlayKeybindings';

interface CreateEventModalProps {
  selectedDate: Date;
  onClose: () => void;
  onCreate: (event: SportEvent | SportEvent[]) => void;
  sportConfigs: SportConfig[];
  bankAccounts?: BankAccount[];
}

export const CreateEventModal: React.FC<CreateEventModalProps> = ({
  selectedDate,
  onClose,
  onCreate,
  sportConfigs,
  bankAccounts = [],
}) => {
  useOverlayKeybindings(true, onClose);

  const defaultConfig = resolveSportConfig(sportConfigs[0]?.type ?? 'volejbal', sportConfigs);

  const [selectedSport, setSelectedSport] = useState<SportType>(defaultConfig.type);
  const currentConfig = resolveSportConfig(selectedSport, sportConfigs);

  const [selectedBankAccountId, setSelectedBankAccountId] = useState<string>(
    bankAccounts[0]?.id ?? ''
  );

  const [formData, setFormData] = useState({
    title: currentConfig.label,
    date: format(selectedDate, 'yyyy-MM-dd'),
    time: '18:00',
    location: currentConfig.defaultLocation,
    totalCost: String(currentConfig.defaultCost),
    description: '',
  });

  const [recurrence, setRecurrence] = useState<RecurrenceConfig>({
    enabled: false,
    frequency: 'weekly',
    mode: 'count',
    count: 4,
    untilDate: format(selectedDate, 'yyyy-MM-dd'),
  });

  // Swipe-down-to-close state on mobile drag handle
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const dragStartY = useRef<number | null>(null);

  const handleDragStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    dragStartY.current = e.touches[0].clientY;
  };

  const handleDragMove = (e: React.TouchEvent) => {
    if (dragStartY.current === null || e.touches.length !== 1) return;
    const delta = e.touches[0].clientY - dragStartY.current;
    if (delta > 0) {
      setDragOffsetY(Math.min(delta, 220));
    }
  };

  const handleDragEnd = () => {
    if (dragStartY.current === null) return;
    if (dragOffsetY > 70) {
      onClose();
    }
    dragStartY.current = null;
    setDragOffsetY(0);
  };

  const recurringDates = recurrence.enabled
    ? generateRecurringDates(formData.date, recurrence)
    : [];

  const handleSportChange = (type: SportType) => {
    setSelectedSport(type);
    const config = sportConfigs.find(c => c.type === type);
    if (config) {
      setFormData(prev => ({
        ...prev,
        title: config.label,
        location: config.defaultLocation,
        totalCost: String(config.defaultCost),
      }));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const selectedAccount = bankAccounts.find(a => a.id === selectedBankAccountId);

    if (recurrence.enabled) {
      const dates = generateRecurringDates(formData.date, recurrence);
      const events: SportEvent[] = dates.map(date => {
        const { date: _ignored, ...restFormData } = formData;
        return {
          participants: [],
          ...restFormData,
          date,
          accountNumber: selectedAccount?.accountNumber ?? '',
          selectedBankAccountId: selectedAccount?.id,
          id: crypto.randomUUID
            ? crypto.randomUUID()
            : Date.now().toString() + Math.random().toString(36),
          totalCost: Number(formData.totalCost) || 0,
          sportType: selectedSport,
        };
      });
      onCreate(events);
    } else {
      const newEvent: SportEvent = {
        participants: [],
        ...formData,
        accountNumber: selectedAccount?.accountNumber ?? '',
        selectedBankAccountId: selectedAccount?.id,
        id: crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(),
        totalCost: Number(formData.totalCost) || 0,
        sportType: selectedSport,
      };
      onCreate(newEvent);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-end md:items-center justify-center p-0 md:p-4 animate-backdrop-in"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
      data-testid="modal-backdrop"
    >
      <div
        className="glass-surface-elevated fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] rounded-t-[32px] md:static md:rounded-2xl md:max-w-md w-full overflow-hidden flex flex-col animate-slide-in-up md:animate-scale-up"
        style={
          dragOffsetY > 0
            ? { transform: `translateY(${dragOffsetY}px)`, transition: 'none' }
            : undefined
        }
        data-testid="create-event-sheet"
      >
        {/* Mobile swipe-down drag handle + header */}
        <div
          onTouchStart={handleDragStart}
          onTouchMove={handleDragMove}
          onTouchEnd={handleDragEnd}
          className="shrink-0 touch-none"
        >
          <div
            className="w-12 h-1.5 bg-slate-300 dark:bg-slate-600 rounded-full mx-auto my-3 md:hidden shrink-0"
            data-testid="bottom-sheet-drag-handle"
          />
          <div className="px-6 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex justify-between items-center bg-slate-50/70 dark:bg-slate-800/50">
            <h3 className="font-bold text-lg text-slate-800 dark:text-slate-100">Přidat událost</h3>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700/60 rounded-xl transition-colors cursor-pointer"
              title="Zavřít"
              data-testid="modal-close-button"
            >
              <X size={22} />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="p-6 space-y-4 overflow-y-auto flex-1 custom-scrollbar">
            {/* Sport Type Selector */}
            {sportConfigs.length > 0 && (
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Typ sportu
                </label>
                <div className="flex flex-wrap gap-2" data-testid="sport-type-selector">
                  {sportConfigs.map(config => (
                    <button
                      key={config.type}
                      type="button"
                      onClick={() => handleSportChange(config.type)}
                      className={`
                        px-3 py-2 min-h-[40px] rounded-xl text-sm font-medium transition-all flex items-center gap-1.5 border cursor-pointer
                        ${
                          selectedSport === config.type
                            ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                            : 'bg-white/90 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/10 hover:border-blue-300 dark:hover:border-blue-500/50 hover:bg-blue-50 dark:hover:bg-blue-950/50'
                        }
                      `}
                      data-testid={`sport-type-${config.type}`}
                    >
                      <span>{SPORT_EMOJI[config.type] ?? '🏅'}</span>
                      {config.label}
                    </button>
                  ))}
                </div>
                <div
                  className="mt-2 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400"
                  data-testid="sport-info"
                >
                  <Users size={12} />
                  Min: {currentConfig.minPlayers} • Max hráčů: {currentConfig.maxPlayers}
                  {currentConfig.teamSize && (
                    <span className="ml-2">• Tým: {currentConfig.teamSize} hráči</span>
                  )}
                </div>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Název
              </label>
              <input
                required
                type="text"
                value={formData.title}
                onChange={e => setFormData({ ...formData, title: e.target.value })}
                className="w-full px-3 py-2 bg-white/95 dark:bg-slate-900/90 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-base md:text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Datum
              </label>
              <input
                required
                type="date"
                value={formData.date}
                onChange={e => setFormData({ ...formData, date: e.target.value })}
                className="w-full px-3 py-2 bg-white/95 dark:bg-slate-900/90 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-base md:text-sm"
              />
            </div>

            {/* Recurrence Section */}
            <div
              className="border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-slate-800/50 rounded-2xl p-3.5 space-y-3"
              data-testid="recurrence-section"
            >
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={recurrence.enabled}
                  onChange={e => setRecurrence({ ...recurrence, enabled: e.target.checked })}
                  className="w-4 h-4 text-blue-600 border-slate-300 rounded focus:ring-blue-500"
                  data-testid="recurrence-toggle"
                />
                <Repeat size={16} className="text-slate-500 dark:text-slate-400" />
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  Opakovat událost
                </span>
              </label>

              {recurrence.enabled && (
                <div className="grid grid-cols-2 gap-3 pt-1" data-testid="recurrence-options">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Frekvence
                    </label>
                    <select
                      value={recurrence.frequency}
                      onChange={e =>
                        setRecurrence({
                          ...recurrence,
                          frequency: e.target.value as 'weekly' | 'biweekly',
                        })
                      }
                      className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl text-base md:text-sm focus:ring-2 focus:ring-blue-500 outline-none min-h-[38px] md:h-[34px]"
                      data-testid="recurrence-frequency"
                    >
                      <option value="weekly">Každý týden</option>
                      <option value="biweekly">Každé 2 týdny</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Konec opakování
                    </label>
                    <div className="flex gap-1" data-testid="recurrence-mode-toggle">
                      <button
                        type="button"
                        onClick={() => setRecurrence({ ...recurrence, mode: 'count' })}
                        className={`flex-1 px-2 rounded-xl text-xs font-medium border h-[34px] transition-colors cursor-pointer ${
                          recurrence.mode === 'count'
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:border-blue-300'
                        }`}
                        data-testid="recurrence-mode-count"
                      >
                        Počet
                      </button>
                      <button
                        type="button"
                        onClick={() => setRecurrence({ ...recurrence, mode: 'until' })}
                        className={`flex-1 px-2 rounded-xl text-xs font-medium border h-[34px] transition-colors cursor-pointer ${
                          recurrence.mode === 'until'
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:border-blue-300'
                        }`}
                        data-testid="recurrence-mode-until"
                      >
                        Do data
                      </button>
                    </div>
                  </div>
                  <div className="col-span-2">
                    {recurrence.mode === 'count' ? (
                      <>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Počet opakování
                        </label>
                        <input
                          type="number"
                          min={2}
                          max={26}
                          value={recurrence.count}
                          onChange={e =>
                            setRecurrence({
                              ...recurrence,
                              count: Math.min(26, Math.max(2, Number(e.target.value))),
                            })
                          }
                          className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl text-base md:text-sm focus:ring-2 focus:ring-blue-500 outline-none min-h-[38px] md:h-[34px]"
                          data-testid="recurrence-count"
                        />
                      </>
                    ) : (
                      <>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Opakovat do data
                        </label>
                        <input
                          type="date"
                          min={formData.date}
                          value={recurrence.untilDate}
                          onChange={e =>
                            setRecurrence({
                              ...recurrence,
                              untilDate:
                                e.target.value < formData.date ? formData.date : e.target.value,
                            })
                          }
                          className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl text-base md:text-sm focus:ring-2 focus:ring-blue-500 outline-none min-h-[38px] md:h-[34px]"
                          data-testid="recurrence-until-date"
                        />
                      </>
                    )}
                  </div>
                  <div className="col-span-2">
                    <p
                      className="text-xs text-slate-500 dark:text-slate-400"
                      data-testid="recurrence-preview"
                    >
                      Vytvoří {recurringDates.length} událost
                      {recurringDates.length > 4 ? 'í' : recurringDates.length > 1 ? 'i' : ''} (
                      {recurrence.frequency === 'weekly' ? 'každý týden' : 'každé 2 týdny'})
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Čas
                </label>
                <input
                  required
                  type="time"
                  value={formData.time}
                  onChange={e => setFormData({ ...formData, time: e.target.value })}
                  className="w-full px-3 py-2 bg-white/95 dark:bg-slate-900/90 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-base md:text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Cena (Kč)
                </label>
                <input
                  required
                  type="number"
                  min="0"
                  value={formData.totalCost}
                  onChange={e => setFormData({ ...formData, totalCost: e.target.value })}
                  onFocus={e => {
                    if (e.target.value === '0') setFormData({ ...formData, totalCost: '' });
                  }}
                  onBlur={e => {
                    if (e.target.value === '') setFormData({ ...formData, totalCost: '0' });
                  }}
                  className="w-full px-3 py-2 bg-white/95 dark:bg-slate-900/90 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-base md:text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Místo
              </label>
              <input
                required
                type="text"
                value={formData.location}
                onChange={e => setFormData({ ...formData, location: e.target.value })}
                className="w-full px-3 py-2 bg-white/95 dark:bg-slate-900/90 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-base md:text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Bankovní účet (pro QR)
              </label>
              {bankAccounts.length > 0 ? (
                <div className="relative">
                  <select
                    value={selectedBankAccountId}
                    onChange={e => setSelectedBankAccountId(e.target.value)}
                    className="w-full px-3 py-2 bg-white/95 dark:bg-slate-900/90 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-base md:text-sm appearance-none pr-8 cursor-pointer"
                    data-testid="bank-account-select"
                  >
                    <option value="">Bez účtu</option>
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
                <p className="text-sm text-slate-400 dark:text-slate-500 italic py-2">
                  Žádné účty. Přidejte si účet v nastavení (⚙️).
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Poznámka
              </label>
              <textarea
                rows={2}
                value={formData.description}
                onChange={e => setFormData({ ...formData, description: e.target.value })}
                className="w-full px-3 py-2 bg-white/95 dark:bg-slate-900/90 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-base md:text-sm"
              />
            </div>
          </div>

          {/* Sticky Glass Submit Footer */}
          <div className="shrink-0 glass-chrome border-t px-6 py-4 pb-[calc(env(safe-area-inset-bottom,0px)+16px)] md:pb-4">
            <button
              type="submit"
              className="w-full glass-btn-primary min-h-[44px] py-2.5 rounded-2xl font-semibold cursor-pointer"
            >
              {recurrence.enabled
                ? `Vytvořit ${recurringDates.length} událostí`
                : 'Vytvořit událost'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
