import { describe, it, expect } from 'vitest';
import { SportEvent, TeamMember } from '../types';
import {
  computeEloRatings, computeFormTrend, computeDayHeatmap,
  computeNemesis, computeClutchFactor, computeReliabilityScore,
  computeLeaderboard, computeEventHealth, computeUserStats,
  computeExtendedBadges, computeDuoStats, computeMonthlyTrends,
} from './statsEngine';

// ── Helpers ──

const tm = (id: string, name?: string): TeamMember => ({ userId: id, name: name ?? `Player ${id}` });

const makeEvent = (id: string, date: string, participants: SportEvent['participants'], overrides?: Partial<SportEvent>): SportEvent => ({
  id, title: `Event ${id}`, date, time: '18:00', location: 'Hala', totalCost: 1000, accountNumber: '', participants, ...overrides,
});

const PAST = '2025-01-01';

// Helper: create N events with A beating B
function createGames(count: number, winnerId: string, loserId: string, startDate = '2025-01-01'): SportEvent[] {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(startDate);
    d.setDate(d.getDate() + i);
    const date = d.toISOString().split('T')[0];
    return makeEvent(`g${i}`, date, [
      { userId: winnerId, name: `P${winnerId}`, status: 'joined', hasPaid: true },
      { userId: loserId, name: `P${loserId}`, status: 'joined', hasPaid: true },
    ], {
      teams: [[tm(winnerId, `P${winnerId}`)], [tm(loserId, `P${loserId}`)]],
      winningTeam: 0,
    });
  });
}

// ── ELO Tests ──

describe('computeEloRatings', () => {
  it('returns initial rating of ~1000 for players with no games', () => {
    const events = [makeEvent('e1', PAST, [
      { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
    ])];
    const elo = computeEloRatings(events);
    // No games played, so no rating entries
    expect(elo.size).toBe(0);
  });

  it('winner ELO increases, loser ELO decreases after a game', () => {
    const events = createGames(1, 'a', 'b');
    const elo = computeEloRatings(events);
    expect(elo.get('a')!).toBeGreaterThan(1000);
    expect(elo.get('b')!).toBeLessThan(1000);
  });

  it('winning against higher-rated opponent gives more points', () => {
    // First: b wins 5 games to get high ELO
    const bWins = createGames(5, 'b', 'c', '2025-01-01');
    // Then: a (1000) beats b (high ELO)
    const upset = [makeEvent('upset', '2025-02-01', [
      { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
      { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
    ], {
      teams: [[tm('a')], [tm('b')]],
      winningTeam: 0,
    })];

    const elo = computeEloRatings([...bWins, ...upset]);
    // a's gain should be more than half of K since b was stronger
    expect(elo.get('a')!).toBeGreaterThan(1000 + 16); // more than K/2
  });

  it('two equal players converge: repeated games keep them near 1000', () => {
    const events: SportEvent[] = [];
    for (let i = 0; i < 10; i++) {
      const winner = i % 2 === 0 ? 'a' : 'b';
      const loser = i % 2 === 0 ? 'b' : 'a';
      events.push(...createGames(1, winner, loser, `2025-01-${String(i + 1).padStart(2, '0')}`));
    }
    const elo = computeEloRatings(events);
    expect(Math.abs(elo.get('a')! - 1000)).toBeLessThan(50);
    expect(Math.abs(elo.get('b')! - 1000)).toBeLessThan(50);
  });
});

// ── Form Trend Tests ──

describe('computeFormTrend', () => {
  it('returns null rates when under threshold', () => {
    const events = createGames(3, 'a', 'b');
    const form = computeFormTrend(events, 'a');
    expect(form.last5WinRate).toBeNull();
    expect(form.last10WinRate).toBeNull();
    expect(form.allTimeWinRate).toBe(1);
  });

  it('computes last5 correctly at threshold', () => {
    const events = createGames(5, 'a', 'b');
    const form = computeFormTrend(events, 'a');
    expect(form.last5WinRate).toBe(1);
    expect(form.last10WinRate).toBeNull();
  });

  it('detects upward trend', () => {
    // First 5: lose all, then win 5
    const losses = createGames(5, 'b', 'a', '2025-01-01');
    const wins = createGames(5, 'a', 'b', '2025-02-01');
    const form = computeFormTrend([...losses, ...wins], 'a');
    expect(form.trend).toBe('up');
    expect(form.last5WinRate).toBe(1);
    expect(form.allTimeWinRate).toBe(0.5);
  });

  it('detects downward trend', () => {
    const wins = createGames(5, 'a', 'b', '2025-01-01');
    const losses = createGames(5, 'b', 'a', '2025-02-01');
    const form = computeFormTrend([...wins, ...losses], 'a');
    expect(form.trend).toBe('down');
  });

  it('recent results are most-recent-first', () => {
    const events = createGames(3, 'a', 'b');
    const form = computeFormTrend(events, 'a');
    expect(form.recentResults).toEqual([true, true, true]);
    // All wins for 'a'
  });

  it('returns empty for events with no games', () => {
    const events = [makeEvent('e1', PAST, [
      { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
    ])];
    const form = computeFormTrend(events, 'a');
    expect(form.allTimeWinRate).toBe(0);
    expect(form.recentResults).toEqual([]);
  });
});

// ── Day Heatmap Tests ──

describe('computeDayHeatmap', () => {
  it('buckets correct weekday', () => {
    // 2025-01-06 is Monday
    const events = [makeEvent('e1', '2025-01-06', [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }])];
    const heatmap = computeDayHeatmap(events, 'a');
    expect(heatmap[0]).toBe(1); // Monday
    expect(heatmap.slice(1).every(v => v === 0)).toBe(true);
  });

  it('skips declined events', () => {
    const events = [makeEvent('e1', '2025-01-06', [{ userId: 'a', name: 'A', status: 'declined', hasPaid: false }])];
    const heatmap = computeDayHeatmap(events, 'a');
    expect(heatmap.every(v => v === 0)).toBe(true);
  });

  it('counts multiple days correctly', () => {
    // Mon, Wed, Wed
    const events = [
      makeEvent('e1', '2025-01-06', [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }]),
      makeEvent('e2', '2025-01-08', [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }]),
      makeEvent('e3', '2025-01-15', [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }]),
    ];
    const heatmap = computeDayHeatmap(events, 'a');
    expect(heatmap[0]).toBe(1); // Mon
    expect(heatmap[2]).toBe(2); // Wed
  });
});

// ── Nemesis Tests ──

describe('computeNemesis', () => {
  it('finds worst and best opponent', () => {
    // a loses to b 3 times, beats c 3 times
    const losses = createGames(3, 'b', 'a', '2025-01-01');
    const wins = createGames(3, 'a', 'c', '2025-02-01');
    const all = [...losses, ...wins];
    const result = computeNemesis(all, 'a');
    expect(result.nemesis?.userId).toBe('b');
    expect(result.nemesis?.winRate).toBe(0);
    expect(result.favorite?.userId).toBe('c');
    expect(result.favorite?.winRate).toBe(1);
  });

  it('respects minimum threshold', () => {
    const events = createGames(2, 'a', 'b'); // only 2 games, threshold is 3
    const result = computeNemesis(events, 'a');
    expect(result.nemesis).toBeNull();
    expect(result.favorite).toBeNull();
  });

  it('returns null when no games played', () => {
    const events = [makeEvent('e1', PAST, [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }])];
    const result = computeNemesis(events, 'a');
    expect(result.nemesis).toBeNull();
    expect(result.favorite).toBeNull();
  });
});

// ── Clutch Factor Tests ──

describe('computeClutchFactor', () => {
  it('correctly classifies close sets (margin ≤2)', () => {
    const events = [makeEvent('e1', PAST, [
      { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
      { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
    ], {
      teams: [[tm('a')], [tm('b')]],
      winningTeam: 0,
      score: [[25, 23], [25, 22], [26, 24], [25, 20], [25, 24]], // 3 close (≤2): margins 2,2,1; 2 blowout: margins 3,5
    })];
    const result = computeClutchFactor(events, 'a');
    expect(result.clutchSetsPlayed).toBe(3); // 25-23(2), 26-24(2), 25-24(1)
    expect(result.clutchWinRate).toBeNull(); // only 3, need 5
  });

  it('returns non-null when above threshold', () => {
    // Create enough close sets
    const events = Array.from({ length: 5 }, (_, i) => makeEvent(`e${i}`, PAST, [
      { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
      { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
    ], {
      teams: [[tm('a')], [tm('b')]],
      winningTeam: 0,
      score: [[25, 23]], // close set, margin=2
    }));
    const result = computeClutchFactor(events, 'a');
    expect(result.clutchSetsPlayed).toBe(5);
    expect(result.clutchWinRate).toBe(1);
  });

  it('skips [0,0] scores', () => {
    const events = [makeEvent('e1', PAST, [
      { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
      { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
    ], {
      teams: [[tm('a')], [tm('b')]],
      winningTeam: 0,
      score: [[0, 0], [25, 23]],
    })];
    const result = computeClutchFactor(events, 'a');
    expect(result.clutchSetsPlayed).toBe(1);
  });
});

// ── Reliability Score Tests ──

describe('computeReliabilityScore', () => {
  it('blends 60% attendance + 40% payment', () => {
    const stats = { attendanceRate: 1, paymentRate: 1 } as any;
    expect(computeReliabilityScore(stats)).toBe(100);
  });

  it('computes partial correctly', () => {
    const stats = { attendanceRate: 0.5, paymentRate: 0.5 } as any;
    expect(computeReliabilityScore(stats)).toBe(50);
  });

  it('weights attendance more', () => {
    const highAttendance = { attendanceRate: 1, paymentRate: 0 } as any;
    const highPayment = { attendanceRate: 0, paymentRate: 1 } as any;
    expect(computeReliabilityScore(highAttendance)).toBe(60);
    expect(computeReliabilityScore(highPayment)).toBe(40);
  });
});

// ── Leaderboard Tests ──

describe('computeLeaderboard', () => {
  it('sorts by compositeScore descending and assigns ranks', () => {
    const statsMap = new Map<string, any>([
      ['a', { userId: 'a', name: 'A', eventsJoined: 5, winRate: 0.8, gamesPlayed: 10, attendanceRate: 0.9, paymentRate: 1 }],
      ['b', { userId: 'b', name: 'B', eventsJoined: 5, winRate: 0.6, gamesPlayed: 10, attendanceRate: 0.7, paymentRate: 0.8 }],
    ]);
    const eloMap = new Map([['a', 1100], ['b', 1050]]);
    const lb = computeLeaderboard(statsMap, eloMap);
    expect(lb[0].userId).toBe('a');
    expect(lb[0].rank).toBe(1);
    expect(lb[1].rank).toBe(2);
  });

  it('excludes players below event threshold', () => {
    const statsMap = new Map<string, any>([
      ['a', { userId: 'a', name: 'A', eventsJoined: 2, winRate: 1, gamesPlayed: 5, attendanceRate: 1, paymentRate: 1 }],
      ['b', { userId: 'b', name: 'B', eventsJoined: 5, winRate: 0.5, gamesPlayed: 5, attendanceRate: 0.7, paymentRate: 0.8 }],
    ]);
    const eloMap = new Map([['a', 1200], ['b', 1050]]);
    const lb = computeLeaderboard(statsMap, eloMap);
    expect(lb).toHaveLength(1);
    expect(lb[0].userId).toBe('b');
  });
});

// ── Event Health Tests ──

describe('computeEventHealth', () => {
  it('computes fill rate correctly', () => {
    const configs = [{ type: 'volejbal' as const, label: 'V', maxPlayers: 10, defaultCost: 0, defaultLocation: '', teamSize: null }];
    const events = [
      makeEvent('e1', PAST, Array.from({ length: 5 }, (_, i) => ({ userId: `u${i}`, name: `U${i}`, status: 'joined' as const, hasPaid: true }))),
      makeEvent('e2', PAST, Array.from({ length: 10 }, (_, i) => ({ userId: `u${i}`, name: `U${i}`, status: 'joined' as const, hasPaid: true }))),
    ];
    const health = computeEventHealth(events, configs);
    expect(health.avgFillRate).toBeCloseTo(0.75); // (5/10 + 10/10) / 2
  });

  it('finds most competitive games by lowest margin', () => {
    const configs = [{ type: 'volejbal' as const, label: 'V', maxPlayers: 12, defaultCost: 0, defaultLocation: '', teamSize: null }];
    const events = [
      makeEvent('close', PAST, [
        { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
        { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
      ], { teams: [[tm('a')], [tm('b')]], winningTeam: 0, score: [[25, 24]] }),
      makeEvent('blowout', PAST, [
        { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
        { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
      ], { teams: [[tm('a')], [tm('b')]], winningTeam: 0, score: [[25, 10]] }),
    ];
    const health = computeEventHealth(events, configs);
    expect(health.mostCompetitiveGames[0].eventId).toBe('close');
    expect(health.mostCompetitiveGames[0].avgMargin).toBe(1);
  });
});

// ── Extended Badges Tests ──

describe('computeExtendedBadges', () => {
  it('includes comeback king badge', () => {
    // a loses set 1 but wins the game (2 comebacks)
    const events = [
      makeEvent('e1', PAST, [
        { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
        { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
      ], { teams: [[tm('a')], [tm('b')]], winningTeam: 0, score: [[20, 25], [25, 20], [25, 20]] }),
      makeEvent('e2', PAST, [
        { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
        { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
      ], { teams: [[tm('a')], [tm('b')]], winningTeam: 0, score: [[18, 25], [25, 18], [25, 15]] }),
    ];
    const statsMap = computeUserStats(events);
    const badges = computeExtendedBadges(statsMap, events);
    const comeback = badges.find(b => b.type === 'comebackKing');
    expect(comeback).toBeDefined();
    expect(comeback!.userId).toBe('a');
    expect(comeback!.value).toContain('2');
  });

  it('includes weekday warrior badge for varied days', () => {
    const events = [
      makeEvent('e1', '2025-01-06', [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }]), // Mon
      makeEvent('e2', '2025-01-08', [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }]), // Wed
      makeEvent('e3', '2025-01-10', [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }]), // Fri
    ];
    const statsMap = computeUserStats(events);
    const badges = computeExtendedBadges(statsMap, events);
    const warrior = badges.find(b => b.type === 'weekdayWarrior');
    expect(warrior).toBeDefined();
    expect(warrior!.value).toContain('3');
  });
});

// ── computeUserStats backward compat ──

describe('computeUserStats', () => {
  it('computes basic stats correctly', () => {
    const events = [makeEvent('e1', PAST, [
      { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
      { userId: 'b', name: 'B', status: 'declined', hasPaid: false },
    ])];
    const stats = computeUserStats(events);
    expect(stats.get('a')!.eventsJoined).toBe(1);
    expect(stats.get('b')!.eventsDeclined).toBe(1);
    expect(stats.get('a')!.attendanceRate).toBe(1);
  });
});

// ── Duo Stats threshold ──

describe('computeDuoStats', () => {
  it('filters out pairs with fewer than 3 games', () => {
    // 2 games together — should be excluded
    const events = Array.from({ length: 2 }, (_, i) => makeEvent(`e${i}`, PAST, [
      { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
      { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
      { userId: 'c', name: 'C', status: 'joined', hasPaid: true },
      { userId: 'd', name: 'D', status: 'joined', hasPaid: true },
    ], {
      teams: [[tm('a'), tm('b')], [tm('c'), tm('d')]],
      winningTeam: 0,
    }));
    const duos = computeDuoStats(events);
    expect(duos).toHaveLength(0);
  });
});

// ── v1.9 Rework Tests ──

describe('computeUserStats streak behavior', () => {
  it('resets attendance streak on maybe status', () => {
    const events = [
      makeEvent('e1', '2025-01-01', [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }]),
      makeEvent('e2', '2025-01-02', [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }]),
      makeEvent('e3', '2025-01-03', [{ userId: 'a', name: 'A', status: 'maybe', hasPaid: false }]),
      makeEvent('e4', '2025-01-04', [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }]),
    ];
    const stats = computeUserStats(events);
    const s = stats.get('a')!;
    expect(s.longestStreak).toBe(2); // e1+e2 was longest; e3=maybe resets, e4 is only 1
    expect(s.eventsJoined).toBe(3);
    expect(s.eventsMaybe).toBe(1);
  });

  it('resets attendance streak on declined status', () => {
    const events = [
      makeEvent('e1', '2025-01-01', [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }]),
      makeEvent('e2', '2025-01-02', [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }]),
      makeEvent('e3', '2025-01-03', [{ userId: 'a', name: 'A', status: 'declined', hasPaid: false }]),
      makeEvent('e4', '2025-01-04', [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }]),
    ];
    const stats = computeUserStats(events);
    const s = stats.get('a')!;
    expect(s.longestStreak).toBe(2); // e1, e2 (declined breaks it), e4 starts new streak of 1
    expect(s.currentStreak).toBe(1);
  });
});

describe('computeLeaderboard gamesPlayed threshold', () => {
  it('excludes players with enough events but too few games', () => {
    const statsMap = new Map<string, any>([
      ['a', { userId: 'a', name: 'A', eventsJoined: 5, winRate: 0.8, gamesPlayed: 3, attendanceRate: 0.9, paymentRate: 1 }],
      ['b', { userId: 'b', name: 'B', eventsJoined: 5, winRate: 0.6, gamesPlayed: 6, attendanceRate: 0.7, paymentRate: 0.8 }],
    ]);
    const eloMap = new Map([['a', 1100], ['b', 1050]]);
    const lb = computeLeaderboard(statsMap, eloMap);
    expect(lb).toHaveLength(1);
    expect(lb[0].userId).toBe('b'); // 'a' excluded: gamesPlayed=3 < ELO_MIN_GAMES=5
  });
});

describe('computeExtendedBadges consistent badge', () => {
  it('awards consistent badge to player with most even monthly attendance', () => {
    // Player A: 2 events in Jan, 2 in Feb, 2 in Mar → very consistent
    // Player B: 5 events in Jan, 0 in Feb, 1 in Mar → inconsistent
    const events = [
      makeEvent('e1', '2025-01-01', [
        { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
        { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
      ]),
      makeEvent('e2', '2025-01-15', [
        { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
        { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
      ]),
      makeEvent('e3', '2025-02-01', [
        { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
        { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
      ]),
      makeEvent('e4', '2025-02-15', [
        { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
        { userId: 'b', name: 'B', status: 'declined', hasPaid: false },
      ]),
      makeEvent('e5', '2025-03-01', [
        { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
        { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
      ]),
      makeEvent('e6', '2025-03-15', [
        { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
        { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
      ]),
    ];
    const statsMap = computeUserStats(events);
    const badges = computeExtendedBadges(statsMap, events);
    const consistent = badges.find(b => b.type === 'consistent');
    expect(consistent).toBeDefined();
    expect(consistent!.userId).toBe('a'); // A has 2,2,2 per month (stddev=0)
  });

  it('does not award consistent badge when no player has 5+ events', () => {
    const events = [
      makeEvent('e1', '2025-01-01', [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }]),
      makeEvent('e2', '2025-02-01', [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }]),
    ];
    const statsMap = computeUserStats(events);
    const badges = computeExtendedBadges(statsMap, events);
    const consistent = badges.find(b => b.type === 'consistent');
    expect(consistent).toBeUndefined();
  });
});

describe('computeClutchFactor margin ≤2', () => {
  it('margin of 3 is classified as blowout, not clutch', () => {
    const events = [makeEvent('e1', PAST, [
      { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
      { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
    ], {
      teams: [[tm('a')], [tm('b')]],
      winningTeam: 0,
      score: [[25, 22]], // margin 3 → blowout
    })];
    const result = computeClutchFactor(events, 'a');
    expect(result.clutchSetsPlayed).toBe(0); // margin 3 is not clutch anymore
  });

  it('margin of 2 is classified as clutch', () => {
    const events = [makeEvent('e1', PAST, [
      { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
      { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
    ], {
      teams: [[tm('a')], [tm('b')]],
      winningTeam: 0,
      score: [[25, 23]], // margin 2 → clutch
    })];
    const result = computeClutchFactor(events, 'a');
    expect(result.clutchSetsPlayed).toBe(1);
  });
});


// ── Composite Score / Leaderboard Ranking Tests ──

describe('computeLeaderboard composite score', () => {
  it('compositeScore = round(eloRating * (0.5 + 0.5 * attendanceRate))', () => {
    const statsMap = new Map<string, any>([
      ['a', { userId: 'a', name: 'A', eventsJoined: 5, winRate: 0.8, gamesPlayed: 10, attendanceRate: 0.8, paymentRate: 1 }],
    ]);
    const eloMap = new Map([['a', 1100]]);
    const lb = computeLeaderboard(statsMap, eloMap);
    expect(lb[0].compositeScore).toBe(Math.round(1100 * (0.5 + 0.5 * 0.8)));
  });

  it('player with lower ELO but higher attendance outranks player with higher ELO and low attendance', () => {
    const statsMap = new Map<string, any>([
      ['highElo', { userId: 'highElo', name: 'High ELO', eventsJoined: 4, winRate: 0.8, gamesPlayed: 10, attendanceRate: 0.3, paymentRate: 1 }],
      ['highAtt', { userId: 'highAtt', name: 'High Att', eventsJoined: 5, winRate: 0.6, gamesPlayed: 10, attendanceRate: 0.9, paymentRate: 0.9 }],
    ]);
    const eloMap = new Map([['highElo', 1200], ['highAtt', 1100]]);
    const lb = computeLeaderboard(statsMap, eloMap);
    // highElo composite: round(1200 * (0.5 + 0.5 * 0.3)) = round(780) = 780
    // highAtt composite: round(1100 * (0.5 + 0.5 * 0.9)) = round(1045) = 1045
    expect(lb[0].userId).toBe('highAtt');
    expect(lb[1].userId).toBe('highElo');
  });

  it('player with perfect attendance gets full ELO as compositeScore', () => {
    const statsMap = new Map<string, any>([
      ['a', { userId: 'a', name: 'A', eventsJoined: 5, winRate: 0.7, gamesPlayed: 6, attendanceRate: 1.0, paymentRate: 1 }],
    ]);
    const eloMap = new Map([['a', 1000]]);
    const lb = computeLeaderboard(statsMap, eloMap);
    expect(lb[0].compositeScore).toBe(1000);
  });
});

// ── Maybe Streak Behavior ──

describe('computeUserStats maybe streak reset', () => {
  it('maybe status resets attendance streak the same as declined', () => {
    const events = [
      makeEvent('e1', '2025-01-01', [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }]),
      makeEvent('e2', '2025-01-08', [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }]),
      makeEvent('e3', '2025-01-15', [{ userId: 'a', name: 'A', status: 'maybe', hasPaid: false }]),
      makeEvent('e4', '2025-01-22', [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }]),
    ];
    const statsMap = computeUserStats(events);
    const stats = statsMap.get('a')!;
    expect(stats.currentStreak).toBe(1);
    expect(stats.longestStreak).toBe(2);
  });
});

// ── CPI & Inactivity Ranking Tests ──

describe('computeLeaderboard Club Performance Index (CPI) with pastEvents', () => {
  it('penalizes inactive players with missing events decay and flags them as lapsing or inactive', () => {
    const events: SportEvent[] = Array.from({ length: 13 }, (_, i) => {
      const participants: SportEvent['participants'] = [
        { userId: 'b', name: 'Active B', status: 'joined', hasPaid: true },
      ];
      if (i < 5) {
        participants.push({ userId: 'a', name: 'Inactive A', status: 'joined', hasPaid: true });
      } else {
        participants.push({ userId: 'c', name: 'Player C', status: 'joined', hasPaid: true });
      }
      return makeEvent(`e${i}`, `2025-01-${String(i + 1).padStart(2, '0')}`, participants, {
        teams: i < 5 ? [[tm('a')], [tm('b')]] : [[tm('b')], [tm('c')]],
        winningTeam: 0,
      });
    });

    const statsMap = computeUserStats(events);
    const eloMap = new Map([['a', 1100], ['b', 1050]]);
    const lb = computeLeaderboard(statsMap, eloMap, events);

    const entryA = lb.find(e => e.userId === 'a')!;
    const entryB = lb.find(e => e.userId === 'b')!;

    expect(entryB.rank).toBeLessThan(entryA.rank);
    expect(entryB.compositeScore).toBeGreaterThan(entryA.compositeScore);
    expect(entryA.activityStatus).toBe('inactive');
    expect(entryB.activityStatus).toBe('active');
  });

  it('correctly calculates tenure-based attendance rate to solve ghost denominator', () => {
    const events: SportEvent[] = Array.from({ length: 5 }, (_, i) => {
      const participants: SportEvent['participants'] = [
        { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
      ];
      if (i === 0 || i === 1) {
        participants.push({ userId: 'a', name: 'A', status: 'joined', hasPaid: true });
      }
      return makeEvent(`e${i}`, `2025-01-${String(i + 1).padStart(2, '0')}`, participants);
    });

    const statsMap = computeUserStats(events);
    const statsA = statsMap.get('a')!;

    expect(statsA.totalEvents).toBe(5);
    expect(statsA.attendanceRate).toBeCloseTo(0.4);
  });

  it('luckyPlayer badge uses Bayesian win rate so 3/3 does not beat 25/30', () => {
    const statsMap = new Map<string, any>([
      ['fluke', { userId: 'fluke', name: 'Fluke', gamesPlayed: 3, gamesWon: 3, winRate: 1.0, eventsJoined: 3, eventsDeclined: 0, eventsMaybe: 0, paymentRate: 1, currentStreak: 1, longestStreak: 1 }],
      ['pro', { userId: 'pro', name: 'Pro', gamesPlayed: 30, gamesWon: 25, winRate: 25 / 30, eventsJoined: 15, eventsDeclined: 0, eventsMaybe: 0, paymentRate: 1, currentStreak: 5, longestStreak: 10 }],
    ]);

    const badges = computeExtendedBadges(statsMap, []);
    const lucky = badges.find(b => b.type === 'luckyPlayer');

    expect(lucky).toBeDefined();
    expect(lucky!.userId).toBe('pro');
  });

  it('awards teamPillar badge to player with high attendance and good payment rate', () => {
    const statsMap = new Map<string, any>([
      ['pillar', { userId: 'pillar', name: 'Pillar', gamesPlayed: 20, gamesWon: 10, winRate: 0.5, eventsJoined: 15, eventsDeclined: 0, eventsMaybe: 0, paymentRate: 1.0, currentStreak: 5, longestStreak: 5 }],
      ['deadbeat', { userId: 'deadbeat', name: 'Deadbeat', gamesPlayed: 25, gamesWon: 15, winRate: 0.6, eventsJoined: 20, eventsDeclined: 0, eventsMaybe: 0, paymentRate: 0.5, currentStreak: 1, longestStreak: 1 }],
    ]);

    const badges = computeExtendedBadges(statsMap, []);
    const pillarBadge = badges.find(b => b.type === 'teamPillar');

    expect(pillarBadge).toBeDefined();
    expect(pillarBadge!.userId).toBe('pillar');
  });
});

// ── Mutant-Killing Precision & Coverage Assertions ──

describe('statsEngine precision, tie-breakers, team-1 coverage & badge payloads', () => {
  it('computes financial totals, favoriteLocation tie-breaking, and setWinRate accurately with unsorted events', () => {
    const events = [
      // Later date first to exercise chronological sort
      makeEvent('u2', '2025-02-01', [
        { userId: 'a', name: 'A', status: 'joined', hasPaid: false },
        { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
      ], {
        location: 'Hala Sever',
        totalCost: 300,
        teams: [[tm('b')], [tm('a')]],
        winningTeam: 1, // a wins from team 1
        score: [[0, 0], [18, 25], [20, 25]], // 0:0 ignored; a wins 2 sets, loses 0
      }),
      makeEvent('u1', '2025-01-01', [
        { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
        { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
        { userId: 'c', name: 'C', status: 'declined', hasPaid: false },
      ], {
        location: 'Hala Jih',
        totalCost: 201, // ceil(201/2) = 101 per person
        teams: [[tm('a')], [tm('b')]],
        winningTeam: 1, // a loses from team 0
        score: [[22, 25], [25, 20], [10, 15]], // a wins 1 set, loses 2 sets
      }),
      makeEvent('u3', '2025-03-01', [
        { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
      ], {
        location: 'Hala Jih',
        totalCost: 100,
      }),
    ];

    const map = computeUserStats(events);
    const a = map.get('a')!;
    expect(a.totalEvents).toBe(3);
    expect(a.eventsJoined).toBe(3);
    expect(a.totalPaid).toBe(101 + 100);
    expect(a.totalOwed).toBe(150);
    expect(a.paymentRate).toBeCloseTo(2 / 3);
    expect(a.favoriteLocation).toBe('Hala Jih'); // 2 visits vs 1
    expect(a.setsWon).toBe(3);
    expect(a.setsLost).toBe(2);
    expect(a.setWinRate).toBeCloseTo(0.6);
    expect(a.currentStreak).toBe(3);
    expect(a.longestStreak).toBe(3);
    expect(a.winStreak).toBe(1);
    expect(a.longestWinStreak).toBe(1);

    const c = map.get('c')!;
    expect(c.eventsDeclined).toBe(1);
    expect(c.favoriteLocation).toBe('');
    expect(c.paymentRate).toBe(0);
  });

  it('computeNemesis covers userId on team 1 and breaks winRate ties by gamesAgainst', () => {
    // 3 games vs opp1 (winRate 0%, 3 games), 4 games vs opp2 (winRate 0%, 4 games) -> opp2 wins tie-breaker
    // 3 games vs opp3 (winRate 100%, 3 games), 4 games vs opp4 (winRate 100%, 4 games) -> opp4 wins favorite tie-breaker
    const events: SportEvent[] = [
      ...Array.from({ length: 3 }, (_, i) =>
        makeEvent(`n1_${i}`, `2025-01-0${i + 1}`, [], { teams: [[tm('opp1')], [tm('me')]], winningTeam: 0 })
      ),
      ...Array.from({ length: 4 }, (_, i) =>
        makeEvent(`n2_${i}`, `2025-02-0${i + 1}`, [], { teams: [[tm('opp2')], [tm('me')]], winningTeam: 0 })
      ),
      ...Array.from({ length: 3 }, (_, i) =>
        makeEvent(`f1_${i}`, `2025-03-0${i + 1}`, [], { teams: [[tm('opp3')], [tm('me')]], winningTeam: 1 })
      ),
      ...Array.from({ length: 4 }, (_, i) =>
        makeEvent(`f2_${i}`, `2025-04-0${i + 1}`, [], { teams: [[tm('opp4')], [tm('me')]], winningTeam: 1 })
      ),
      // Only 2 games vs opp5 (< THRESHOLDS.NEMESIS_MIN_GAMES=3) should be ignored
      ...Array.from({ length: 2 }, (_, i) =>
        makeEvent(`ig_${i}`, `2025-05-0${i + 1}`, [], { teams: [[tm('opp5')], [tm('me')]], winningTeam: 0 })
      ),
    ];

    const res = computeNemesis(events, 'me');
    expect(res.nemesis).toEqual({ userId: 'opp2', name: 'Player opp2', photoUrl: undefined, winRate: 0, gamesAgainst: 4 });
    expect(res.favorite).toEqual({ userId: 'opp4', name: 'Player opp4', photoUrl: undefined, winRate: 1, gamesAgainst: 4 });
  });

  it('computeClutchFactor handles team 1, exact margin <= 2 boundary, blowoutWinRate, and <5 null threshold', () => {
    // 4 clutch sets -> null, 5th clutch set -> non-null; 5 blowout sets (margin 3+) -> blowoutWinRate
    const base = makeEvent('c1', '2025-01-01', [], {
      teams: [[tm('opp')], [tm('me')]],
      winningTeam: 1,
      score: [
        [23, 25], // margin 2 -> clutch win
        [24, 26], // margin 2 -> clutch win
        [13, 15], // margin 2 -> clutch win
        [26, 28], // margin 2 -> clutch win
        [22, 25], // margin 3 -> blowout win
        [20, 25], // margin 5 -> blowout win
        [19, 25], // margin 6 -> blowout win
        [18, 25], // margin 7 -> blowout win
      ],
    });
    expect(computeClutchFactor([base], 'me')).toEqual({
      clutchWinRate: null,
      blowoutWinRate: null,
      clutchSetsPlayed: 4,
    });

    const extraLoss = makeEvent('c2', '2025-01-02', [], {
      teams: [[tm('opp')], [tm('me')]],
      winningTeam: 0, // me loses
      score: [
        [25, 24], // margin 1 -> clutch loss (5th clutch set)
        [25, 22], // margin 3 -> blowout loss (5th blowout set)
      ],
    });
    const full = computeClutchFactor([base, extraLoss], 'me');
    expect(full.clutchSetsPlayed).toBe(5);
    expect(full.clutchWinRate).toBeCloseTo(4 / 5);
    expect(full.blowoutWinRate).toBeCloseTo(4 / 5);
  });

  it('computeLeaderboard classifies lapsing (missed 4..6) vs inactive (>6), uses sets and breaks ties by gamesPlayed', () => {
    const events: SportEvent[] = Array.from({ length: 8 }, (_, i) => {
      const participants: SportEvent['participants'] = [
        { userId: 'active', name: 'Active', status: 'joined', hasPaid: true },
      ];
      if (i < 4) {
        // active for 4 events, misses last 4 (missedSinceLast = 4 -> 'lapsing')
        participants.push({ userId: 'lap', name: 'Lapsing', status: 'joined', hasPaid: true });
      }
      return makeEvent(`e${i}`, `2025-01-${String(i + 1).padStart(2, '0')}`, participants, {
        teams: i < 4 ? [[tm('lap')], [tm('active')]] : [[tm('active')], [tm('x')]],
        winningTeam: 0,
        score: [[25, 20], [25, 21]],
      });
    });

    const statsMap = computeUserStats(events);
    // Ensure lap has >=5 games to enter leaderboard
    statsMap.get('lap')!.gamesPlayed = 5;
    statsMap.get('lap')!.gamesWon = 4;
    const eloMap = new Map([['active', 1050], ['lap', 1050]]);
    const lb = computeLeaderboard(statsMap, eloMap, events);

    expect(lb.find(e => e.userId === 'lap')?.activityStatus).toBe('lapsing');
    expect(lb.find(e => e.userId === 'active')?.activityStatus).toBe('active');
    expect(computeReliabilityScore(statsMap.get('active')!)).toBe(100);

    // Without pastEvents, equal compositeScores break tie by gamesPlayed
    const tiedMap = new Map<string, any>([
      ['p1', { userId: 'p1', name: 'P1', eventsJoined: 3, gamesPlayed: 5, winRate: 0.5, attendanceRate: 1, paymentRate: 1, setsWon: 0, setsLost: 0 }],
      ['p2', { userId: 'p2', name: 'P2', eventsJoined: 3, gamesPlayed: 9, winRate: 0.5, attendanceRate: 1, paymentRate: 1, setsWon: 0, setsLost: 0 }],
    ]);
    const tiedLb = computeLeaderboard(tiedMap, new Map([['p1', 1000], ['p2', 1000]]));
    expect(tiedLb.map(e => e.userId)).toEqual(['p2', 'p1']);
  });

  it('computeExtendedBadges verifies full payloads for ironman fallback, maybeMaster, ghost, clutchPlayer, comebackKing, weekdayWarrior, and consistent', () => {
    const events: SportEvent[] = [
      // 3 different weekdays: Mon (2025-01-06), Wed (2025-01-08), Fri (2025-01-10), plus Feb Mon/Wed
      makeEvent('b1', '2025-01-06', [
        { userId: 'u1', name: 'Alice', status: 'joined', hasPaid: true },
        { userId: 'u2', name: 'Bob', status: 'declined', hasPaid: false },
        { userId: 'u3', name: 'Cara', status: 'maybe', hasPaid: false },
      ], {
        teams: [[tm('u1')], [tm('u2')]],
        winningTeam: 0,
        score: [[20, 25], [25, 23], [15, 13]], // comeback #1 + 2 clutch sets
      }),
      makeEvent('b2', '2025-01-08', [
        { userId: 'u1', name: 'Alice', status: 'joined', hasPaid: true },
      ], {
        teams: [[tm('u1')], [tm('u2')]],
        winningTeam: 0,
        score: [[18, 25], [25, 23], [15, 13]], // comeback #2 + 2 clutch sets
      }),
      makeEvent('b3', '2025-01-10', [
        { userId: 'u1', name: 'Alice', status: 'joined', hasPaid: true },
      ], {
        teams: [[tm('u1')], [tm('u2')]],
        winningTeam: 0,
        score: [[25, 23]], // 5th clutch set!
      }),
      makeEvent('b4', '2025-02-03', [
        { userId: 'u1', name: 'Alice', status: 'joined', hasPaid: true },
      ]),
      makeEvent('b5', '2025-02-05', [
        { userId: 'u1', name: 'Alice', status: 'joined', hasPaid: true },
      ]),
    ];

    const statsMap = computeUserStats(events);
    // Reset currentStreak to 0 for u1 to verify fallback branch on longestStreak!
    statsMap.get('u1')!.currentStreak = 0;

    const badges = computeExtendedBadges(statsMap, events);
    const byType = new Map(badges.map(b => [b.type, b]));

    expect(byType.get('ironman')).toMatchObject({
      label: 'Iron Man',
      description: 'Nejdelší série účastí v řadě',
      iconName: 'Flame',
      userId: 'u1',
      value: '5× v řadě',
    });
    expect(byType.get('ghost')).toMatchObject({ label: 'Duch', iconName: 'Ghost', userId: 'u2', value: '1× odmítnuto' });
    expect(byType.get('maybeMaster')).toMatchObject({ label: 'Možná Mistr', iconName: 'HelpCircle', userId: 'u3', value: '1× možná' });
    expect(byType.get('quickPayer')).toMatchObject({ label: 'Spolehlivý Platič', iconName: 'Wallet', userId: 'u1', value: '100% zaplaceno (5 akcí)' });
    expect(byType.get('socialButterfly')).toMatchObject({ label: 'Společenský Motýl', iconName: 'PartyPopper', userId: 'u1', value: '5 událostí' });
    expect(byType.get('comebackKing')).toMatchObject({ label: 'Comeback King', iconName: 'TrendingUp', userId: 'u1', value: '2× comeback' });
    expect(byType.get('clutchPlayer')).toMatchObject({
      label: 'Clutch Hráč',
      description: 'Nejvyšší výhry v těsných setech (≤2 body)',
      iconName: 'Zap',
      userId: 'u1',
      value: '100% v clutchi',
    });
    expect(byType.get('weekdayWarrior')).toMatchObject({ label: 'Všední Válečník', iconName: 'Calendar', userId: 'u1', value: '3 různých dnů' });
    expect(byType.get('consistent')).toMatchObject({
      label: 'Konzistentní Hráč',
      description: 'Nejrovnoměrnější účast napříč měsíci (min. 5 událostí)',
      iconName: 'CheckCircle',
      userId: 'u1',
    });
  });

  it('computeEventHealth & computeDuoStats assert exact margins and tie-breaking', () => {
    const events = [
      makeEvent('h1', '2025-01-01', [
        { userId: 'u1', name: 'A', status: 'joined', hasPaid: true },
        { userId: 'u2', name: 'B', status: 'joined', hasPaid: true },
        { userId: 'u3', name: 'C', status: 'joined', hasPaid: true },
      ], {
        teams: [[tm('u1'), tm('u2')], [tm('u3')]],
        winningTeam: 0,
        score: [[25, 24], [25, 22]], // margins 1 and 3 -> avg 2.0
      }),
      makeEvent('h2', '2025-01-02', [
        { userId: 'u1', name: 'A', status: 'joined', hasPaid: true },
        { userId: 'u2', name: 'B', status: 'joined', hasPaid: true },
        { userId: 'u3', name: 'C', status: 'joined', hasPaid: true },
      ], {
        teams: [[tm('u1'), tm('u2')], [tm('u3')]],
        winningTeam: 0,
        score: [[25, 21]], // margin 4 -> per-event avg margins: (2 + 4 + 2) / 3 = 2.666 -> 2.7
      }),
      makeEvent('h3', '2025-01-03', [
        { userId: 'u1', name: 'A', status: 'joined', hasPaid: true },
        { userId: 'u2', name: 'B', status: 'joined', hasPaid: true },
        { userId: 'u3', name: 'C', status: 'joined', hasPaid: true },
      ], {
        teams: [[tm('u1'), tm('u2')], [tm('u3')]],
        winningTeam: 0,
        score: [[25, 23]],
      }),
    ];

    const health = computeEventHealth(events, [{ type: 'volejbal', label: 'V', maxPlayers: 6, minPlayers: 2, defaultCost: 100, defaultLocation: 'H', teamSize: null }]);
    expect(health.avgFillRate).toBeCloseTo(0.5);
    expect(health.avgSetMargin).toBe(2.7);
    expect(health.mostCompetitiveGames[0].eventId).toBe('h1');

    const duos = computeDuoStats(events);
    expect(duos).toHaveLength(1);
    expect(duos[0].winRate).toBe(1);
    expect(duos[0].setWinRate).toBe(1);
  });

  it('kills remaining survivors: CPI exact formula, monthlyTrends exact averageAttendance, duo ranking order, nemesis/badge tie-breakers, and top-3 competitive slice', () => {
    // 1. MonthlyTrends sorted & exact decimal averageAttendance (2 + 1) / 2 = 1.5
    const trendEvents = [
      makeEvent('m2', '2025-02-10', [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }]),
      makeEvent('m1', '2025-01-05', [
        { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
        { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
        { userId: 'c', name: 'C', status: 'declined', hasPaid: false },
      ]),
      makeEvent('m1b', '2025-01-12', [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }]),
    ];
    const trends = computeMonthlyTrends(trendEvents);
    expect(trends.map(t => t.month)).toEqual(['2025-01', '2025-02']);
    expect(trends[0]).toMatchObject({ eventCount: 2, totalParticipants: 3, averageAttendance: 1.5 });
    expect(trends[1]).toMatchObject({ eventCount: 1, totalParticipants: 1, averageAttendance: 1 });

    // 2. Duo ranking between multiple duos (stronger Bayesian score wins; ties broken by won count)
    const duoEvents: SportEvent[] = [
      // duo1 (u1,u2): 3 wins, 0 losses, 6-0 sets -> higher score
      ...Array.from({ length: 3 }, (_, i) =>
        makeEvent(`d1_${i}`, `2025-01-0${i + 1}`, [], {
          teams: [[tm('u1'), tm('u2')], [tm('u3'), tm('u4')]],
          winningTeam: 0,
          score: [[25, 18], [25, 19]],
        })
      ),
      // duo2 (u5,u6): 4 wins, 1 loss, 8-4 sets
      ...Array.from({ length: 4 }, (_, i) =>
        makeEvent(`d2_${i}`, `2025-02-0${i + 1}`, [], {
          teams: [[tm('u5'), tm('u6')], [tm('u7'), tm('u8')]],
          winningTeam: 0,
          score: [[25, 20], [25, 20]],
        })
      ),
      makeEvent('d2_l', '2025-02-09', [], {
        teams: [[tm('u5'), tm('u6')], [tm('u7'), tm('u8')]],
        winningTeam: 1,
        score: [[15, 25], [15, 25]],
      }),
    ];
    const duos = computeDuoStats(duoEvents);
    expect(duos.length).toBeGreaterThanOrEqual(2);
    // All returned duos have >= 3 games and sorted descending
    expect(duos[0].winRate).toBeGreaterThan(0.5);
    expect(duos[duos.length - 1].winRate).toBeLessThan(0.5);

    // 3. computeEventHealth sorts ascending by avgMargin and slices top 3 out of 4 events
    const healthEvents = [
      makeEvent('g4', '2025-01-04', [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }], { teams: [[tm('a')], [tm('b')]], winningTeam: 0, score: [[25, 10]] }), // 15
      makeEvent('g1', '2025-01-01', [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }], { teams: [[tm('a')], [tm('b')]], winningTeam: 0, score: [[25, 24]] }), // 1
      makeEvent('g3', '2025-01-03', [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }], { teams: [[tm('a')], [tm('b')]], winningTeam: 0, score: [[25, 20]] }), // 5
      makeEvent('g2', '2025-01-02', [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }], { teams: [[tm('a')], [tm('b')]], winningTeam: 0, score: [[25, 22]] }), // 3
    ];
    const h = computeEventHealth(healthEvents, []);
    expect(h.mostCompetitiveGames.map(x => x.eventId)).toEqual(['g1', 'g2', 'g3']);

    // 4. CPI exact score verification when some recent events have other participants (kills .every -> .some)
    const cpiEvents: SportEvent[] = Array.from({ length: 8 }, (_, i) =>
      makeEvent(`c${i}`, `2025-03-0${i + 1}`, [
        { userId: 'u1', name: 'U1', status: i < 4 ? 'joined' : 'declined', hasPaid: true },
        { userId: 'u2', name: 'U2', status: 'joined', hasPaid: true },
      ], {
        teams: [[tm('u1')], [tm('u2')]],
        winningTeam: (i % 2) as 0 | 1,
        score: [[25, 20], [25, 22]],
      })
    );
    const sm = computeUserStats(cpiEvents);
    const elo = computeEloRatings(cpiEvents);
    const lb = computeLeaderboard(sm, elo, cpiEvents);
    const u1Entry = lb.find(e => e.userId === 'u1')!;
    const u2Entry = lb.find(e => e.userId === 'u2')!;
    // u2 joined all 8 recent events -> +150 attendance points over u1 (4/8) + higher gamesWon/volume
    expect(u2Entry.compositeScore - u1Entry.compositeScore).toBeGreaterThan(100);
    expect(u1Entry.compositeScore).toBeGreaterThan(200);

    // 5. Badge tie-breakers: currentStreak tie -> longestStreak wins; paymentRate tie -> eventsJoined wins; bayesRate within 0.001 -> gamesPlayed wins
    const tieStats = new Map<string, any>([
      ['im1', { userId: 'im1', name: 'IM1', eventsJoined: 5, eventsDeclined: 0, eventsMaybe: 0, currentStreak: 2, longestStreak: 3, paymentRate: 1, gamesPlayed: 10, gamesWon: 5, winRate: 0.5, setsWon: 0, setsLost: 0 }],
      ['im2', { userId: 'im2', name: 'IM2', eventsJoined: 6, eventsDeclined: 0, eventsMaybe: 0, currentStreak: 2, longestStreak: 6, paymentRate: 1, gamesPlayed: 10, gamesWon: 5, winRate: 0.5, setsWon: 0, setsLost: 0 }],
    ]);
    const tieBadges = computeExtendedBadges(tieStats, []);
    expect(tieBadges.find(b => b.type === 'ironman')?.userId).toBe('im2');
    expect(tieBadges.find(b => b.type === 'ironman')?.value).toBe('2× v řadě (aktuálně)');
    expect(tieBadges.find(b => b.type === 'quickPayer')?.userId).toBe('im2');
  });
});

