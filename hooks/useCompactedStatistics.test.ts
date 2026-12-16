import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useCompactedStatistics } from './useCompactedStatistics';
import * as storage from '../services/storage';
import { CompactedStats, SportStatsBundle, User, SportEvent } from '../types';

vi.mock('../services/storage', () => ({
  getCompactedStats: vi.fn(),
  recomputeStats: vi.fn(),
}));

describe('useCompactedStatistics hook', () => {
  const dummyUser: User = { id: 'u1', name: 'Petr' };
  const mockBundle: SportStatsBundle = {
    leaderboard: [
      {
        userId: 'u1',
        name: 'Petr',
        rank: 1,
        gamesPlayed: 10,
        winRate: 0.7,
        eloRating: 1150,
        compositeScore: 1120,
        activityStatus: 'active',
        attendanceRate: 0.9,
        reliabilityScore: 100,
      },
    ],
    userStats: {
      u1: {
        userId: 'u1',
        name: 'Petr',
        totalEvents: 10,
        eventsJoined: 9,
        eventsDeclined: 1,
        eventsMaybe: 0,
        attendanceRate: 0.9,
        paymentRate: 1,
        totalPaid: 900,
        totalOwed: 0,
        longestStreak: 5,
        currentStreak: 3,
        favoriteLocation: 'Hala',
        gamesPlayed: 10,
        gamesWon: 7,
        winRate: 0.7,
        winStreak: 2,
        longestWinStreak: 4,
        setsWon: 14,
        setsLost: 6,
        setWinRate: 0.7,
        eloRating: 1150,
      },
    },
    formTrends: {},
    dayHeatmaps: {},
    nemesisData: {},
    clutchData: {},
    badges: [],
    duoStats: [],
    eventHealth: {
      avgFillRate: 0.8,
      avgSetMargin: 3.5,
      mostCompetitiveGames: [],
    },
    monthlyTrends: [],
    totalEventsCount: 10,
  };

  const mockSnapshot: CompactedStats = {
    version: 1,
    updatedAt: '2026-10-14T03:00:00.000Z',
    pastEventsCount: 10,
    lastEventDate: '2026-10-10',
    activeSports: ['volejbal'],
    bySport: {
      all: mockBundle,
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('uses live stats when timeFilter is not all', async () => {
    vi.mocked(storage.getCompactedStats).mockResolvedValue(mockSnapshot);

    const { result } = renderHook(() =>
      useCompactedStatistics([], dummyUser, false, [], 'last3months', null)
    );

    // Initial state before snapshot loads
    expect(result.current.isCompacted).toBe(false);

    await waitFor(() => {
      expect(result.current.isSnapshotLoading).toBe(false);
    });

    // Still not compacted because timeFilter is last3months
    expect(result.current.isCompacted).toBe(false);
  });

  it('uses compacted stats when timeFilter is all and snapshot is loaded', async () => {
    vi.mocked(storage.getCompactedStats).mockResolvedValue(mockSnapshot);

    const { result } = renderHook(() =>
      useCompactedStatistics([], dummyUser, false, [], 'all', null)
    );

    await waitFor(() => {
      expect(result.current.isCompacted).toBe(true);
    });

    expect(result.current.leaderboard).toHaveLength(1);
    expect(result.current.leaderboard[0].name).toBe('Petr');
    expect(result.current.personalStats?.eloRating).toBe(1150);
    expect(result.current.updatedAt).toBe('2026-10-14T03:00:00.000Z');
  });

  it('handles a brand new user not present in the snapshot gracefully', async () => {
    vi.mocked(storage.getCompactedStats).mockResolvedValue(mockSnapshot);
    const newUser: User = { id: 'u999', name: 'Nový Hráč' };

    const { result } = renderHook(() =>
      useCompactedStatistics([], newUser, false, [], 'all', null)
    );

    await waitFor(() => {
      expect(result.current.isCompacted).toBe(true);
    });

    expect(result.current.personalStats).toBeNull();
    expect(result.current.leaderboard).toHaveLength(1);
  });

  it('triggers manual recompute and updates state', async () => {
    vi.mocked(storage.getCompactedStats).mockResolvedValue(mockSnapshot);

    const updatedSnapshot: CompactedStats = {
      ...mockSnapshot,
      updatedAt: '2026-10-14T12:00:00.000Z',
    };
    vi.mocked(storage.recomputeStats).mockResolvedValue({
      success: true,
      stats: updatedSnapshot,
    });

    const { result } = renderHook(() =>
      useCompactedStatistics([], dummyUser, false, [], 'all', null)
    );

    await waitFor(() => {
      expect(result.current.isCompacted).toBe(true);
    });

    await act(async () => {
      await result.current.recompute();
    });

    expect(storage.recomputeStats).toHaveBeenCalledTimes(1);
    expect(result.current.updatedAt).toBe('2026-10-14T12:00:00.000Z');
  });

  it('captures recomputation error such as rate limit', async () => {
    vi.mocked(storage.getCompactedStats).mockResolvedValue(mockSnapshot);
    vi.mocked(storage.recomputeStats).mockRejectedValue(new Error('Rate limited: počkejte 25s'));

    const { result } = renderHook(() =>
      useCompactedStatistics([], dummyUser, false, [], 'all', null)
    );

    await waitFor(() => {
      expect(result.current.isCompacted).toBe(true);
    });

    await act(async () => {
      await result.current.recompute();
    });

    expect(result.current.recomputeError).toBe('Rate limited: počkejte 25s');
  });

  it('selects sport-specific bundle when sportFilter matches and falls back gracefully on snapshot load error', async () => {
    const tennisBundle: SportStatsBundle = {
      ...mockBundle,
      leaderboard: [{ ...mockBundle.leaderboard[0], gamesPlayed: 4 }],
      totalEventsCount: 4,
    };
    const multiSportSnapshot: CompactedStats = {
      ...mockSnapshot,
      activeSports: ['volejbal', 'tenis'],
      bySport: { all: mockBundle, tenis: tennisBundle },
    };
    vi.mocked(storage.getCompactedStats).mockResolvedValue(multiSportSnapshot);

    const { result } = renderHook(() =>
      useCompactedStatistics([], dummyUser, false, [], 'all', 'tenis')
    );

    await waitFor(() => {
      expect(result.current.isCompacted).toBe(true);
    });
    expect(result.current.leaderboard).toHaveLength(1);
    expect(result.current.leaderboard[0].gamesPlayed).toBe(4);

    // sportFilter on live mode filters events by sportType (defaulting undefined -> 'volejbal')
    const mixedEvents: SportEvent[] = [
      { id: 'e1', title: 'V1', date: '2025-01-01', time: '18:00', location: 'H', totalCost: 100, accountNumber: '', participants: [{ userId: 'u1', name: 'Petr', status: 'joined', hasPaid: true }] },
      { id: 'e2', title: 'T1', date: '2025-01-02', time: '18:00', location: 'H', totalCost: 100, accountNumber: '', sportType: 'tenis', participants: [{ userId: 'u1', name: 'Petr', status: 'joined', hasPaid: true }] },
    ];
    const { result: liveVolejbal } = renderHook(() =>
      useCompactedStatistics(mixedEvents, dummyUser, false, [], 'last3months', 'volejbal')
    );
    await waitFor(() => expect(liveVolejbal.current.isSnapshotLoading).toBe(false));
    expect(liveVolejbal.current.personalStats?.eventsJoined).toBe(1);

    // Null currentUser in compacted mode
    const { result: nullUserRes } = renderHook(() =>
      useCompactedStatistics([], null, false, [], 'all', null)
    );
    await waitFor(() => expect(nullUserRes.current.isCompacted).toBe(true));
    expect(nullUserRes.current.personalStats).toBeNull();
    expect(nullUserRes.current.formTrend).toBeNull();

    // Snapshot load error falls back to live computation without crashing
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.mocked(storage.getCompactedStats).mockRejectedValueOnce(new Error('Network fail'));
    vi.mocked(storage.recomputeStats).mockRejectedValueOnce({});
    const { result: fallbackResult } = renderHook(() =>
      useCompactedStatistics([], dummyUser, false, [], 'all', null)
    );
    await waitFor(() => {
      expect(fallbackResult.current.isSnapshotLoading).toBe(false);
    });
    expect(fallbackResult.current.isCompacted).toBe(false);
    await act(async () => {
      await fallbackResult.current.recompute();
    });
    expect(fallbackResult.current.recomputeError).toBe('Chyba při přepočtu statistik.');
    warnSpy.mockRestore();
  });

  it('populates all bundle fields, splits active/inactive, falls back to all bundle when sport missing, and handles unmount & empty stats', async () => {
    const fullBundle: SportStatsBundle = {
      ...mockBundle,
      leaderboard: [
        { ...mockBundle.leaderboard[0], userId: 'u1', activityStatus: 'active' },
        { ...mockBundle.leaderboard[0], userId: 'u2', name: 'Eva', rank: 2, activityStatus: 'inactive' },
      ],
      formTrends: { u1: { currentForm: 'W', winRateLast5: 80, trend: 'up', history: ['W'] } as any },
      nemesisData: { u1: { nemesis: { opponentId: 'u2', opponentName: 'Eva', losses: 3, total: 4 }, favoriteRival: null } as any },
      clutchData: { u1: { deciderWins: 2, deciderTotal: 3, deciderWinRate: 67 } as any },
      dayHeatmaps: { u1: [{ day: 'Po', count: 5 }] as any },
      badges: [{ id: 'b1', name: 'Ironman', description: 'desc', icon: 'x', tier: 'gold', holderIds: ['u1'] } as any],
      duoStats: [{ player1Id: 'u1', player2Id: 'u2', player1Name: 'Petr', player2Name: 'Eva', gamesTogether: 3, winsTogether: 2, winRate: 0.67 } as any],
      monthlyTrends: [{ month: '2026-09', eventsCount: 4, avgFillRate: 0.8, totalCost: 400 } as any],
    };
    const snapshot: CompactedStats = {
      ...mockSnapshot,
      bySport: { all: fullBundle },
    };
    vi.mocked(storage.getCompactedStats).mockResolvedValue(snapshot);

    // sportFilter 'tenis' missing in bySport -> falls back to bySport.all
    const { result } = renderHook(() =>
      useCompactedStatistics([], dummyUser, false, [], 'all', 'tenis')
    );
    await waitFor(() => expect(result.current.isCompacted).toBe(true));

    expect(result.current.isReady).toBe(true);
    expect(result.current.activeLeaderboard.map(e => e.userId)).toEqual(['u1']);
    expect(result.current.inactiveLeaderboard.map(e => e.userId)).toEqual(['u2']);
    expect(result.current.formTrend).toEqual(fullBundle.formTrends.u1);
    expect(result.current.nemesis).toEqual(fullBundle.nemesisData.u1);
    expect(result.current.clutchData).toEqual(fullBundle.clutchData.u1);
    expect(result.current.dayHeatmap).toEqual(fullBundle.dayHeatmaps.u1);
    expect(result.current.badges).toEqual(fullBundle.badges);
    expect(result.current.duoStats).toEqual(fullBundle.duoStats);
    expect(result.current.monthlyTrends).toEqual(fullBundle.monthlyTrends);
    expect(result.current.eventHealth).toEqual(fullBundle.eventHealth);

    // Recompute returning undefined stats keeps previous snapshot
    vi.mocked(storage.recomputeStats).mockResolvedValueOnce({ success: true } as any);
    await act(async () => {
      await result.current.recompute();
    });
    expect(result.current.updatedAt).toBe('2026-10-14T03:00:00.000Z');

    // Unmount before in-flight loadSnapshot finishes should not crash or overwrite
    let resolvePending!: (v: CompactedStats) => void;
    vi.mocked(storage.getCompactedStats).mockReturnValueOnce(
      new Promise<CompactedStats>(res => { resolvePending = res; })
    );
    const { unmount } = renderHook(() =>
      useCompactedStatistics([], dummyUser, false, [], 'all', null)
    );
    unmount();
    resolvePending(snapshot);
  });
});
