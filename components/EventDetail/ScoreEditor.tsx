import React from 'react';
import { SportEvent } from '@/types.ts';
import { Edit2, Check, X, Plus, Minus } from 'lucide-react';
import type { ScoreTracking } from './hooks/useScoreTracking';

interface ScoreEditorProps {
  event: SportEvent;
  scoreTracking: ScoreTracking;
}

export const ScoreEditor: React.FC<ScoreEditorProps> = ({ event, scoreTracking }) => (
  <div
    className="mt-3 bg-slate-50/90 dark:bg-slate-900/60 rounded-xl border border-slate-200/80 dark:border-white/10 p-3"
    data-testid="score-section"
  >
    <div className="flex items-center justify-between mb-2">
      <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
        Skóre setů
      </h4>
      {!scoreTracking.isEditingScore ? (
        <button
          type="button"
          onClick={scoreTracking.handleStartEditScore}
          className="min-h-[36px] text-xs text-indigo-600 dark:text-indigo-300 hover:text-indigo-800 dark:hover:text-indigo-200 font-semibold flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-950/60 transition-colors cursor-pointer"
          data-testid="score-edit-btn"
        >
          <Edit2 size={12} />
          {event.score ? 'Upravit' : 'Zadat skóre'}
        </button>
      ) : (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={scoreTracking.handleSaveScore}
            className="min-h-[36px] text-xs text-green-600 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-950/60 px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1 transition-colors cursor-pointer"
            data-testid="score-save-btn"
          >
            <Check size={13} />
            Uložit
          </button>
          <button
            type="button"
            onClick={scoreTracking.handleCancelScore}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center text-xs text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/60 rounded-lg font-medium transition-colors cursor-pointer"
            data-testid="score-cancel-btn"
            title="Zrušit"
          >
            <X size={14} />
          </button>
        </div>
      )}
    </div>

    {scoreTracking.isEditingScore ? (
      <div className="space-y-2">
        <div className="grid grid-cols-[auto_1fr_auto_1fr_auto] gap-2 items-center text-xs text-slate-500 dark:text-slate-400 font-medium">
          <span className="w-12" />
          <span className="text-center truncate">{event.teamNames?.[0] ?? 'Tým 1'}</span>
          <span />
          <span className="text-center truncate">{event.teamNames?.[1] ?? 'Tým 2'}</span>
          <span className="w-9" />
        </div>
        {scoreTracking.setScores.map(([s0, s1], idx) => (
          <div
            key={idx}
            className="grid grid-cols-[auto_1fr_auto_1fr_auto] gap-2 items-center"
            data-testid={`score-set-${idx}`}
          >
            <span className="text-xs font-bold text-slate-400 dark:text-slate-500 w-12">
              Set {idx + 1}
            </span>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder="0"
              value={s0}
              onChange={e => scoreTracking.handleSetScoreChange(idx, 0, e.target.value)}
              className="w-full px-2 py-1.5 min-h-[36px] text-sm text-center bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:ring-1 focus:ring-blue-400 outline-none placeholder:text-slate-300 dark:placeholder:text-slate-600"
              data-testid={`score-set-${idx}-team-0`}
            />
            <span className="text-xs text-slate-300 dark:text-slate-600 font-bold">:</span>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder="0"
              value={s1}
              onChange={e => scoreTracking.handleSetScoreChange(idx, 1, e.target.value)}
              className="w-full px-2 py-1.5 min-h-[36px] text-sm text-center bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:ring-1 focus:ring-blue-400 outline-none placeholder:text-slate-300 dark:placeholder:text-slate-600"
              data-testid={`score-set-${idx}-team-1`}
            />
            <button
              type="button"
              onClick={() => scoreTracking.handleRemoveSet(idx)}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center text-red-400 hover:text-red-600 dark:hover:text-red-300 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/60 transition-colors cursor-pointer"
              title="Odebrat set"
              data-testid={`score-remove-set-${idx}`}
            >
              <Minus size={14} />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={scoreTracking.handleAddSet}
          className="w-full min-h-[36px] py-1.5 text-xs text-indigo-600 dark:text-indigo-300 hover:text-indigo-800 dark:hover:text-indigo-200 font-semibold flex items-center justify-center gap-1 border border-dashed border-indigo-200 dark:border-indigo-700/60 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition-colors cursor-pointer"
          data-testid="score-add-set-btn"
        >
          <Plus size={12} />
          Přidat set
        </button>
      </div>
    ) : event.score && Array.isArray(event.score) && event.score.length > 0 ? (
      <div className="space-y-1.5">
        <div className="grid grid-cols-[auto_1fr_auto_1fr] gap-2 items-center text-xs text-slate-500 dark:text-slate-400 font-medium">
          <span className="w-12" />
          <span className="text-center truncate">{event.teamNames?.[0] ?? 'Tým 1'}</span>
          <span />
          <span className="text-center truncate">{event.teamNames?.[1] ?? 'Tým 2'}</span>
        </div>
        {event.score.map(([s0, s1], idx) => (
          <div
            key={idx}
            className="grid grid-cols-[auto_1fr_auto_1fr] gap-2 items-center"
            data-testid={`score-display-set-${idx}`}
          >
            <span className="text-xs font-bold text-slate-400 dark:text-slate-500 w-12">
              Set {idx + 1}
            </span>
            <span
              className={`text-sm text-center font-mono font-semibold ${
                s0 > s1 ? 'text-green-600 dark:text-green-400' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {s0}
            </span>
            <span className="text-xs text-slate-300 dark:text-slate-600 font-bold">:</span>
            <span
              className={`text-sm text-center font-mono font-semibold ${
                s1 > s0 ? 'text-green-600 dark:text-green-400' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {s1}
            </span>
          </div>
        ))}
        {(() => {
          const won0 = event.score!.filter(([a, b]) => a > b).length;
          const won1 = event.score!.filter(([a, b]) => b > a).length;
          return (
            <div className="pt-1.5 border-t border-slate-200 dark:border-white/10 flex justify-center gap-2 text-xs font-semibold">
              <span className={won0 > won1 ? 'text-green-600 dark:text-green-400' : 'text-slate-500 dark:text-slate-400'}>
                {won0}
              </span>
              <span className="text-slate-300 dark:text-slate-600">:</span>
              <span className={won1 > won0 ? 'text-green-600 dark:text-green-400' : 'text-slate-500 dark:text-slate-400'}>
                {won1}
              </span>
              <span className="text-slate-400 dark:text-slate-500 font-normal ml-1">na sety</span>
            </div>
          );
        })()}
      </div>
    ) : (
      <p className="text-xs text-slate-400 dark:text-slate-500 italic text-center py-1">
        Zatím žádné skóre.
      </p>
    )}
  </div>
);
