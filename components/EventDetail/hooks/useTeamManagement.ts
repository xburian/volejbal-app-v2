import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { SportEvent, Participant, SportConfig, TeamMember, User, PlayerPosition } from '@/types.ts';
import { balanceTeams, computeTeamBalancePercent } from '@/utils/teamBalancer.ts';
import { pickRandomTeamNames, updateTeamsForParticipantChange } from '../teamUtils';

interface UseTeamManagementProps {
  event: SportEvent;
  joinedParticipants: Participant[];
  sportConfig: SportConfig;
  allEvents: SportEvent[];
  allUsers?: User[];
  onUpdate: (event: SportEvent) => void;
  onScoreReset: () => void;
}

export function useTeamManagement({
  event,
  joinedParticipants,
  sportConfig,
  allEvents,
  allUsers = [],
  onUpdate,
  onScoreReset,
}: UseTeamManagementProps) {
  const [editingTeamNameIdx, setEditingTeamNameIdx] = useState<0 | 1 | null>(null);
  const [tempTeamName, setTempTeamName] = useState('');
  const [isSwapMode, setIsSwapMode] = useState(false);
  const [selectedSwapMember, setSelectedSwapMember] = useState<{ teamIdx: 0 | 1; userId: string } | null>(null);

  const minPlayersForTeams = sportConfig.teamSize !== null ? sportConfig.teamSize * 2 : 2;
  const canShuffleTeams = joinedParticipants.length >= minPlayersForTeams;

  const userPositions = useMemo(() => {
    if (sportConfig.type !== 'volejbal' || allUsers.length === 0) return undefined;
    const map: Record<string, PlayerPosition> = {};
    for (const u of allUsers) {
      if (u.preferredPosition) map[u.id] = u.preferredPosition;
    }
    return map;
  }, [sportConfig.type, allUsers]);

  const shuffleTeams = useCallback(async () => {
    const teamSize = sportConfig.teamSize;

    const balanced = balanceTeams(joinedParticipants, allEvents, {
      teamSize,
      previousTeams: event.teams ?? null,
      userPositions,
    });

    let newTeams: [TeamMember[], TeamMember[]];
    if (balanced) {
      newTeams = balanced;
    } else {
      const shuffled = [...joinedParticipants].sort(() => Math.random() - 0.5);
      if (teamSize !== null) {
        newTeams = [
          shuffled.slice(0, teamSize).map(p => ({ userId: p.userId, name: p.name, photoUrl: p.photoUrl })),
          shuffled.slice(teamSize, teamSize * 2).map(p => ({ userId: p.userId, name: p.name, photoUrl: p.photoUrl })),
        ];
      } else {
        const mid = Math.ceil(shuffled.length / 2);
        newTeams = [
          shuffled.slice(0, mid).map(p => ({ userId: p.userId, name: p.name, photoUrl: p.photoUrl })),
          shuffled.slice(mid).map(p => ({ userId: p.userId, name: p.name, photoUrl: p.photoUrl })),
        ];
      }
    }

    const history = [...(event.gameHistory || [])];
    if (event.teams && event.winningTeam !== undefined) {
      history.push({ teams: event.teams, teamNames: event.teamNames, winningTeam: event.winningTeam, score: event.score });
    }

    const newTeamNames = pickRandomTeamNames();
    setIsSwapMode(false);
    setSelectedSwapMember(null);
    onScoreReset();
    onUpdate({ ...event, teams: newTeams, teamNames: newTeamNames, winningTeam: undefined, score: undefined, gameHistory: history });
  }, [sportConfig.teamSize, joinedParticipants, allEvents, event, userPositions, onScoreReset, onUpdate]);

  const setWinner = (teamIdx: 0 | 1) => {
    setIsSwapMode(false);
    setSelectedSwapMember(null);
    onUpdate({ ...event, winningTeam: teamIdx });
  };

  const handleStartEditTeamName = (idx: 0 | 1) => {
    setEditingTeamNameIdx(idx);
    setTempTeamName(event.teamNames?.[idx] ?? `Tým ${idx + 1}`);
  };

  const handleSaveTeamName = () => {
    if (editingTeamNameIdx === null || !event.teamNames) return;
    const newNames: [string, string] = [...event.teamNames] as [string, string];
    newNames[editingTeamNameIdx] = tempTeamName.trim() || newNames[editingTeamNameIdx];
    onUpdate({ ...event, teamNames: newNames });
    setEditingTeamNameIdx(null);
    setTempTeamName('');
  };

  const handleCancelEditTeamName = () => {
    setEditingTeamNameIdx(null);
    setTempTeamName('');
  };

  const handleToggleSwapMode = () => {
    if (event.winningTeam !== undefined) return;
    setIsSwapMode(prev => !prev);
    setSelectedSwapMember(null);
  };

  const handleSwapSelect = (teamIdx: 0 | 1, userId: string) => {
    if (event.winningTeam !== undefined || !event.teams) return;
    if (!selectedSwapMember) {
      setSelectedSwapMember({ teamIdx, userId });
      return;
    }
    if (selectedSwapMember.teamIdx === teamIdx && selectedSwapMember.userId === userId) {
      setSelectedSwapMember(null);
      return;
    }
    if (selectedSwapMember.teamIdx === teamIdx) {
      setSelectedSwapMember({ teamIdx, userId });
      return;
    }

    const nextTeam0 = [...event.teams[0]];
    const nextTeam1 = [...event.teams[1]];
    const firstTeam = selectedSwapMember.teamIdx === 0 ? nextTeam0 : nextTeam1;
    const secondTeam = teamIdx === 0 ? nextTeam0 : nextTeam1;

    const firstIdx = firstTeam.findIndex(m => m.userId === selectedSwapMember.userId);
    const secondIdx = secondTeam.findIndex(m => m.userId === userId);
    if (firstIdx !== -1 && secondIdx !== -1) {
      const tmp = firstTeam[firstIdx];
      firstTeam[firstIdx] = secondTeam[secondIdx];
      secondTeam[secondIdx] = tmp;
      onUpdate({ ...event, teams: [nextTeam0, nextTeam1] });
    }
    setSelectedSwapMember(null);
  };

  const balancePercent = useMemo(() => {
    if (!event.teams || event.teams.length < 2) return null;
    return computeTeamBalancePercent(event.teams, allEvents, joinedParticipants);
  }, [event.teams, allEvents, joinedParticipants]);

  // Reset swap mode when winner is set or event changes
  useEffect(() => {
    if (event.winningTeam !== undefined) {
      setIsSwapMode(false);
      setSelectedSwapMember(null);
    }
  }, [event.id, event.winningTeam]);

  // Auto-generate/update teams when event.id or joined participant IDs change
  const syncKey = `${event.id}:${joinedParticipants.map(p => p.userId).sort().join(',')}`;
  const lastSyncKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (lastSyncKeyRef.current === syncKey) return;
    lastSyncKeyRef.current = syncKey;

    const hasValidTeams = Array.isArray(event.teams) && event.teams.length >= 2;
    if (!hasValidTeams && joinedParticipants.length >= minPlayersForTeams) {
      shuffleTeams();
    } else if (hasValidTeams) {
      const updatedTeams = updateTeamsForParticipantChange(event.teams!, joinedParticipants, sportConfig);
      if (updatedTeams === null) {
        onUpdate({ ...event, teams: undefined, teamNames: undefined, winningTeam: undefined });
      } else {
        const currentIds = event.teams!.flatMap(t => t.map(m => m.userId)).sort().join(',');
        const newIds = updatedTeams.flatMap(t => t.map(m => m.userId)).sort().join(',');
        if (currentIds !== newIds) {
          onUpdate({ ...event, teams: updatedTeams });
        }
      }
    }
  }, [syncKey, event, joinedParticipants, sportConfig, minPlayersForTeams, shuffleTeams, onUpdate]);

  return {
    shuffleTeams,
    setWinner,
    handleStartEditTeamName,
    handleSaveTeamName,
    handleCancelEditTeamName,
    editingTeamNameIdx,
    tempTeamName,
    setTempTeamName,
    canShuffleTeams,
    minPlayersForTeams,
    isSwapMode,
    selectedSwapMember,
    handleToggleSwapMode,
    handleSwapSelect,
    balancePercent,
  };
}

export type TeamManagement = ReturnType<typeof useTeamManagement>;
