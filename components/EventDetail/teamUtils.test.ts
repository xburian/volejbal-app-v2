import { describe, it, expect } from 'vitest';
import { pickRandomTeamNames, updateTeamsForParticipantChange } from './teamUtils';
import {
  TEAM_COLOR_NAMES,
  DEFAULT_SPORT_CONFIGS,
  SportConfig,
  Participant,
  maskAccountNumber,
  getDefaultMinPlayers,
  normalizeSportConfig,
  resolveSportConfig,
} from '@/types.ts';

const flexConfig: SportConfig = {
  type: 'volejbal',
  label: 'Volejbal',
  maxPlayers: 12,
  minPlayers: 6,
  defaultCost: 1000,
  defaultLocation: 'Hala',
  teamSize: null,
};

const fixedConfig: SportConfig = {
  type: 'tenis',
  label: 'Tenis',
  maxPlayers: 4,
  minPlayers: 2,
  defaultCost: 500,
  defaultLocation: 'Kurt',
  teamSize: 2,
};

const makeParticipant = (id: string): Participant => ({
  userId: id,
  name: `Hráč ${id}`,
  status: 'joined',
  hasPaid: false,
});

describe('teamUtils', () => {
  it('pickRandomTeamNames returns two distinct valid team names', () => {
    const [a, b] = pickRandomTeamNames();
    expect(TEAM_COLOR_NAMES).toContain(a);
    expect(TEAM_COLOR_NAMES).toContain(b);
    expect(a).not.toBe(b);
  });

  it('updateTeamsForParticipantChange returns null when currentTeams is undefined', () => {
    expect(updateTeamsForParticipantChange(undefined, [makeParticipant('u1')], flexConfig)).toBeNull();
  });

  it('keeps existing assignments, removes leavers, and adds new players to smaller team', () => {
    const currentTeams: [any[], any[]] = [
      [{ userId: 'u1', name: 'Hráč u1' }, { userId: 'u2', name: 'Hráč u2' }],
      [{ userId: 'u3', name: 'Hráč u3' }],
    ];
    // u2 leaves, u4 joins -> team0 has [u1] (len 1), team1 has [u3] (len 1) -> u4 goes to team0 (team0.length <= team1.length)
    const updated = updateTeamsForParticipantChange(
      currentTeams,
      [makeParticipant('u1'), makeParticipant('u3'), makeParticipant('u4')],
      flexConfig
    );
    expect(updated).not.toBeNull();
    expect(updated![0].map(m => m.userId)).toEqual(['u1', 'u4']);
    expect(updated![1].map(m => m.userId)).toEqual(['u3']);

    // If team0 is larger than team1, new player goes to team1
    const largerTeam0: [any[], any[]] = [
      [{ userId: 'u1', name: 'A' }, { userId: 'u2', name: 'B' }],
      [{ userId: 'u3', name: 'C' }],
    ];
    const updated2 = updateTeamsForParticipantChange(
      largerTeam0,
      [makeParticipant('u1'), makeParticipant('u2'), makeParticipant('u3'), makeParticipant('u4')],
      flexConfig
    );
    expect(updated2![0].map(m => m.userId)).toEqual(['u1', 'u2']);
    expect(updated2![1].map(m => m.userId)).toEqual(['u3', 'u4']);
  });

  it('returns null when remaining players drop below minimum for teamSize', () => {
    const currentTeams: [any[], any[]] = [
      [{ userId: 'u1', name: 'A' }, { userId: 'u2', name: 'B' }],
      [{ userId: 'u3', name: 'C' }, { userId: 'u4', name: 'D' }],
    ];
    // fixedConfig has teamSize: 2 => minPlayers: 4; with 3 remaining -> null
    expect(
      updateTeamsForParticipantChange(
        currentTeams,
        [makeParticipant('u1'), makeParticipant('u2'), makeParticipant('u3')],
        fixedConfig
      )
    ).toBeNull();

    // flexConfig has teamSize: null => minPlayers: 2; with 1 remaining -> null
    expect(
      updateTeamsForParticipantChange(currentTeams, [makeParticipant('u1')], flexConfig)
    ).toBeNull();
  });
});

describe('types helpers', () => {
  it('maskAccountNumber masks only strings longer than 8 characters', () => {
    expect(maskAccountNumber('12345678')).toBe('12345678');
    expect(maskAccountNumber('1234567')).toBe('1234567');
    expect(maskAccountNumber('123456789')).toBe('•••23456789');
  });

  it('getDefaultMinPlayers and normalizeSportConfig enforce boundaries', () => {
    expect(getDefaultMinPlayers()).toBe(6);
    expect(getDefaultMinPlayers('tenis')).toBe(2);
    expect(getDefaultMinPlayers('unknown' as any)).toBe(2);

    const clamped = normalizeSportConfig({
      type: 'volejbal',
      label: 'Volejbal',
      maxPlayers: 4,
      minPlayers: 10,
      defaultCost: 500,
      defaultLocation: 'Hala',
      teamSize: null,
    });
    expect(clamped.minPlayers).toBe(4);

    const zeroMin = normalizeSportConfig({
      type: 'volejbal',
      label: 'Volejbal',
      maxPlayers: 10,
      minPlayers: 0,
      defaultCost: 500,
      defaultLocation: 'Hala',
      teamSize: null,
    });
    expect(zeroMin.minPlayers).toBe(6);

    const resolvedDefault = resolveSportConfig(undefined, []);
    expect(resolvedDefault.type).toBe('volejbal');
    expect(resolvedDefault.minPlayers).toBe(6);

    const resolvedTenis = resolveSportConfig('tenis', DEFAULT_SPORT_CONFIGS);
    expect(resolvedTenis.type).toBe('tenis');
    expect(resolvedTenis.minPlayers).toBe(2);

    const customVolejbal = resolveSportConfig(undefined, [
      { type: 'tenis', label: 'T', maxPlayers: 4, minPlayers: 2, defaultCost: 100, defaultLocation: 'A', teamSize: 2 },
      { type: 'volejbal', label: 'V', maxPlayers: 8, minPlayers: 4, defaultCost: 100, defaultLocation: 'A', teamSize: null },
    ]);
    expect(customVolejbal.type).toBe('volejbal');
    expect(customVolejbal.maxPlayers).toBe(8);
  });
});
