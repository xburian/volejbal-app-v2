import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTeamManagement } from './useTeamManagement';
import { Participant, SportConfig, SportEvent } from '@/types.ts';

const sportConfig: SportConfig = {
  type: 'volejbal',
  label: 'Volejbal',
  maxPlayers: 12,
  minPlayers: 2,
  defaultCost: 1000,
  defaultLocation: 'Hala',
  teamSize: null,
};

const p = (id: string): Participant => ({
  userId: id,
  name: `Player ${id}`,
  status: 'joined',
  hasPaid: false,
});

describe('useTeamManagement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('initializes default teamNames when saving a team name and event.teamNames is missing', () => {
    const event: SportEvent = {
      id: 'e1',
      title: 'Volejbal',
      date: '2026-06-01',
      time: '18:00',
      location: 'Hala',
      totalCost: 1000,
      accountNumber: '',
      participants: [p('u1'), p('u2')],
      teams: [[{ userId: 'u1', name: 'Player u1' }], [{ userId: 'u2', name: 'Player u2' }]],
    };
    const onUpdate = vi.fn();

    const { result } = renderHook(() =>
      useTeamManagement({
        event,
        joinedParticipants: [p('u1'), p('u2')],
        sportConfig,
        allEvents: [event],
        onUpdate,
        onScoreReset: vi.fn(),
      })
    );

    act(() => {
      result.current.handleStartEditTeamName(0);
    });
    act(() => {
      result.current.setTempTeamName('Smečaři');
    });
    act(() => {
      result.current.handleSaveTeamName();
    });

    expect(onUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        teamNames: ['Smečaři', 'Tým 2'],
      })
    );
  });

  it('updates teams when a joined player is swapped for another (same length)', () => {
    const initialJoined = [p('u1'), p('u2')];
    const event: SportEvent = {
      id: 'e1',
      title: 'Volejbal',
      date: '2026-06-01',
      time: '18:00',
      location: 'Hala',
      totalCost: 1000,
      accountNumber: '',
      participants: initialJoined,
      teams: [[{ userId: 'u1', name: 'Player u1' }], [{ userId: 'u2', name: 'Player u2' }]],
      teamNames: ['Vlci', 'Orli'],
    };
    const onUpdate = vi.fn();

    const { rerender } = renderHook(
      ({ joined }) =>
        useTeamManagement({
          event,
          joinedParticipants: joined,
          sportConfig,
          allEvents: [event],
          onUpdate,
          onScoreReset: vi.fn(),
        }),
      { initialProps: { joined: initialJoined } }
    );

    expect(onUpdate).not.toHaveBeenCalled();

    // Swap u2 -> u3 (length remains 2)
    rerender({ joined: [p('u1'), p('u3')] });

    expect(onUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        teams: [
          [expect.objectContaining({ userId: 'u1' })],
          [expect.objectContaining({ userId: 'u3' })],
        ],
      })
    );
  });
});
