import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { useTeamManagement } from './useTeamManagement';
import { Participant, SportConfig, SportEvent } from '@/types.ts';

const sportConfig: SportConfig = {
  type: 'volejbal',
  label: 'Volejbal',
  maxPlayers: 12,
  minPlayers: 6,
  defaultCost: 1000,
  defaultLocation: 'Hala',
  teamSize: null,
};

const makeParticipants = (count: number): Participant[] =>
  Array.from({ length: count }, (_, i) => ({
    userId: `u${i + 1}`,
    name: `Hráč ${i + 1}`,
    status: 'joined',
    hasPaid: false,
  }));

const makeEvent = (overrides: Partial<SportEvent> = {}): SportEvent => ({
  id: 'evt-1',
  title: 'Volejbal',
  date: '2026-06-15',
  time: '18:00',
  location: 'Hala',
  totalCost: 1000,
  accountNumber: '123/0100',
  participants: [],
  ...overrides,
});

describe('useTeamManagement', () => {
  it('computes canShuffleTeams and minPlayersForTeams from sportConfig.teamSize', () => {
    const onUpdate = vi.fn();
    const onScoreReset = vi.fn();

    const { result: flexResult } = renderHook(() =>
      useTeamManagement({
        event: makeEvent(),
        joinedParticipants: makeParticipants(1),
        sportConfig,
        allEvents: [],
        onUpdate,
        onScoreReset,
      })
    );
    expect(flexResult.current.minPlayersForTeams).toBe(2);
    expect(flexResult.current.canShuffleTeams).toBe(false);

    const fixedConfig: SportConfig = { ...sportConfig, type: 'tenis', teamSize: 2 };
    const { result: fixedResult } = renderHook(() =>
      useTeamManagement({
        event: makeEvent({ teams: [[{ userId: 'u1', name: 'A' }], [{ userId: 'u2', name: 'B' }]] }),
        joinedParticipants: makeParticipants(4),
        sportConfig: fixedConfig,
        allEvents: [],
        onUpdate,
        onScoreReset,
      })
    );
    expect(fixedResult.current.minPlayersForTeams).toBe(4);
    expect(fixedResult.current.canShuffleTeams).toBe(true);
  });

  it('archives finished round to gameHistory when shuffling new teams', async () => {
    const onUpdate = vi.fn();
    const onScoreReset = vi.fn();
    const joined = makeParticipants(4);
    const existingTeams: any = [
      [{ userId: 'u1', name: 'Hráč 1' }, { userId: 'u2', name: 'Hráč 2' }],
      [{ userId: 'u3', name: 'Hráč 3' }, { userId: 'u4', name: 'Hráč 4' }],
    ];
    const event = makeEvent({
      teams: existingTeams,
      teamNames: ['Tým A', 'Tým B'],
      winningTeam: 0,
      score: [[25, 20]],
      participants: joined,
    });

    const { result } = renderHook(() =>
      useTeamManagement({
        event,
        joinedParticipants: joined,
        sportConfig,
        allEvents: [],
        onUpdate,
        onScoreReset,
      })
    );

    await act(async () => {
      await result.current.shuffleTeams();
    });

    expect(onScoreReset).toHaveBeenCalledTimes(1);
    const updated = onUpdate.mock.calls.at(-1)![0] as SportEvent;
    expect(updated.winningTeam).toBeUndefined();
    expect(updated.score).toBeUndefined();
    expect(updated.gameHistory).toHaveLength(1);
    expect(updated.gameHistory![0]).toMatchObject({
      teams: existingTeams,
      teamNames: ['Tým A', 'Tým B'],
      winningTeam: 0,
      score: [[25, 20]],
    });
  });

  it('sets winner and edits/cancels team names', () => {
    const onUpdate = vi.fn();
    const onScoreReset = vi.fn();
    const joined = makeParticipants(2);
    const event = makeEvent({
      teams: [[{ userId: 'u1', name: 'Hráč 1' }], [{ userId: 'u2', name: 'Hráč 2' }]],
      teamNames: ['Modří', 'Červení'],
      participants: joined,
    });

    const { result } = renderHook(() =>
      useTeamManagement({
        event,
        joinedParticipants: joined,
        sportConfig,
        allEvents: [],
        onUpdate,
        onScoreReset,
      })
    );

    act(() => {
      result.current.setWinner(1);
    });
    expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ winningTeam: 1 }));

    act(() => {
      result.current.handleStartEditTeamName(0);
    });
    expect(result.current.editingTeamNameIdx).toBe(0);
    expect(result.current.tempTeamName).toBe('Modří');

    act(() => {
      result.current.setTempTeamName('  Zlatí  ');
    });
    act(() => {
      result.current.handleSaveTeamName();
    });
    expect(onUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ teamNames: ['Zlatí', 'Červení'] }));
    expect(result.current.editingTeamNameIdx).toBeNull();

    act(() => {
      result.current.handleStartEditTeamName(1);
      result.current.handleCancelEditTeamName();
    });
    expect(result.current.editingTeamNameIdx).toBeNull();
    expect(result.current.tempTeamName).toBe('');
  });

  it('clears teams when joinedParticipants drop below minimum', () => {
    const onUpdate = vi.fn();
    const onScoreReset = vi.fn();
    const event = makeEvent({
      teams: [[{ userId: 'u1', name: 'Hráč 1' }], [{ userId: 'u2', name: 'Hráč 2' }]],
      teamNames: ['A', 'B'],
      winningTeam: 0,
    });

    renderHook(() =>
      useTeamManagement({
        event,
        joinedParticipants: makeParticipants(1),
        sportConfig,
        allEvents: [],
        onUpdate,
        onScoreReset,
      })
    );

    expect(onUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ teams: undefined, teamNames: undefined, winningTeam: undefined })
    );
  });

  it('uses random fallback when balanceTeams returns null and ignores empty team name saves', async () => {
    const balMod = await import('@/utils/teamBalancer.ts');
    const balSpy = vi.spyOn(balMod, 'balanceTeams').mockReturnValue(null);
    const onUpdate = vi.fn();
    const onScoreReset = vi.fn();
    const joined = makeParticipants(4);
    const event = makeEvent({
      teams: [[{ userId: 'u1', name: 'Hráč 1' }], [{ userId: 'u2', name: 'Hráč 2' }]],
      teamNames: ['Modří', 'Červení'],
      participants: joined,
    });

    const { result } = renderHook(() =>
      useTeamManagement({
        event,
        joinedParticipants: joined,
        sportConfig: { ...sportConfig, teamSize: 2 },
        allEvents: [],
        onUpdate,
        onScoreReset,
      })
    );

    await act(async () => {
      await result.current.shuffleTeams();
    });

    const updated = onUpdate.mock.calls.at(-1)![0] as SportEvent;
    expect(updated.teams![0]).toHaveLength(2);
    expect(updated.teams![1]).toHaveLength(2);

    // Also test flex split (teamSize: null) with odd 5 players when balanceTeams returns null
    const oddJoined = makeParticipants(5);
    const { result: oddFlex } = renderHook(() =>
      useTeamManagement({
        event: makeEvent({
          teams: [[{ userId: 'u1', name: 'Hráč 1' }], [{ userId: 'u2', name: 'Hráč 2' }]],
          participants: oddJoined,
        }),
        joinedParticipants: oddJoined,
        sportConfig,
        allEvents: [],
        onUpdate,
        onScoreReset,
      })
    );
    await act(async () => {
      await oddFlex.current.shuffleTeams();
    });
    const oddUpdated = onUpdate.mock.calls.at(-1)![0] as SportEvent;
    expect(oddUpdated.teams![0]).toHaveLength(3);
    expect(oddUpdated.teams![1]).toHaveLength(2);

    // Default team name fallback when event.teamNames is undefined
    act(() => {
      oddFlex.current.handleStartEditTeamName(1);
    });
    expect(oddFlex.current.tempTeamName).toBe('Tým 2');

    // Blank team name preserves existing name
    act(() => {
      result.current.handleStartEditTeamName(0);
      result.current.setTempTeamName('   ');
    });
    act(() => {
      result.current.handleSaveTeamName();
    });
    expect(onUpdate.mock.calls.at(-1)![0].teamNames).toEqual(['Modří', 'Červení']);

    balSpy.mockRestore();
  });
});
