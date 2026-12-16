import React, { useState } from 'react';
import {
  format,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  addMonths,
  subMonths,
  startOfWeek,
  endOfWeek,
  addWeeks,
  subWeeks,
} from 'date-fns';
import { cs } from 'date-fns/locale';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, CalendarDays } from 'lucide-react';
import { SportEvent } from '../types';

export type CalendarViewMode = 'month' | 'week';

export interface CalendarViewProps {
  currentDate: Date; // The month or week currently being viewed
  selectedDate: Date | null; // The specifically selected day (if any)
  onDateChange: (date: Date) => void;
  onMonthChange: (date: Date) => void; // Prop to handle navigation
  events: SportEvent[];
  initialMode?: CalendarViewMode;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  currentDate,
  selectedDate,
  onDateChange,
  onMonthChange,
  events,
  initialMode = 'month',
}) => {
  const [mode, setMode] = useState<CalendarViewMode>(initialMode);

  const isWeekMode = mode === 'week';

  // Calculate days for month vs week mode
  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(monthStart);

  const startDate = isWeekMode
    ? startOfWeek(currentDate, { weekStartsOn: 1 })
    : startOfWeek(monthStart, { weekStartsOn: 1 });

  const endDate = isWeekMode
    ? endOfWeek(currentDate, { weekStartsOn: 1 })
    : endOfWeek(monthEnd, { weekStartsOn: 1 });

  const days = eachDayOfInterval({
    start: startDate,
    end: endDate,
  });

  const nextInterval = () => {
    if (isWeekMode) {
      onMonthChange(addWeeks(currentDate, 1));
    } else {
      onMonthChange(addMonths(currentDate, 1));
    }
  };

  const prevInterval = () => {
    if (isWeekMode) {
      onMonthChange(subWeeks(currentDate, 1));
    } else {
      onMonthChange(subMonths(currentDate, 1));
    }
  };

  const jumpToToday = () => {
    const today = new Date();
    onMonthChange(today);
    onDateChange(today);
  };

  const hasEvent = (day: Date) => {
    return events.some(e => isSameDay(new Date(e.date), day));
  };

  const weekDays = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'];

  return (
    <div
      className="rounded-3xl glass-surface px-4 py-3.5 transition-all w-full"
      data-testid="calendar-view"
    >
      {/* Calendar Header with Title, Today Pill, Mode Toggle and Navigation */}
      <div className="flex items-center justify-between gap-1.5 mb-2.5 flex-wrap sm:flex-nowrap">
        <div className="flex items-center gap-2 min-w-0">
          <h2
            className="text-sm sm:text-base font-bold text-slate-800 dark:text-slate-100 capitalize leading-tight truncate"
            data-testid="calendar-title"
          >
            {isWeekMode ? (
              <span>
                {format(startDate, 'd. M.', { locale: cs })} – {format(endDate, 'd. M. yyyy', { locale: cs })}
              </span>
            ) : (
              format(currentDate, 'MMMM yyyy', { locale: cs })
            )}
          </h2>
          <button
            type="button"
            onClick={jumpToToday}
            data-testid="calendar-today-btn"
            className="px-2.5 py-1 min-h-[32px] rounded-full text-[11px] font-semibold glass-pill-control text-blue-600 dark:text-blue-400 hover:bg-white/80 dark:hover:bg-slate-800/80 transition-colors shrink-0 cursor-pointer"
            title="Přejít na dnešní den"
          >
            Dnes
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Mode switch pill */}
          <div
            className="flex items-center glass-pill-control p-0.5 rounded-xl"
            data-testid="calendar-mode-toggle"
          >
            <button
              type="button"
              onClick={() => setMode('week')}
              className={`px-2.5 py-1.5 min-h-[36px] rounded-lg text-[11px] font-semibold transition-all flex items-center gap-1 cursor-pointer ${
                isWeekMode
                  ? 'glass-pill-active text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
              title="Zobrazit týdenní pásku"
              data-testid="calendar-mode-week"
            >
              <CalendarDays size={12} />
              Týden
            </button>
            <button
              type="button"
              onClick={() => setMode('month')}
              className={`px-2.5 py-1.5 min-h-[36px] rounded-lg text-[11px] font-semibold transition-all flex items-center gap-1 cursor-pointer ${
                !isWeekMode
                  ? 'glass-pill-active text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
              title="Zobrazit měsíční kalendář"
              data-testid="calendar-mode-month"
            >
              <CalendarIcon size={12} />
              Měsíc
            </button>
          </div>

          {/* Navigation Arrows */}
          <div className="flex gap-0.5">
            <button
              type="button"
              onClick={prevInterval}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center hover:bg-slate-900/5 dark:hover:bg-white/10 rounded-xl text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
              title={isWeekMode ? 'Předchozí týden' : 'Předchozí měsíc'}
              data-testid="calendar-prev-btn"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              onClick={nextInterval}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center hover:bg-slate-900/5 dark:hover:bg-white/10 rounded-xl text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
              title={isWeekMode ? 'Další týden' : 'Další měsíc'}
              data-testid="calendar-next-btn"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </div>

      {/* Week day names header */}
      <div className="grid grid-cols-7 mb-1">
        {weekDays.map(day => (
          <div
            key={day}
            className="text-center text-xs font-semibold text-slate-400 dark:text-slate-500 py-1.5"
          >
            {day}
          </div>
        ))}
      </div>

      {/* Days Grid (7 columns, 1 row in week mode, 4-6 rows in month mode) */}
      <div className="grid grid-cols-7 gap-1 transition-all" data-testid="calendar-grid">
        {days.map(day => {
          const isSelected = selectedDate && isSameDay(day, selectedDate);
          const isCurrentMonth = isSameMonth(day, monthStart);
          const eventExists = hasEvent(day);
          const isToday = isSameDay(day, new Date());

          return (
            <button
              type="button"
              key={day.toISOString()}
              onClick={() => onDateChange(day)}
              className={`
                relative h-10 sm:h-11 min-h-[40px] w-full flex items-center justify-center rounded-xl text-sm transition-all cursor-pointer
                ${!isWeekMode && !isCurrentMonth ? 'text-slate-300 dark:text-slate-600' : 'text-slate-700 dark:text-slate-200'}
                ${
                  isSelected
                    ? 'bg-blue-600 text-white font-bold shadow-sm shadow-blue-500/30'
                    : 'hover:bg-slate-900/5 dark:hover:bg-white/10'
                }
                ${!isSelected && isToday ? 'font-bold text-blue-600 dark:text-blue-400 ring-1 ring-blue-400/50 bg-blue-500/10' : ''}
              `}
            >
              {format(day, 'd')}
              {eventExists && (
                <span
                  className={`absolute bottom-1 w-1.5 h-1.5 rounded-full ${
                    isSelected ? 'bg-white' : 'bg-blue-500 dark:bg-blue-400'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
