import { describe, it, expect } from 'vitest';
import { formatEventInvite, formatPaymentReminder, formatTeamsSummary } from './shareSummary';
import { SportEvent, SportConfig } from '../types';

const config: SportConfig = {
  type: 'volejbal',
  label: 'Volejbal',
  maxPlayers: 12,
  minPlayers: 6,
  defaultCost: 1200,
  defaultLocation: 'Hala',
  teamSize: null,
};

const baseEvent: SportEvent = {
  id: 'evt-42',
  title: 'Pondělní volejbal',
  date: '2026-05-18',
  time: '18:30',
  location: 'Sportovní hala Lužiny',
  totalCost: 1200,
  accountNumber: '123456789/0100',
  description: 'Vezměte s sebou síť a míče.',
  sportType: 'volejbal',
  participants: [
    { userId: 'u1', name: 'Alice', status: 'joined', hasPaid: true },
    { userId: 'u2', name: 'Bob', status: 'joined', hasPaid: false },
    { userId: 'u3', name: 'Carl', status: 'declined', hasPaid: false },
  ],
  guests: [
    { id: 'guest_1', name: 'Honza', invitedByUserId: 'u1', invitedByName: 'Alice', status: 'joined', hasPaid: false, createdAt: 100 },
  ],
};

describe('shareSummary', () => {
  it('formats event invite with weather, description, guest-aware headcount, and deep link', () => {
    const text = formatEventInvite(
      baseEvent,
      config,
      400,
      'https://volejbal.example.com/',
      { tempMax: 22.4, tempMin: 12, weatherCode: 0, precipChance: 10 },
    );

    expect(text).toContain('🏐 Pondělní volejbal');
    expect(text).toContain('18:30');
    expect(text).toContain('Sportovní hala Lužiny');
    expect(text).toContain('3/12');
    expect(text).toContain('400 Kč / os.');
    expect(text).toContain('Jasno, 22 °C');
    expect(text).toContain('Vezměte s sebou síť a míče.');
    expect(text).toContain('https://volejbal.example.com/?event=evt-42&view=detail');
  });

  it('formats payment reminder listing unpaid participants and guests', () => {
    const text = formatPaymentReminder(baseEvent, 400, '123456789/0100');

    expect(text).toContain('Pondělní volejbal');
    expect(text).toContain('400 Kč / os.');
    expect(text).toContain('123456789/0100');
    expect(text).toContain('Nezaplaceno (2): Bob, Honza (host – Alice)');
    expect(text).not.toContain('Carl');
  });

  it('formats teams summary with team names, members, sets, and winner', () => {
    const eventWithTeams: SportEvent = {
      ...baseEvent,
      teamNames: ['Vlci', 'Orli'],
      teams: [
        [{ userId: 'u1', name: 'Alice' }],
        [{ userId: 'u2', name: 'Bob' }],
      ],
      score: [[25, 21], [25, 19]],
      winningTeam: 0,
    };

    const text = formatTeamsSummary(eventWithTeams);
    expect(text).toContain('Vlci (1)');
    expect(text).toContain('• Alice');
    expect(text).toContain('Orli (1)');
    expect(text).toContain('• Bob');
    expect(text).toContain('25:21, 25:19');
    expect(text).toContain('Výherce: Vlci');
  });
});
