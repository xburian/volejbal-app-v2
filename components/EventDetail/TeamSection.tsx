import React, { useState } from 'react';
import { SportEvent } from '@/types.ts';
import { Shuffle, RefreshCw, Trophy, Pencil, Check, X, ArrowLeftRight, Copy } from 'lucide-react';
import { ScoreEditor } from './ScoreEditor';
import { GameHistory } from './GameHistory';
import type { TeamManagement } from './hooks/useTeamManagement';
import type { ScoreTracking } from './hooks/useScoreTracking';
import { formatTeamsSummary } from '@/utils/shareSummary';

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
  const [teamsCopied, setTeamsCopied] = useState(false);

  const handleShuffle = async () => {
    setIsShuffling(true);
    try {
      await teamManagement.shuffleTeams();
    } finally {
      setTimeout(() => setIsShuffling(false), 400);
    }
  };

  const handleCopyTeams = async () => {
    const text = formatTeamsSummary(event);
    try {
      await navigator.clipboard.writeText(text);
      setTeamsCopied(true);
      setTimeout(() => setTeamsCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  if (!event.teams || !Array.isArray(event.teams) || event.teams.length < 2) return null;

  const isSwapDisabled = event.winningTeam !== undefined;
  const isGuestMember = (userId: string) =>
    userId.startsWith('guest_') || Boolean(event.guests?.some(g => g.id === userId));

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="text-lg font-semibold text-slate-700 flex items-center gap-2">
            <Shuffle size={18} className="text-indigo-500" />
            Rozdělení do týmů
            {(event.gameHistory?.length || 0) > 0 && (
              <span className="text-xs font-normal text-slate-400">
                Hra {(event.gameHistory?.length || 0) + 1}
              </span>
            )}
          </h3>
          {teamManagement.balancePercent !== null && teamManagement.balancePercent !== undefined && (
            <span
              data-testid="team-balance-badge"
              className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full"
            >
              Vyváženost: {teamManagement.balancePercent} %
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={handleCopyTeams}
            data-testid="copy-teams-btn"
            className="text-xs text-slate-600 hover:text-blue-600 font-medium flex items-center gap-1 bg-slate-100 px-2.5 py-1.5 rounded-lg hover:bg-blue-50 transition-colors cursor-pointer"
          >
            {teamsCopied ? <Check size={13} className="text-green-600" /> : <Copy size={13} />}
            {teamsCopied ? 'Zkopírováno!' : 'Kopírovat týmy'}
          </button>

          {teamManagement.handleToggleSwapMode && (
            <button
              type="button"
              onClick={teamManagement.handleToggleSwapMode}
              disabled={isSwapDisabled}
              data-testid="toggle-swap-teams-btn"
              className={`text-xs font-medium flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                teamManagement.isSwapMode
                  ? 'bg-amber-500 text-white hover:bg-amber-600'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <ArrowLeftRight size={13} />
              {teamManagement.isSwapMode ? 'Hotovo' : 'Upravit týmy'}
            </button>
          )}

          <button
            onClick={handleShuffle}
            disabled={!teamManagement.canShuffleTeams || isShuffling}
            className="text-sm text-indigo-600 hover:text-indigo-800 font-medium flex items-center gap-1 bg-indigo-50 px-3 py-1.5 rounded-lg hover:bg-indigo-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <RefreshCw size={14} className={isShuffling ? 'animate-spin' : ''} />
            {event.winningTeam !== undefined ? 'Nová hra' : 'Zamíchat'}
          </button>
        </div>
      </div>

      {teamManagement.isSwapMode && (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 mb-3" data-testid="swap-mode-hint">
          {teamManagement.selectedSwapMember
            ? 'Nyní klepněte na hráče v druhém týmu pro prohození.'
            : 'Klepněte na hráče v jednom týmu a poté na hráče v druhém týmu pro prohození.'}
        </p>
      )}

      {/* Team cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {event.teams.map((team, teamIdx) => {
          const isWinner = event.winningTeam === teamIdx;
          const teamName = event.teamNames?.[teamIdx] ?? `Tým ${teamIdx + 1}`;
          const isEditingThisTeam = teamManagement.editingTeamNameIdx === teamIdx;
          return (
            <div key={teamIdx} className={`rounded-lg border-2 p-3 transition-all ${
              isWinner
                ? 'bg-green-50 border-green-400 ring-1 ring-green-200'
                : teamIdx === 0 ? 'bg-blue-50 border-blue-200' : 'bg-orange-50 border-orange-200'
            }`}>
              <h4 className={`text-sm font-bold mb-2 flex items-center gap-1.5 ${
                isWinner ? 'text-green-700' : teamIdx === 0 ? 'text-blue-700' : 'text-orange-700'
              }`}>
                {isWinner && <Trophy size={14} />}
                {isEditingThisTeam ? (
                  <span className="flex items-center gap-1">
                    <input
                      type="text"
                      value={teamManagement.tempTeamName}
                      onChange={e => teamManagement.setTempTeamName(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') teamManagement.handleSaveTeamName(); if (e.key === 'Escape') teamManagement.handleCancelEditTeamName(); }}
                      className="w-24 px-1.5 py-0.5 text-sm border border-blue-300 rounded focus:ring-1 focus:ring-blue-200 outline-none bg-white"
                      autoFocus
                      data-testid={`team-name-input-${teamIdx}`}
                    />
                    <button onClick={teamManagement.handleSaveTeamName} className="text-green-600 hover:bg-green-50 p-0.5 rounded" data-testid={`team-name-save-${teamIdx}`}>
                      <Check size={12} />
                    </button>
                    <button onClick={teamManagement.handleCancelEditTeamName} className="text-red-500 hover:bg-red-50 p-0.5 rounded" data-testid={`team-name-cancel-${teamIdx}`}>
                      <X size={12} />
                    </button>
                  </span>
                ) : (
                  <span className="flex items-center gap-1 group/teamname">
                    {teamName} ({team.length})
                    <button
                      onClick={() => teamManagement.handleStartEditTeamName(teamIdx as 0 | 1)}
                      className="opacity-0 group-hover/teamname:opacity-100 text-slate-400 hover:text-blue-600 p-0.5 rounded transition-opacity"
                      title="Přejmenovat tým"
                      data-testid={`team-name-edit-${teamIdx}`}
                    >
                      <Pencil size={10} />
                    </button>
                  </span>
                )}
                {isWinner && !isEditingThisTeam && <span className="text-xs font-normal ml-1">— Výherce</span>}
              </h4>
              <div className="space-y-1.5">
                {team.map(p => {
                  const isGuest = isGuestMember(p.userId);
                  const isSelectedForSwap =
                    teamManagement.isSwapMode &&
                    teamManagement.selectedSwapMember?.teamIdx === teamIdx &&
                    teamManagement.selectedSwapMember?.userId === p.userId;

                  return (
                    <button
                      key={p.userId}
                      type="button"
                      onClick={() => {
                        if (teamManagement.isSwapMode) {
                          teamManagement.handleSwapSelect?.(teamIdx as 0 | 1, p.userId);
                        } else if (!isGuest) {
                          onSelectUser?.(p.userId);
                        }
                      }}
                      className={`w-full flex items-center gap-2 text-left p-1 rounded-md transition-colors focus:outline-none ${
                        isSelectedForSwap
                          ? 'bg-amber-100 ring-2 ring-amber-400'
                          : isGuest && !teamManagement.isSwapMode
                            ? 'cursor-default'
                            : 'hover:bg-black/5 cursor-pointer'
                      }`}
                      title={
                        teamManagement.isSwapMode
                          ? `Vybrat ${p.name} pro prohození`
                          : isGuest
                            ? `${p.name} (Host)`
                            : `Zobrazit profil hráče ${p.name}`
                      }
                      data-testid={`team-player-${p.userId}`}
                    >
                      {p.photoUrl ? (
                        <img src={p.photoUrl} alt={p.name} className="w-6 h-6 rounded-full object-cover shrink-0" />
                      ) : (
                        <div className="w-6 h-6 rounded-full bg-slate-200 flex items-center justify-center text-[10px] font-bold text-slate-600 shrink-0">
                          {p.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <span className="text-sm text-slate-700 hover:text-blue-600 font-medium truncate">{p.name}</span>
                    </button>
                  );
                })}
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
                key={idx}
                onClick={() => teamManagement.setWinner(idx as 0 | 1)}
                className="py-2 px-3 rounded-lg text-sm font-medium transition-all flex items-center justify-center gap-1.5 bg-slate-100 text-slate-600 hover:bg-slate-200"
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
        <div className="mt-3 text-center text-sm text-green-600 font-medium flex items-center justify-center gap-1.5">
          <Trophy size={14} />
          {event.teamNames?.[event.winningTeam] ?? `Tým ${event.winningTeam + 1}`} vyhrál! Klikněte „Nová hra" pro další kolo.
        </div>
      )}

      {/* Game History */}
      <GameHistory gameHistory={event.gameHistory || []} />
    </div>
  );
};
