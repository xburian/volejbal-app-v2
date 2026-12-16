import React, { useState, useMemo } from 'react';
import { SportEvent, SportConfig, SportType, SPORT_EMOJI, BankAccount, maskAccountNumber, resolveSportConfig, VenuePreset } from '../types';
import { X, Users, ChevronDown, Repeat, MapPin } from 'lucide-react';
import { format } from 'date-fns';
import { generateRecurringDates, RecurrenceConfig } from '../utils/recurrence';


interface CreateEventModalProps {
  selectedDate: Date;
  onClose: () => void;
  onCreate: (event: SportEvent | SportEvent[]) => void;
  sportConfigs: SportConfig[];
  bankAccounts?: BankAccount[];
  recentEvents?: SportEvent[];
}

export const CreateEventModal: React.FC<CreateEventModalProps> = ({
  selectedDate,
  onClose,
  onCreate,
  sportConfigs,
  bankAccounts = [],
  recentEvents = [],
}) => {
  const defaultConfig = resolveSportConfig(sportConfigs[0]?.type ?? 'volejbal', sportConfigs);

  const [selectedSport, setSelectedSport] = useState<SportType>(defaultConfig.type);
  const currentConfig = resolveSportConfig(selectedSport, sportConfigs);

  // Pre-select first bank account if available
  const [selectedBankAccountId, setSelectedBankAccountId] = useState<string>(bankAccounts[0]?.id ?? '');

  // Initialize date from props, but allow editing
  const [formData, setFormData] = useState({
    title: currentConfig.label,
    date: format(selectedDate, 'yyyy-MM-dd'),
    time: '18:00',
    location: currentConfig.defaultLocation,
    totalCost: String(currentConfig.defaultCost),
    description: '',
  });

  // Recurrence state
  const [recurrence, setRecurrence] = useState<RecurrenceConfig>({
    enabled: false,
    frequency: 'weekly',
    mode: 'count',
    count: 4,
    untilDate: format(selectedDate, 'yyyy-MM-dd'),
  });

  const recurringDates = recurrence.enabled ? generateRecurringDates(formData.date, recurrence) : [];

  // Combine configured venuePresets and auto-derived recent (location, totalCost) pairs for selected sport
  const venueChips = useMemo(() => {
    const chips: VenuePreset[] = [];
    const seen = new Set<string>();

    for (const preset of currentConfig.venuePresets || []) {
      const key = `${preset.name.toLowerCase()}::${preset.defaultCost ?? ''}`;
      if (!seen.has(key)) {
        seen.add(key);
        chips.push(preset);
      }
    }

    const sortedRecent = [...recentEvents]
      .filter(e => (e.sportType ?? 'volejbal') === selectedSport && e.location?.trim())
      .sort((a, b) => b.date.localeCompare(a.date));

    for (const ev of sortedRecent) {
      const loc = ev.location.trim();
      const cost = Number(ev.totalCost) || 0;
      const key = `${loc.toLowerCase()}::${cost}`;
      if (!seen.has(key)) {
        seen.add(key);
        chips.push({ name: loc, defaultCost: cost });
      }
      if (chips.length >= 4) break;
    }

    return chips;
  }, [currentConfig.venuePresets, recentEvents, selectedSport]);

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
    const multisportSnapshot = {
      multisportDiscount: Math.max(0, Number(currentConfig.multisportDiscount) || 0),
      multisportMode: (currentConfig.multisportMode === 'holder' ? 'holder' : 'pool') as 'pool' | 'holder',
    };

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
          id: crypto.randomUUID ? crypto.randomUUID() : Date.now().toString() + Math.random().toString(36),
          totalCost: Number(formData.totalCost) || 0,
          sportType: selectedSport,
          ...multisportSnapshot,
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
        ...multisportSnapshot,
      };
      onCreate(newEvent);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-end md:items-center justify-center p-0 md:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      data-testid="modal-backdrop"
    >
      <div
        className="bg-white fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] rounded-t-[32px] md:static md:rounded-2xl md:max-w-md shadow-2xl w-full overflow-hidden flex flex-col animate-in fade-in zoom-in duration-200"
        data-testid="create-event-sheet"
      >
        <div className="w-12 h-1.5 bg-slate-300 rounded-full mx-auto my-3 md:hidden shrink-0" data-testid="bottom-sheet-drag-handle" />
        <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50 flex-shrink-0">
          <h3 className="font-bold text-lg text-slate-800">Přidat událost</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1" title="Zavřít" data-testid="modal-close-button">
            <X size={24} />
          </button>
        </div>
        
        <form onSubmit={handleSubmit} className="p-6 pb-8 md:pb-6 space-y-4 overflow-y-auto flex-1">
          {/* Sport Type Selector — FIRST FIELD */}
          {sportConfigs.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Typ sportu</label>
              <div className="flex flex-wrap gap-2" data-testid="sport-type-selector">
                {sportConfigs.map(config => (
                  <button
                    key={config.type}
                    type="button"
                    onClick={() => handleSportChange(config.type)}
                    className={`
                      px-3 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-1.5 border
                      ${selectedSport === config.type
                        ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300 hover:bg-blue-50'}
                    `}
                    data-testid={`sport-type-${config.type}`}
                  >
                    <span>{SPORT_EMOJI[config.type] ?? '🏅'}</span>
                    {config.label}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-500" data-testid="sport-info">
                <Users size={12} />
                Min: {currentConfig.minPlayers} • Max hráčů: {currentConfig.maxPlayers}
                {currentConfig.teamSize && (
                  <span className="ml-2">• Tým: {currentConfig.teamSize} hráči</span>
                )}
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Název</label>
            <input
              required
              type="text"
              value={formData.title}
              onChange={e => setFormData({...formData, title: e.target.value})}
              className="w-full px-3 py-2 bg-white text-slate-900 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-base md:text-sm"
            />
          </div>

          <div>
             <label className="block text-sm font-medium text-slate-700 mb-1">Datum</label>
             <input
               required
               type="date"
               value={formData.date}
               onChange={e => setFormData({...formData, date: e.target.value})}
               className="w-full px-3 py-2 bg-white text-slate-900 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-base md:text-sm"
             />
          </div>

          {/* ── Recurrence Section ── */}
          <div className="border border-slate-200 rounded-lg p-3 space-y-3" data-testid="recurrence-section">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={recurrence.enabled}
                onChange={e => setRecurrence({ ...recurrence, enabled: e.target.checked })}
                className="w-4 h-4 text-blue-600 border-slate-300 rounded focus:ring-blue-500"
                data-testid="recurrence-toggle"
              />
              <Repeat size={16} className="text-slate-500" />
              <span className="text-sm font-medium text-slate-700">Opakovat událost</span>
            </label>

            {recurrence.enabled && (
              <div className="grid grid-cols-2 gap-3 pt-1" data-testid="recurrence-options">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Frekvence</label>
                  <select
                    value={recurrence.frequency}
                    onChange={e => setRecurrence({ ...recurrence, frequency: e.target.value as 'weekly' | 'biweekly' })}
                    className="w-full px-2 py-1.5 bg-white text-slate-900 border border-slate-300 rounded-lg text-base md:text-sm focus:ring-2 focus:ring-blue-500 outline-none min-h-[38px] md:h-[34px]"
                    data-testid="recurrence-frequency"
                  >
                    <option value="weekly">Každý týden</option>
                    <option value="biweekly">Každé 2 týdny</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Konec opakování</label>
                  <div className="flex gap-1" data-testid="recurrence-mode-toggle">
                    <button
                      type="button"
                      onClick={() => setRecurrence({ ...recurrence, mode: 'count' })}
                      className={`flex-1 px-2 rounded-lg text-xs font-medium border h-[34px] transition-colors ${recurrence.mode === 'count' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-700 border-slate-300 hover:border-blue-300'}`}
                      data-testid="recurrence-mode-count"
                    >
                      Počet
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecurrence({ ...recurrence, mode: 'until' })}
                      className={`flex-1 px-2 rounded-lg text-xs font-medium border h-[34px] transition-colors ${recurrence.mode === 'until' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-700 border-slate-300 hover:border-blue-300'}`}
                      data-testid="recurrence-mode-until"
                    >
                      Do data
                    </button>
                  </div>
                </div>
                <div className="col-span-2">
                  {recurrence.mode === 'count' ? (
                    <>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Počet opakování</label>
                      <input
                        type="number"
                        min={2}
                        max={26}
                        value={recurrence.count}
                        onChange={e => setRecurrence({ ...recurrence, count: Math.min(26, Math.max(2, Number(e.target.value))) })}
                        className="w-full px-2 py-1.5 bg-white text-slate-900 border border-slate-300 rounded-lg text-base md:text-sm focus:ring-2 focus:ring-blue-500 outline-none min-h-[38px] md:h-[34px]"
                        data-testid="recurrence-count"
                      />
                    </>
                  ) : (
                    <>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Opakovat do data</label>
                      <input
                        type="date"
                        min={formData.date}
                        value={recurrence.untilDate}
                        onChange={e => setRecurrence({ ...recurrence, untilDate: e.target.value < formData.date ? formData.date : e.target.value })}
                        className="w-full px-2 py-1.5 bg-white text-slate-900 border border-slate-300 rounded-lg text-base md:text-sm focus:ring-2 focus:ring-blue-500 outline-none min-h-[38px] md:h-[34px]"
                        data-testid="recurrence-until-date"
                      />
                    </>
                  )}
                </div>
                <div className="col-span-2">
                  <p className="text-xs text-slate-500" data-testid="recurrence-preview">
                    Vytvoří {recurringDates.length} událost{recurringDates.length > 4 ? 'í' : recurringDates.length > 1 ? 'i' : ''} ({recurrence.frequency === 'weekly' ? 'každý týden' : 'každé 2 týdny'})
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Čas</label>
              <input
                required
                type="time"
                value={formData.time}
                onChange={e => setFormData({...formData, time: e.target.value})}
                className="w-full px-3 py-2 bg-white text-slate-900 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-base md:text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Cena (Kč)</label>
              <input
                required
                type="number"
                min="0"
                value={formData.totalCost}
                onChange={e => setFormData({...formData, totalCost: e.target.value})}
                onFocus={e => { if (e.target.value === '0') setFormData({...formData, totalCost: ''}); }}
                onBlur={e => { if (e.target.value === '') setFormData({...formData, totalCost: '0'}); }}
                className="w-full px-3 py-2 bg-white text-slate-900 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-base md:text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Místo</label>
            <input
              required
              type="text"
              value={formData.location}
              onChange={e => setFormData({...formData, location: e.target.value})}
              className="w-full px-3 py-2 bg-white text-slate-900 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-base md:text-sm"
            />
            {venueChips.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2" data-testid="venue-preset-chips">
                {venueChips.map((chip, idx) => (
                  <button
                    key={`${chip.name}-${idx}`}
                    type="button"
                    data-testid={`venue-preset-chip-${idx}`}
                    onClick={() =>
                      setFormData(prev => ({
                        ...prev,
                        location: chip.name,
                        ...(chip.defaultCost !== undefined ? { totalCost: String(chip.defaultCost) } : {}),
                      }))
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 hover:border-blue-300 transition-colors cursor-pointer"
                  >
                    <MapPin size={11} />
                    <span>{chip.name}</span>
                    {chip.defaultCost !== undefined && (
                      <span className="text-slate-400">({chip.defaultCost} Kč)</span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Bankovní účet (pro QR)</label>
            {bankAccounts.length > 0 ? (
              <div className="relative">
                <select
                  value={selectedBankAccountId}
                  onChange={e => setSelectedBankAccountId(e.target.value)}
                  className="w-full px-3 py-2 bg-white text-slate-900 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-base md:text-sm appearance-none pr-8 cursor-pointer"
                  data-testid="bank-account-select"
                >
                  <option value="">Bez účtu</option>
                  {bankAccounts.map(a => (
                    <option key={a.id} value={a.id}>
                      {a.ownerName} — {maskAccountNumber(a.accountNumber)}
                    </option>
                  ))}
                </select>
                <ChevronDown size={16} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              </div>
            ) : (
              <p className="text-sm text-slate-400 italic py-2">
                Žádné účty. Přidejte si účet v nastavení (⚙️).
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Poznámka</label>
            <textarea
              rows={2}
              value={formData.description}
              onChange={e => setFormData({...formData, description: e.target.value})}
              className="w-full px-3 py-2 bg-white text-slate-900 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-base md:text-sm"
            />
          </div>

          <div className="pt-2">
            <button
              type="submit"
              className="w-full bg-blue-600 text-white py-2.5 rounded-lg font-medium hover:bg-blue-700 transition-colors shadow-sm"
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

