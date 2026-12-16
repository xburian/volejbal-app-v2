import React, { useState, useEffect } from 'react';
import { SportEvent, SportConfig } from '@/types.ts';
import { Trash2, Wallet, Edit2, Check, X, MapPin, Clock, Share2, FileText } from 'lucide-react';
import { format } from 'date-fns';
import { useWeather } from '@/hooks/useWeather';
import { WeatherBadge } from './WeatherBadge';
import { formatEventInvite } from '@/utils/shareSummary';

interface EventDetailHeaderProps {
  event: SportEvent;
  sportConfig: SportConfig;
  countJoined: number;
  costPerPerson: number;
  isEditingCost: boolean;
  tempTotalCost: string;
  onTempTotalCostChange: (value: string) => void;
  onStartEditCost: () => void;
  onSaveCost: () => void;
  onCancelCostEdit: () => void;
  isEditingTime?: boolean;
  tempTime?: string;
  onTempTimeChange?: (value: string) => void;
  onStartEditTime?: () => void;
  onSaveTime?: () => void;
  onCancelTimeEdit?: () => void;
  isEditingLocation?: boolean;
  tempLocation?: string;
  onTempLocationChange?: (value: string) => void;
  onStartEditLocation?: () => void;
  onSaveLocation?: () => void;
  onCancelLocationEdit?: () => void;
  onUpdateDescription?: (description: string) => void;
  onDelete: (id: string) => void;
}

export const EventDetailHeader: React.FC<EventDetailHeaderProps> = ({
  event,
  sportConfig,
  countJoined: _countJoined,
  costPerPerson,
  isEditingCost,
  tempTotalCost,
  onTempTotalCostChange,
  onStartEditCost,
  onSaveCost,
  onCancelCostEdit,
  isEditingTime = false,
  tempTime = '',
  onTempTimeChange,
  onStartEditTime,
  onSaveTime,
  onCancelTimeEdit,
  isEditingLocation = false,
  tempLocation = '',
  onTempLocationChange,
  onStartEditLocation,
  onSaveLocation,
  onCancelLocationEdit,
  onUpdateDescription,
  onDelete,
}) => {
  const { weather, isLoading: weatherLoading } = useWeather(event.date);
  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const [tempDescription, setTempDescription] = useState(event.description || '');
  const [shareCopied, setShareCopied] = useState(false);

  useEffect(() => {
    setTempDescription(event.description || '');
    setIsEditingDescription(false);
  }, [event.id, event.description]);

  const handleSaveDescription = () => {
    onUpdateDescription?.(tempDescription.trim());
    setIsEditingDescription(false);
  };

  const handleShare = async () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const text = formatEventInvite(event, sportConfig, costPerPerson, origin, weather);

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: event.title, text });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(text);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
  <div className="p-4 sm:p-6 bg-slate-50 border-b border-slate-100">
    <div className="flex justify-between items-start gap-2">
      {/* Left: event info */}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-800">{event.title}</h2>
          <span className="text-base sm:text-lg text-slate-500 font-medium">
            {format(new Date(event.date), 'dd.MM.yyyy')}
          </span>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 text-slate-500 mt-2 text-sm flex-wrap">
          {/* Time with inline editing */}
          <div className="flex items-center gap-1" data-testid="event-time-section">
            <Clock size={16} className="shrink-0" />
            {!isEditingTime ? (
              <>
                <span className="font-mono font-medium">{event.time}</span>
                {onStartEditTime && (
                  <button
                    onClick={onStartEditTime}
                    className="ml-0.5 text-slate-400 hover:text-blue-600 transition-colors w-11 h-11 flex items-center justify-center -my-3 rounded-lg active:bg-slate-200/60"
                    title="Upravit čas"
                    aria-label="Upravit čas"
                    data-testid="edit-time-btn"
                  >
                    <Edit2 size={13} />
                  </button>
                )}
              </>
            ) : (
              <div className="flex items-center gap-1">
                <input
                  type="time"
                  value={tempTime}
                  onChange={(e) => onTempTimeChange?.(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') onSaveTime?.();
                    if (e.key === 'Escape') onCancelTimeEdit?.();
                  }}
                  className="px-2 py-1 text-base md:text-sm border border-blue-300 rounded-lg focus:ring-1 focus:ring-blue-200 outline-none w-28 bg-white"
                  autoFocus
                  data-testid="edit-time-input"
                />
                <button
                  onClick={onSaveTime}
                  className="text-green-600 hover:bg-green-50 w-11 h-11 flex items-center justify-center -my-3 rounded-lg transition-colors"
                  title="Uložit čas"
                  data-testid="save-time-btn"
                >
                  <Check size={16} />
                </button>
                <button
                  onClick={onCancelTimeEdit}
                  className="text-red-600 hover:bg-red-50 w-11 h-11 flex items-center justify-center -my-3 rounded-lg transition-colors"
                  title="Zrušit úpravu času"
                  data-testid="cancel-time-btn"
                >
                  <X size={16} />
                </button>
              </div>
            )}
          </div>

          {/* Location with inline editing */}
          <div className="flex items-center gap-1">
            <MapPin size={16} className="shrink-0" />
            {!isEditingLocation ? (
              <>
                <span>{event.location}</span>
                {onStartEditLocation && (
                  <button
                    onClick={onStartEditLocation}
                    className="ml-0.5 text-slate-400 hover:text-blue-600 transition-colors w-11 h-11 flex items-center justify-center -my-3 rounded-lg active:bg-slate-200/60"
                    title="Upravit polohu / místo"
                    aria-label="Upravit polohu / místo"
                  >
                    <Edit2 size={13} />
                  </button>
                )}
              </>
            ) : (
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={tempLocation}
                  onChange={(e) => onTempLocationChange?.(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') onSaveLocation?.();
                    if (e.key === 'Escape') onCancelLocationEdit?.();
                  }}
                  className="px-2 py-1 text-base md:text-sm border border-blue-300 rounded-lg focus:ring-1 focus:ring-blue-200 outline-none w-36 sm:w-48 bg-white"
                  placeholder="Místo konání"
                  autoFocus
                />
                <button
                  onClick={onSaveLocation}
                  className="text-green-600 hover:bg-green-50 w-11 h-11 flex items-center justify-center -my-3 rounded-lg transition-colors"
                  title="Uložit polohu"
                >
                  <Check size={16} />
                </button>
                <button
                  onClick={onCancelLocationEdit}
                  className="text-red-600 hover:bg-red-50 w-11 h-11 flex items-center justify-center -my-3 rounded-lg transition-colors"
                  title="Zrušit úpravu polohy"
                >
                  <X size={16} />
                </button>
              </div>
            )}
          </div>

          {/* Total Cost */}
          <div className="flex items-center gap-1">
            <Wallet size={16} className="shrink-0" />
            {!isEditingCost ? (
              <>
                <span>Celkem: {event.totalCost} Kč</span>
                <button
                  onClick={onStartEditCost}
                  className="ml-0.5 text-slate-400 hover:text-blue-600 transition-colors w-11 h-11 flex items-center justify-center -my-3 rounded-lg active:bg-slate-200/60"
                  title="Upravit celkovou cenu"
                  aria-label="Upravit celkovou cenu"
                >
                  <Edit2 size={13} />
                </button>
              </>
            ) : (
              <div className="flex items-center gap-1">
                <span>Celkem:</span>
                <input
                  type="number"
                  value={tempTotalCost}
                  onChange={(e) => onTempTotalCostChange(e.target.value)}
                  onFocus={(e) => { if (e.target.value === '0') onTempTotalCostChange(''); }}
                  onBlur={(e) => { if (e.target.value === '') onTempTotalCostChange('0'); }}
                  className="w-20 px-2 py-1 text-base md:text-sm border border-blue-300 rounded-lg focus:ring-1 focus:ring-blue-200 outline-none bg-white"
                  min="0"
                />
                <span>Kč</span>
                <button
                  onClick={onSaveCost}
                  className="text-green-600 hover:bg-green-50 w-11 h-11 flex items-center justify-center -my-3 rounded-lg transition-colors"
                  title="Uložit cenu"
                >
                  <Check size={16} />
                </button>
                <button
                  onClick={onCancelCostEdit}
                  className="text-red-600 hover:bg-red-50 w-11 h-11 flex items-center justify-center -my-3 rounded-lg transition-colors"
                  title="Zrušit úpravu ceny"
                >
                  <X size={16} />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Event Description & inline editor */}
        <div className="mt-2.5" data-testid="event-description-section">
          {isEditingDescription ? (
            <div className="flex items-start gap-2">
              <textarea
                rows={2}
                value={tempDescription}
                onChange={e => setTempDescription(e.target.value)}
                placeholder="Poznámka k události (např. vstup ze dvora, sraz v 17:45)..."
                className="flex-1 px-2.5 py-1.5 text-sm bg-white border border-blue-300 rounded-lg focus:ring-1 focus:ring-blue-200 outline-none"
                data-testid="edit-description-input"
                autoFocus
              />
              <button
                type="button"
                onClick={handleSaveDescription}
                className="p-2 text-green-600 hover:bg-green-50 rounded-lg transition-colors cursor-pointer"
                title="Uložit poznámku"
                data-testid="save-description-btn"
              >
                <Check size={16} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setTempDescription(event.description || '');
                  setIsEditingDescription(false);
                }}
                className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                title="Zrušit úpravu poznámky"
              >
                <X size={16} />
              </button>
            </div>
          ) : event.description?.trim() ? (
            <div className="flex items-start gap-2 bg-white/80 border border-slate-200/80 rounded-lg px-3 py-2 text-xs sm:text-sm text-slate-600">
              <FileText size={14} className="shrink-0 mt-0.5 text-slate-400" />
              <p className="flex-1 whitespace-pre-line" data-testid="event-description-text">
                {event.description}
              </p>
              {onUpdateDescription && (
                <button
                  type="button"
                  onClick={() => setIsEditingDescription(true)}
                  className="text-slate-400 hover:text-blue-600 p-1 rounded transition-colors shrink-0 cursor-pointer"
                  title="Upravit poznámku"
                  data-testid="edit-description-btn"
                >
                  <Edit2 size={13} />
                </button>
              )}
            </div>
          ) : (
            onUpdateDescription && (
              <button
                type="button"
                onClick={() => setIsEditingDescription(true)}
                data-testid="add-description-btn"
                className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-blue-600 font-medium transition-colors cursor-pointer"
              >
                <FileText size={12} />
                Přidat poznámku
              </button>
            )
          )}
        </div>
      </div>

      {/* Right: weather + share + delete */}
      <div className="flex items-start gap-1.5 sm:gap-2 shrink-0">
        <div className="hidden sm:flex border-l border-slate-200 pl-4 pr-4 border-r self-stretch items-center">
          <WeatherBadge weather={weather} isLoading={weatherLoading} />
        </div>
        <button
          type="button"
          onClick={handleShare}
          data-testid="share-event-btn"
          className="text-slate-600 hover:text-blue-600 hover:bg-blue-50 px-2.5 h-11 flex items-center justify-center gap-1.5 rounded-xl transition-colors text-xs font-semibold cursor-pointer"
          title="Sdílet pozvánku"
        >
          {shareCopied ? <Check size={16} className="text-green-600" /> : <Share2 size={16} />}
          <span className="hidden sm:inline">{shareCopied ? 'Zkopírováno!' : 'Sdílet'}</span>
        </button>
        <button
          onClick={() => onDelete(event.id)}
          className="text-red-500 hover:text-red-700 hover:bg-red-50 w-11 h-11 flex items-center justify-center rounded-xl transition-colors"
          title="Smazat událost"
        >
          <Trash2 size={20} />
        </button>
      </div>
    </div>

    {/* Mobile: weather below event info */}
    <div className="sm:hidden mt-3">
      <WeatherBadge weather={weather} isLoading={weatherLoading} />
    </div>
  </div>
  );
};
