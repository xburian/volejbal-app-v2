import React from 'react';
import { SportEvent, SportConfig, SportType, SPORT_EMOJI } from '../types';
import { EventCard } from './EventCard';
import { Plus, ListFilter, Calendar as CalendarIcon, ArrowLeft } from 'lucide-react';
import { format } from 'date-fns';
import { cs } from 'date-fns/locale';

interface EventListProps {
  events: SportEvent[];
  selectedEventId: string | null;
  selectedDate: Date | null;
  onSelectEvent: (id: string) => void;
  onDeleteEvent: (id: string) => void;
  onShowUpcoming: () => void;
  onCreateEvent: () => void;
  /** Show chevron on cards instead of delete button (mobile mode) */
  showChevron?: boolean;
  /** Show the "Přidat" button in the header */
  showAddButton?: boolean;
  /** Sport configs for filter pills */
  sportConfigs?: SportConfig[];
  /** Currently selected sport filter (null = show all) */
  sportFilter?: SportType | null;
  /** Callback when sport filter changes */
  onSportFilterChange?: (sport: SportType | null) => void;
}

export const EventList: React.FC<EventListProps> = ({
  events,
  selectedEventId,
  selectedDate,
  onSelectEvent,
  onDeleteEvent,
  onShowUpcoming,
  onCreateEvent,
  showChevron = false,
  showAddButton = true,
  sportConfigs = [],
  sportFilter = null,
  onSportFilterChange,
}) => {
  const isUpcomingMode = selectedDate === null;

  // Filter events by sport type if filter is active
  const filteredEvents = sportFilter
    ? events.filter(e => (e.sportType ?? 'volejbal') === sportFilter)
    : events;

  return (
    <div>
      <div className="flex items-center justify-between pt-4 pb-2 px-1">
        <div className="flex flex-col">
          <h3 className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            {isUpcomingMode ? (
              <>
                <ListFilter size={18} className="text-blue-500 dark:text-blue-400" />
                Nadcházející
              </>
            ) : (
              <>
                <CalendarIcon size={18} className="text-blue-500 dark:text-blue-400" />
                {format(selectedDate, 'd. MMMM', { locale: cs })}
              </>
            )}
          </h3>

          {!isUpcomingMode && (
            <button
              type="button"
              onClick={onShowUpcoming}
              className="text-xs text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 flex items-center gap-1 mt-1 font-medium transition-colors cursor-pointer"
            >
              <ArrowLeft size={12} />
              Zobrazit nadcházející
            </button>
          )}
        </div>

        {showAddButton && (
          <button
            type="button"
            onClick={onCreateEvent}
            className="text-sm text-blue-600 dark:text-blue-300 hover:text-blue-800 dark:hover:text-blue-200 font-semibold flex items-center gap-1 glass-pill-control px-3 py-1.5 rounded-full hover:bg-white/80 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
          >
            <Plus size={16} /> Přidat
          </button>
        )}
      </div>

      {/* Sport Filter Pills */}
      {sportConfigs.length > 0 && onSportFilterChange && (
        <div
          className="flex items-center gap-1.5 mb-3 px-1 overflow-x-auto scrollbar-none py-0.5"
          data-testid="sport-filter"
        >
          <button
            type="button"
            onClick={() => onSportFilterChange(null)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all border shrink-0 cursor-pointer ${
              sportFilter === null
                ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                : 'glass-pill-control text-slate-600 dark:text-slate-300 hover:border-blue-300 dark:hover:border-blue-500/50'
            }`}
          >
            Vše
          </button>
          {sportConfigs.map(config => (
            <button
              type="button"
              key={config.type}
              onClick={() => onSportFilterChange(sportFilter === config.type ? null : config.type)}
              data-testid={`sport-filter-${config.type}`}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all border flex items-center gap-1.5 shrink-0 cursor-pointer ${
                sportFilter === config.type
                  ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                  : 'glass-pill-control text-slate-600 dark:text-slate-300 hover:border-blue-300 dark:hover:border-blue-500/50'
              }`}
            >
              <span>{SPORT_EMOJI[config.type] ?? '🏅'}</span>
              <span>{config.label}</span>
            </button>
          ))}
        </div>
      )}

      <div className="space-y-2.5 pb-24 sm:pb-6">
        {filteredEvents.length === 0 ? (
          <div className="text-center py-10 px-4 text-slate-400 dark:text-slate-500 bg-white/75 dark:bg-slate-800/50 border-2 border-dashed border-slate-200/80 dark:border-white/10 rounded-2xl">
            <p className="text-sm">
              {sportFilter
                ? 'Žádné události pro vybraný sport.'
                : isUpcomingMode
                  ? 'Žádné nadcházející události.'
                  : 'Žádné události pro tento den.'}
            </p>
            <button
              type="button"
              onClick={onCreateEvent}
              className="mt-2 text-blue-600 dark:text-blue-400 text-sm hover:underline font-medium cursor-pointer"
            >
              Vytvořit novou
            </button>
          </div>
        ) : (
          filteredEvents.map(event => (
            <EventCard
              key={event.id}
              event={event}
              isSelected={selectedEventId === event.id}
              onSelect={onSelectEvent}
              onDelete={onDeleteEvent}
              showChevron={showChevron}
              sportConfigs={sportConfigs}
            />
          ))
        )}
      </div>
    </div>
  );
};
