import { describe, it, expect } from 'vitest';
import { useStatistics } from './useStatistics';
import { SportEvent, User, TeamMember } from '../types';
import { renderHook } from '@testing-library/react';

// ── Helpers ──

const tm = (id: string, name?: string): TeamMember => ({
  userId: id,
  name: name ?? `Player ${id}`,
});

const makeUser = (id: string): User => ({ id, name: `User ${id}` });

const makeEvent = (
  id: string,
  date: string,
  participants: SportEvent['participants'],
  overrides?: Partial<SportEvent>,
): SportEvent => ({
  id,
  title: `Event ${id}`,
  date,
  time: '18:00',
  location: 'Hala',
  totalCost: 1000,
  accountNumber: '',
  participants,
  ...overrides,
});

// Use a past date so stats are included
const PAST = '2025-01-01';

// ── Tests ──

describe('useStatistics — set tracking in personalStats', () => {
  it('computes setsWon, setsLost, setWinRate for a user', () => {
    const events: SportEvent[] = [
      makeEvent('e1', PAST, [
        { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
        { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
      ], {
        teams: [[tm('a')], [tm('b')]],
        winningTeam: 0,
        score: [[25, 20], [25, 18]],
      }),
    ];

    const { result } = renderHook(() => useStatistics(events, makeUser('a'), false));
    const stats = result.current.personalStats!;

    expect(stats.gamesPlayed).toBe(1);
    expect(stats.gamesWon).toBe(1);
    // Team 0 won both sets → setsWon=2, setsLost=0
    expect(stats.setsWon).toBe(2);
    expect(stats.setsLost).toBe(0);
    expect(stats.setWinRate).toBe(1);
  });

  it('tracks sets for the losing side', () => {
    const events: SportEvent[] = [
      makeEvent('e1', PAST, [
        { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
        { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
      ], {
        teams: [[tm('a')], [tm('b')]],
        winningTeam: 0,
        score: [[25, 20], [18, 25], [25, 22]],
      }),
    ];

    const { result } = renderHook(() => useStatistics(events, makeUser('b'), false));
    const stats = result.current.personalStats!;

    expect(stats.gamesWon).toBe(0);
    // B is on team 1 (loser). Team 1 won 1 set (18:25 → team1 wins that set).
    // Team 0 won 2 sets, team 1 won 1 set.
    expect(stats.setsWon).toBe(1);
    expect(stats.setsLost).toBe(2);
    expect(stats.setWinRate).toBeCloseTo(1 / 3);
  });

  it('skips [0,0] score entries', () => {
    const events: SportEvent[] = [
      makeEvent('e1', PAST, [
        { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
        { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
      ], {
        teams: [[tm('a')], [tm('b')]],
        winningTeam: 0,
        score: [[0, 0], [25, 20]],
      }),
    ];

    const { result } = renderHook(() => useStatistics(events, makeUser('a'), false));
    const stats = result.current.personalStats!;

    expect(stats.setsWon).toBe(1);
    expect(stats.setsLost).toBe(0);
  });

  it('accumulates sets across multiple rounds and events', () => {
    const events: SportEvent[] = [
      makeEvent('e1', PAST, [
        { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
        { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
      ], {
        gameHistory: [
          { teams: [[tm('a')], [tm('b')]], winningTeam: 0, score: [[25, 20]] },
        ],
        teams: [[tm('a')], [tm('b')]],
        winningTeam: 1,
        score: [[20, 25], [18, 25]],
      }),
    ];

    const { result } = renderHook(() => useStatistics(events, makeUser('a'), false));
    const stats = result.current.personalStats!;

    // Round 1 (history): team0 wins 1 set, team1 wins 0
    // Round 2 (current): team1 wins 2 sets, team0 wins 0
    // A is on team0: setsWon=1 (from round1) + 0 (from round2) = 1
    // setsLost=0 + 2 = 2
    expect(stats.gamesPlayed).toBe(2);
    expect(stats.gamesWon).toBe(1);
    expect(stats.setsWon).toBe(1);
    expect(stats.setsLost).toBe(2);
  });

  it('returns setWinRate=0 when no score data exists', () => {
    const events: SportEvent[] = [
      makeEvent('e1', PAST, [
        { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
        { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
      ], {
        teams: [[tm('a')], [tm('b')]],
        winningTeam: 0,
        // no score
      }),
    ];

    const { result } = renderHook(() => useStatistics(events, makeUser('a'), false));
    const stats = result.current.personalStats!;

    expect(stats.setsWon).toBe(0);
    expect(stats.setsLost).toBe(0);
    expect(stats.setWinRate).toBe(0);
  });
});

describe('useStatistics — duoStats with set tracking', () => {
  it('computes setsWon, setsLost, setWinRate for a duo', () => {
    const events: SportEvent[] = [
      makeEvent('e1', PAST, [
        { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
        { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
        { userId: 'c', name: 'C', status: 'joined', hasPaid: true },
        { userId: 'd', name: 'D', status: 'joined', hasPaid: true },
      ], {
        gameHistory: [
          { teams: [[tm('a'), tm('b')], [tm('c'), tm('d')]], winningTeam: 0, score: [[25, 20], [25, 18]] },
          { teams: [[tm('a'), tm('b')], [tm('c'), tm('d')]], winningTeam: 0, score: [[25, 15]] },
        ],
        teams: [[tm('a'), tm('b')], [tm('c'), tm('d')]],
        winningTeam: 0,
        score: [[25, 22], [20, 25], [25, 23]],
      }),
    ];

    const { result } = renderHook(() => useStatistics(events, makeUser('a'), false));
    const duos = result.current.duoStats;

    // a&b played together 3 times, won all 3 (min threshold = 3)
    const abDuo = duos.find(d =>
      d.players.some(p => p.userId === 'a') && d.players.some(p => p.userId === 'b'),
    );
    expect(abDuo).toBeDefined();
    expect(abDuo!.gamesPlayed).toBe(3);
    expect(abDuo!.gamesWon).toBe(3);
    // Round 1: 2 sets won, 0 lost | Round 2: 1 set won, 0 lost | Round 3: 2 sets won, 1 lost
    expect(abDuo!.setsWon).toBe(5);
    expect(abDuo!.setsLost).toBe(1);
    expect(abDuo!.setWinRate).toBeCloseTo(5 / 6);
  });

  it('sorts duos by blended score (winRate + setWinRate)', () => {
    const events: SportEvent[] = [
      makeEvent('e1', PAST, [
        { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
        { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
        { userId: 'c', name: 'C', status: 'joined', hasPaid: true },
        { userId: 'd', name: 'D', status: 'joined', hasPaid: true },
      ], {
        gameHistory: [
          { teams: [[tm('a'), tm('b')], [tm('c'), tm('d')]], winningTeam: 0, score: [[25, 10], [25, 10]] },
          { teams: [[tm('a'), tm('b')], [tm('c'), tm('d')]], winningTeam: 0, score: [[25, 10]] },
        ],
        teams: [[tm('c'), tm('d')], [tm('a'), tm('b')]], // swap teams
        winningTeam: 0, // c&d win
        score: [[26, 25]], // close win for c&d
      }),
    ];

    const { result } = renderHook(() => useStatistics(events, makeUser('a'), false));
    const duos = result.current.duoStats;

    // Both pairs played 3 games. A&B won 2, C&D won 1. A&B should rank higher.
    const abDuo = duos.find(d =>
      d.players.some(p => p.userId === 'a') && d.players.some(p => p.userId === 'b'),
    );
    const cdDuo = duos.find(d =>
      d.players.some(p => p.userId === 'c') && d.players.some(p => p.userId === 'd'),
    );
    expect(abDuo).toBeDefined();
    expect(cdDuo).toBeDefined();
    const abIdx = duos.indexOf(abDuo!);
    const cdIdx = duos.indexOf(cdDuo!);
    expect(abIdx).toBeLessThan(cdIdx);
  });

  it('returns setWinRate=0 for duos with no score data', () => {
    const events: SportEvent[] = [
      makeEvent('e1', PAST, [
        { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
        { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
        { userId: 'c', name: 'C', status: 'joined', hasPaid: true },
        { userId: 'd', name: 'D', status: 'joined', hasPaid: true },
      ], {
        gameHistory: [
          { teams: [[tm('a'), tm('b')], [tm('c'), tm('d')]], winningTeam: 0 },
          { teams: [[tm('a'), tm('b')], [tm('c'), tm('d')]], winningTeam: 0 },
        ],
        teams: [[tm('a'), tm('b')], [tm('c'), tm('d')]],
        winningTeam: 0,
      }),
    ];

    const { result } = renderHook(() => useStatistics(events, makeUser('a'), false));
    const abDuo = result.current.duoStats.find(d =>
      d.players.some(p => p.userId === 'a') && d.players.some(p => p.userId === 'b'),
    );
    expect(abDuo).toBeDefined();
    expect(abDuo!.setsWon).toBe(0);
    expect(abDuo!.setsLost).toBe(0);
    expect(abDuo!.setWinRate).toBe(0);
  });
});

describe('useStatistics — consistency with teamBalancer', () => {
  it('counts games the same way as teamBalancer (gameHistory + current round)', () => {
    // 2 rounds in history + 1 current round = 3 total games for each player
    const events: SportEvent[] = [
      makeEvent('e1', PAST, [
        { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
        { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
      ], {
        gameHistory: [
          { teams: [[tm('a')], [tm('b')]], winningTeam: 0 },
          { teams: [[tm('a')], [tm('b')]], winningTeam: 0 },
        ],
        teams: [[tm('a')], [tm('b')]],
        winningTeam: 1,
      }),
    ];

    const { result } = renderHook(() => useStatistics(events, makeUser('a'), false));
    const stats = result.current.personalStats!;

    expect(stats.gamesPlayed).toBe(3);
    expect(stats.gamesWon).toBe(2);
    expect(stats.winRate).toBeCloseTo(2 / 3);
  });

  it('does not count current round if winningTeam is undefined', () => {
    const events: SportEvent[] = [
      makeEvent('e1', PAST, [
        { userId: 'a', name: 'A', status: 'joined', hasPaid: true },
        { userId: 'b', name: 'B', status: 'joined', hasPaid: true },
      ], {
        teams: [[tm('a')], [tm('b')]],
        // no winningTeam → not counted
      }),
    ];

    const { result } = renderHook(() => useStatistics(events, makeUser('a'), false));
    const stats = result.current.personalStats!;

    expect(stats.gamesPlayed).toBe(0);
  });
});

describe('useStatistics — timeFilter & active/inactive split', () => {
  it('splits leaderboard into activeLeaderboard and inactiveLeaderboard, and enriches recentResults', () => {
    const events: SportEvent[] = Array.from({ length: 13 }, (_, i) => {
      const participants: SportEvent['participants'] = [
        { userId: 'activeUser', name: 'Active', status: 'joined', hasPaid: true },
      ];
      if (i < 5) {
        participants.push({ userId: 'inactiveUser', name: 'Inactive', status: 'joined', hasPaid: true });
      } else {
        participants.push({ userId: 'dummy', name: 'Dummy', status: 'joined', hasPaid: true });
      }
      return makeEvent(`e${i}`, `2025-01-${String(i + 1).padStart(2, '0')}`, participants, {
        teams: i < 5 ? [[tm('activeUser')], [tm('inactiveUser')]] : [[tm('activeUser')], [tm('dummy')]],
        winningTeam: 0,
      });
    });

    const { result } = renderHook(() => useStatistics(events, makeUser('activeUser'), false, [], 'all'));

    expect(result.current.activeLeaderboard.length).toBeGreaterThan(0);
    expect(result.current.activeLeaderboard.some(e => e.userId === 'activeUser')).toBe(true);
    expect(result.current.activeLeaderboard.every(e => e.activityStatus !== 'inactive')).toBe(true);
    expect(result.current.inactiveLeaderboard.some(e => e.userId === 'inactiveUser')).toBe(true);
    expect(result.current.inactiveLeaderboard.every(e => e.activityStatus === 'inactive')).toBe(true);
    expect(result.current.isReady).toBe(true);

    const activeEntry = result.current.activeLeaderboard.find(e => e.userId === 'activeUser')!;
    expect(activeEntry.recentResults).toBeDefined();
    expect(activeEntry.recentResults!.length).toBeGreaterThan(0);
  });

  it('handles loading, empty, future-only, null currentUser, and dayHeatmap threshold', () => {
    const { result: loadingRes } = renderHook(() => useStatistics([makeEvent('e1', PAST, [])], makeUser('a'), true));
    expect(loadingRes.current.isReady).toBe(false);

    const { result: emptyRes } = renderHook(() => useStatistics([], makeUser('a'), false));
    expect(emptyRes.current.isReady).toBe(false);

    const { result: futureRes } = renderHook(() => useStatistics([makeEvent('e1', '2099-01-01', [])], makeUser('a'), false));
    expect(futureRes.current.isReady).toBe(true);
    expect(futureRes.current.personalStats).toBeNull();
    expect(futureRes.current.leaderboard).toEqual([]);
    expect(futureRes.current.activeLeaderboard).toEqual([]);
    expect(futureRes.current.inactiveLeaderboard).toEqual([]);
    expect(futureRes.current.badges).toEqual([]);
    expect(futureRes.current.duoStats).toEqual([]);
    expect(futureRes.current.monthlyTrends).toEqual([]);

    const fourEvents = Array.from({ length: 4 }, (_, i) =>
      makeEvent(`e${i}`, `2025-01-0${i + 1}`, [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }])
    );
    const { result: nullUserRes } = renderHook(() => useStatistics(fourEvents, null, false, [], 'all'));
    expect(nullUserRes.current.personalStats).toBeNull();
    expect(nullUserRes.current.dayHeatmap).toBeNull();
    expect(nullUserRes.current.formTrend).toBeNull();

    // 4 events < threshold (5) => dayHeatmap null; 5 events => populated
    const { result: fourRes } = renderHook(() => useStatistics(fourEvents, makeUser('a'), false, [], 'all'));
    expect(fourRes.current.dayHeatmap).toBeNull();

    const fiveEvents = [
      ...fourEvents,
      makeEvent('e5', '2025-01-05', [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }]),
    ];
    const { result: fiveRes } = renderHook(() => useStatistics(fiveEvents, makeUser('a'), false, [], 'all'));
    expect(fiveRes.current.dayHeatmap).toHaveLength(7);
    expect(fiveRes.current.dayHeatmap!.reduce((s, n) => s + n, 0)).toBe(5);
  });

  it('applies last3months and year time filters when >= 3 matching events exist and falls back otherwise', () => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const dRecent = (daysAgo: number) => {
      const d = new Date(now);
      d.setDate(d.getDate() - daysAgo);
      return d.toISOString().slice(0, 10);
    };

    const threeRecent = [
      makeEvent('r1', dRecent(5), [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }]),
      makeEvent('r2', dRecent(10), [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }]),
      makeEvent('r3', dRecent(15), [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }]),
    ];
    const oldEvent = makeEvent('old', '2020-01-01', [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }]);

    // >= 3 recent events => filters out 2020 event
    const { result: last3 } = renderHook(() => useStatistics([...threeRecent, oldEvent], makeUser('a'), false, [], 'last3months'));
    expect(last3.current.personalStats?.eventsJoined).toBe(3);

    // < 3 recent events => falls back to all past events (includes oldEvent)
    const { result: last3Fallback } = renderHook(() => useStatistics([threeRecent[0], oldEvent], makeUser('a'), false, [], 'last3months'));
    expect(last3Fallback.current.personalStats?.eventsJoined).toBe(2);

    // year filter >= 3 in currentYear => excludes oldEvent
    const threeThisYear = [
      makeEvent('y1', `${currentYear}-01-01`, [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }]),
      makeEvent('y2', `${currentYear}-01-02`, [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }]),
      makeEvent('y3', `${currentYear}-01-03`, [{ userId: 'a', name: 'A', status: 'joined', hasPaid: true }]),
    ];
    const { result: yearFiltered } = renderHook(() => useStatistics([...threeThisYear, oldEvent], makeUser('a'), false, [], 'year'));
    expect(yearFiltered.current.personalStats?.eventsJoined).toBe(3);

    // year filter < 3 => falls back to all past events
    const { result: yearFallback } = renderHook(() => useStatistics([threeThisYear[0], oldEvent], makeUser('a'), false, [], 'year'));
    expect(yearFallback.current.personalStats?.eventsJoined).toBe(2);
  });
});


