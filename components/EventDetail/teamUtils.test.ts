import { describe, it, expect } from 'vitest';
import { pickRandomTeamNames, updateTeamsForParticipantChange } from './teamUtils';
import { Participant, SportConfig, TEAM_COLOR_NAMES, TeamMember } from '@/types.ts';

const p = (id: string): Participant => ({
  userId: id,
  name: `Player ${id}`,
  status: 'joined',
  hasPaid: false,
});

const tm = (id: string): TeamMember => ({
  userId: id,
  name: `Player ${id}`,
});

const volleyballConfig: SportConfig = {
  type: 'volejbal',
  label: 'Volejbal',
  maxPlayers: 12,
  minPlayers: 6,
  defaultCost: 1000,
  defaultLocation: 'Hala',
  teamSize: null,
};

const tennisDoublesConfig: SportConfig = {
  type: 'tenis',
  label: 'Tenis',
  maxPlayers: 4,
  minPlayers: 2,
  defaultCost: 500,
  defaultLocation: 'Kurt',
  teamSize: 2,
};

describe('teamUtils', () => {
  describe('pickRandomTeamNames', () => {
    it('returns two distinct names from TEAM_COLOR_NAMES', () => {
      const [a, b] = pickRandomTeamNames();
      expect(a).not.toBe(b);
      expect(TEAM_COLOR_NAMES).toContain(a);
      expect(TEAM_COLOR_NAMES).toContain(b);
    });
  });

  describe('updateTeamsForParticipantChange', () => {
    it('returns null when currentTeams is undefined', () => {
      expect(updateTeamsForParticipantChange(undefined, [p('1'), p('2')], volleyballConfig)).toBeNull();
    });

    it('adds new joined player to the smaller team and removes departed player', () => {
      const current: [TeamMember[], TeamMember[]] = [[tm('1'), tm('2'), tm('3')], [tm('4')]];
      const updated = updateTeamsForParticipantChange(
        current,
        [p('1'), p('3'), p('4'), p('5')],
        volleyballConfig
      );
      expect(updated).toEqual([
        [tm('1'), tm('3')],
        [tm('4'), expect.objectContaining({ userId: '5', name: 'Player 5' })],
      ]);
    });

    it('respects sportConfig.teamSize cap when extra players join', () => {
      const current: [TeamMember[], TeamMember[]] = [
        [tm('1'), tm('2')],
        [tm('3'), tm('4')],
      ];
      const updated = updateTeamsForParticipantChange(
        current,
        [p('1'), p('2'), p('3'), p('4'), p('5'), p('6')],
        tennisDoublesConfig
      );
      expect(updated).not.toBeNull();
      expect(updated![0]).toHaveLength(2);
      expect(updated![1]).toHaveLength(2);
    });

    it('returns null if either team becomes empty even when other team has >= 2 players', () => {
      const current: [TeamMember[], TeamMember[]] = [
        [tm('1'), tm('2'), tm('3')],
        [tm('4')],
      ];
      // Player 4 leaves; team0 has 3, team1 has 0
      const updated = updateTeamsForParticipantChange(
        current,
        [p('1'), p('2'), p('3')],
        volleyballConfig
      );
      expect(updated).toBeNull();
    });

    it('returns null when total drops below minPlayers for fixed teamSize', () => {
      const current: [TeamMember[], TeamMember[]] = [
        [tm('1'), tm('2')],
        [tm('3'), tm('4')],
      ];
      const updated = updateTeamsForParticipantChange(
        current,
        [p('1'), p('2'), p('3')],
        tennisDoublesConfig
      );
      expect(updated).toBeNull();
    });
  });
});
