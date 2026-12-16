import React, { useState } from 'react';
import { SportEvent } from '@/types.ts';
import { Shuffle, RefreshCw, Trophy, Pencil, Check, X } from 'lucide-react';
import { ScoreEditor } from './ScoreEditor';
import { GameHistory } from './GameHistory';
import type { TeamManagement } from './hooks/useTeamManagement';
import type { ScoreTracking } from './hooks/useScoreTracking';

interface TeamSectionProps {
  event: SportEvent;
  teamManagement: TeamManagement;
  scoreTracking: ScoreTracking;
  onSelectUser?: (userId: string) => void;
}

export const TeamSection: React.FC<TeamSectionProps> = ({
  event,
  teamManagement,
  scoreTracking,
  onSelectUser,
}) => {
  const [isShuffling, setIsShuffling] = useState(false);

  const handleShuffle = async () => {
    setIsShuffling(true);
    try {
      await teamManagement.shuffleTeams();
    } finally {
      setTimeout(() => setIsShuffling(false), 400);
    }
  };

  if (!event.teams || !Array.isArray(event.teams) || event.teams.length < 2) return null;

  return (
    <div className="bg-white/90 dark:bg-slate-800/80 rounded-2xl border border-slate-200/80 dark:border-white/10 p-4 shadow-sm">
      <div className="flex items-center justify-between mb-3 gap-2">
        <h3 className="text-lg font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
          <Shuffle size={18} className="text-indigo-500 dark:text-indigo-400" />
          Rozdělení do týmů
          {(event.gameHistory?.length || 0) > 0 && (
            <span className="text-xs font-normal text-slate-400 dark:text-slate-500">
              Hra {(event.gameHistory?.length || 0) + 1}
            </span>
          )}
        </h3>
        <button
          type="button"
          onClick={handleShuffle}
          disabled={!teamManagement.canShuffleTeams || isShuffling}
          className="min-h-[36px] text-sm text-indigo-600 dark:text-indigo-300 hover:text-indigo-800 dark:hover:text-indigo-200 font-semibold flex items-center gap-1.5 bg-indigo-50 dark:bg-indigo-950/60 px-3 py-1.5 rounded-xl hover:bg-indigo-100 dark:hover:bg-indigo-900/60 border border-indigo-200/70 dark:border-indigo-700/50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          <RefreshCw size={14} className={isShuffling ? 'animate-spin' : ''} />
          {event.winningTeam !== undefined ? 'Nová hra' : 'Zamíchat'}
        </button>
      </div>

      {/* Team cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {event.teams.map((team, teamIdx) => {
          const isWinner = event.winningTeam === teamIdx;
          const teamName = event.teamNames?.[teamIdx] ?? `Tým ${teamIdx + 1}`;
          const isEditingThisTeam = teamManagement.editingTeamNameIdx === teamIdx;
          return (
            <div
              key={teamIdx}
              className={`rounded-xl border-2 p-3 transition-all ${
                isWinner
                  ? 'bg-green-50/90 dark:bg-green-950/40 border-green-400 dark:border-green-600 ring-1 ring-green-200 dark:ring-green-700/40'
                  : teamIdx === 0
                    ? 'bg-blue-50/80 dark:bg-blue-950/35 border-blue-200 dark:border-blue-800/60'
                    : 'bg-orange-50/80 dark:bg-orange-950/35 border-orange-200 dark:border-orange-800/60'
              }`}
            >
              <h4
                className={`text-sm font-bold mb-2 flex items-center gap-1.5 ${
                  isWinner
                    ? 'text-green-700 dark:text-green-300'
                    : teamIdx === 0
                      ? 'text-blue-700 dark:text-blue-300'
                      : 'text-orange-700 dark:text-orange-300'
                }`}
              >
                {isWinner && <Trophy size={14} />}
                {isEditingThisTeam ? (
                  <span className="flex items-center gap-1">
                    <input
                      type="text"
                      value={teamManagement.tempTeamName}
                      onChange={e => teamManagement.setTempTeamName(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') teamManagement.handleSaveTeamName();
                        if (e.key === 'Escape') teamManagement.handleCancelEditTeamName();
                      }}
                      className="w-24 px-2 py-1 text-sm border border-blue-300 dark:border-blue-500/60 rounded-lg focus:ring-1 focus:ring-blue-200 outline-none bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      autoFocus
                      data-testid={`team-name-input-${teamIdx}`}
                    />
                    <button
                      type="button"
                      onClick={teamManagement.handleSaveTeamName}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center text-green-600 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-950/50 rounded-lg cursor-pointer"
                      data-testid={`team-name-save-${teamIdx}`}
                      title="Uložit název týmu"
                    >
                      <Check size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={teamManagement.handleCancelEditTeamName}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg cursor-pointer"
                      data-testid={`team-name-cancel-${teamIdx}`}
                      title="Zrušit"
                    >
                      <X size={14} />
                    </button>
                  </span>
                ) : (
                  <span className="flex items-center gap-1 group/teamname">
                    <span>
                      {teamName} ({team.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => teamManagement.handleStartEditTeamName(teamIdx as 0 | 1)}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center opacity-100 md:opacity-0 md:group-hover/teamname:opacity-100 focus:opacity-100 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 rounded-lg transition-opacity cursor-pointer"
                      title="Přejmenovat tým"
                      data-testid={`team-name-edit-${teamIdx}`}
                    >
                      <Pencil size={12} />
                    </button>
                  </span>
                )}
                {isWinner && !isEditingThisTeam && (
                  <span className="text-xs font-normal ml-1">— Výherce</span>
                )}
              </h4>
              <div className="space-y-1.5">
                {team.map(p => (
                  <button
                    key={p.userId}
                    type="button"
                    onClick={() => onSelectUser?.(p.userId)}
                    className="w-full flex items-center gap-2 text-left p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer focus:outline-none"
                    title={`Zobrazit profil hráče ${p.name}`}
                    data-testid={`team-player-${p.userId}`}
                  >
                    {p.photoUrl ? (
                      <img
                        src={p.photoUrl}
                        alt={p.name}
                        className="w-6 h-6 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-[10px] font-bold text-slate-600 dark:text-slate-200 shrink-0">
                        {p.name
                          .split(' ')
                          .map(n => n[0])
                          .join('')
                          .slice(0, 2)
                          .toUpperCase()}
                      </div>
                    )}
                    <span className="text-sm text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 font-medium truncate">
                      {p.name}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Winner buttons */}
      {event.winningTeam === undefined && (
        <div className="grid grid-cols-2 gap-2 mt-3">
          {[0, 1].map(idx => {
            const btnTeamName = event.teamNames?.[idx] ?? `Tým ${idx + 1}`;
            return (
              <button
                type="button"
                key={idx}
                onClick={() => teamManagement.setWinner(idx as 0 | 1)}
                className="min-h-[40px] py-2 px-3 rounded-xl text-sm font-medium transition-all flex items-center justify-center gap-1.5 bg-slate-100 dark:bg-slate-700/70 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                data-testid={`winner-btn-${idx}`}
              >
                <Trophy size={14} />
                {btnTeamName} vyhrál
              </button>
            );
          })}
        </div>
      )}

      {/* Score tracking */}
      <ScoreEditor event={event} scoreTracking={scoreTracking} />

      {/* Winner announcement */}
      {event.winningTeam !== undefined && (
        <div className="mt-3 text-center text-sm text-green-600 dark:text-green-400 font-medium flex items-center justify-center gap-1.5">
          <Trophy size={14} />
          {event.teamNames?.[event.winningTeam] ?? `Tým ${event.winningTeam + 1}`} vyhrál! Klikněte
          „Nová hra" pro další kolo.
        </div>
      )}

      {/* Game History */}
      <GameHistory gameHistory={event.gameHistory || []} />
    </div>
  );
};
