import React from 'react';
import { SportEvent, SPORT_EMOJI, SportType, SportConfig, resolveSportConfig, Participant } from '../types';
import { Trash2, ChevronRight } from 'lucide-react';
import { format } from 'date-fns';
import { cs } from 'date-fns/locale';

interface EventCardProps {
  event: SportEvent;
  isSelected: boolean;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  /** When true, shows a chevron instead of delete button (for mobile drill-down) */
  showChevron?: boolean;
  sportConfigs?: SportConfig[];
  maxPlayers?: number;
}

export const EventCard: React.FC<EventCardProps> = ({
  event,
  isSelected,
  onSelect,
  onDelete,
  showChevron = false,
  sportConfigs,
  maxPlayers,
}) => {
  const joinedParticipants = event.participants.filter(p => p.status === 'joined');
  const joinedCount = joinedParticipants.length;
  const sportType = (event.sportType ?? 'volejbal') as SportType;
  const emoji = SPORT_EMOJI[sportType] ?? '🏅';

  // Capacity calculation
  const resolvedConfig = resolveSportConfig(sportType, sportConfigs);
  const effectiveMax = Math.max(1, maxPlayers ?? resolvedConfig.maxPlayers);
  const spotsRemaining = Math.max(0, effectiveMax - joinedCount);
  const isFull = joinedCount >= effectiveMax;

  let capacityText: string;
  let capacityStyle: string;

  if (isFull) {
    capacityText = 'Plno';
    capacityStyle = 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800/60';
  } else if (spotsRemaining <= 2) {
    capacityText = `${spotsRemaining} ${spotsRemaining === 1 ? 'volné místo' : 'volná místa'}`;
    capacityStyle = 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60';
  } else {
    capacityText = `${spotsRemaining} ${spotsRemaining < 5 ? 'volná místa' : 'volných míst'}`;
    capacityStyle = 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60';
  }

  // Cost calculation
  const totalCost = Number(event.totalCost) || 0;
  const costPerPerson = joinedCount > 0 ? Math.ceil(totalCost / joinedCount) : 0;
  const costText =
    totalCost <= 0
      ? '0 Kč'
      : joinedCount > 0
        ? `${costPerPerson} Kč / os.`
        : `${totalCost} Kč`;

  return (
    <div
      data-testid={`event-card-${event.id}`}
      onClick={() => onSelect(event.id)}
      className={`
        p-3.5 sm:p-4 rounded-2xl border transition-all cursor-pointer group relative
        min-h-[72px] sm:min-h-[80px] flex flex-col justify-between gap-2
        ${
          isSelected
            ? 'bg-blue-50 dark:bg-blue-950/70 border-blue-300 dark:border-blue-500/60 shadow-sm ring-1 ring-blue-300 dark:ring-blue-500/40'
            : 'bg-white/90 dark:bg-slate-800/80 border-slate-200/70 dark:border-white/10 hover:border-blue-300 dark:hover:border-blue-500/50 hover:shadow-md'
        }
      `}
    >
      {/* Row 1: Title & Date/Time */}
      <div className="flex justify-between items-center gap-2">
        <h4
          className={`font-bold flex items-center gap-1.5 text-sm sm:text-base leading-tight min-w-0 ${
            isSelected ? 'text-blue-900 dark:text-blue-100' : 'text-slate-800 dark:text-slate-100'
          }`}
        >
          <span data-testid="sport-emoji" className="shrink-0">
            {emoji}
          </span>
          <span className="truncate">{event.title}</span>
        </h4>
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`text-xs font-bold ${
              isSelected ? 'text-blue-600 dark:text-blue-300' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {format(new Date(event.date), 'd. M.', { locale: cs })}
          </span>
          <span className="text-xs font-mono bg-slate-100 dark:bg-slate-700/80 text-slate-600 dark:text-slate-200 px-2 py-0.5 rounded-md">
            {event.time}
          </span>
        </div>
      </div>

      {/* Row 2: Location & Meta Pills (stays compact 2-row hierarchy on 375px) */}
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 gap-2">
        <span className="truncate min-w-0 flex-1 text-slate-600 dark:text-slate-300 font-medium">
          {event.location}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            data-testid="capacity-pill"
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${capacityStyle}`}
          >
            {capacityText}
          </span>
          <span
            data-testid="cost-display"
            className="text-[11px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-100 dark:border-blue-800/60 px-2 py-0.5 rounded-full whitespace-nowrap"
          >
            {costText}
          </span>
          <ParticipantAvatars participants={joinedParticipants} count={joinedCount} />
          {showChevron ? (
            <span className="text-slate-400 dark:text-slate-500 group-hover:text-slate-600 dark:group-hover:text-slate-300 transition-colors">
              <ChevronRight size={17} />
            </span>
          ) : (
            <button
              type="button"
              onClick={e => {
                e.stopPropagation();
                onDelete(event.id);
              }}
              className="p-1.5 text-slate-400 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition-all z-10 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 cursor-pointer"
              title="Smazat událost"
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

const ParticipantAvatars: React.FC<{ participants: Participant[]; count: number }> = ({
  participants,
  count,
}) => {
  const preview = participants.slice(0, 3);
  const extraCount = Math.max(0, count - 3);

  return (
    <div className="flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
      {preview.length > 0 && (
        <div className="flex -space-x-1.5">
          {preview.map(p =>
            p.photoUrl ? (
              <img
                key={p.userId}
                src={p.photoUrl}
                alt={p.name}
                className="w-5 h-5 rounded-full object-cover border border-white dark:border-slate-800"
              />
            ) : (
              <div
                key={p.userId}
                className="w-5 h-5 rounded-full bg-blue-100 dark:bg-blue-900/80 border border-white dark:border-slate-800 flex items-center justify-center text-[9px] font-bold text-blue-700 dark:text-blue-200"
                title={p.name}
              >
                {p.name.charAt(0).toUpperCase()}
              </div>
            )
          )}
        </div>
      )}
      {extraCount > 0 && (
        <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
          +{extraCount}
        </span>
      )}
      <span className="font-semibold">{count}</span>
    </div>
  );
};
