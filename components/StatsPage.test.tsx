import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { StatsPage } from './StatsPage';
import { DEFAULT_SPORT_CONFIGS, SportEvent, User } from '../types';
import { useCompactedStatistics, CompactedStatisticsResult } from '../hooks/useCompactedStatistics';

vi.mock('../hooks/useCompactedStatistics', () => ({
  useCompactedStatistics: vi.fn(),
}));

const mockedUseCompactedStats = vi.mocked(useCompactedStatistics);

const currentUser: User = { id: 'u1', name: 'Jan Novák' };

const makeEvent = (id: string, sportType: 'volejbal' | 'tenis' = 'volejbal'): SportEvent => ({
  id,
  title: `Akce ${id}`,
  date: '2026-06-01',
  time: '18:00',
  location: 'Hala',
  totalCost: 1000,
  accountNumber: '123/0100',
  participants: [],
  sportType,
});

const makeStatsResult = (overrides: Partial<CompactedStatisticsResult> = {}): CompactedStatisticsResult => ({
  personalStats: {
    userId: 'u1',
    name: 'Jan Novák',
    totalEvents: 10,
    eventsJoined: 8,
    eventsDeclined: 1,
    eventsMaybe: 1,
    attendanceRate: 0.8,
    paymentRate: 1,
    totalPaid: 1600,
    totalOwed: 0,
    gamesPlayed: 12,
    gamesWon: 8,
    winRate: 8 / 12,
    winStreak: 2,
    longestWinStreak: 4,
    setsWon: 18,
    setsLost: 10,
    setWinRate: 18 / 28,
    favoriteLocation: 'Hala',
    currentStreak: 3,
    longestStreak: 5,
    eloRating: 1120,
    reliabilityScore: 95,
    dayOfWeekDistribution: [2, 0, 3, 1, 0, 2, 0],
  },
  monthlyTrends: [
    { month: '2026-05', label: 'květen 26', eventCount: 4, averageAttendance: 8, totalParticipants: 32 },
    { month: '2026-06', label: 'červen 26', eventCount: 6, averageAttendance: 10, totalParticipants: 60 },
  ],
  badges: [
    {
      type: 'ironman',
      userId: 'u1',
      userName: 'Jan Novák',
      label: 'Železný muž',
      description: 'Nejvíce účastí',
      value: '8 akcí',
      iconName: 'Flame',
    },
  ],
  duoStats: [
    {
      players: [
        { userId: 'u1', name: 'Jan Novák' },
        { userId: 'u2', name: 'Petr Svoboda' },
      ],
      gamesPlayed: 6,
      gamesWon: 5,
      winRate: 5 / 6,
      setsWon: 10,
      setsLost: 3,
      setWinRate: 10 / 13,
    },
  ],
  leaderboard: [
    {
      rank: 1,
      userId: 'u1',
      name: 'Jan Novák',
      eloRating: 1120,
      compositeScore: 1085,
      winRate: 0.67,
      gamesPlayed: 12,
      attendanceRate: 0.8,
      reliabilityScore: 95,
      currentStreak: 3,
      recentResults: [true, true, false],
      activityStatus: 'active',
    },
    {
      rank: 2,
      userId: 'u2',
      name: 'Petr Svoboda',
      eloRating: 1050,
      compositeScore: 990,
      winRate: 0.5,
      gamesPlayed: 10,
      attendanceRate: 0.6,
      reliabilityScore: 80,
      currentStreak: 1,
      recentResults: [false, true],
      activityStatus: 'lapsing',
    },
    {
      rank: 3,
      userId: 'u3',
      name: 'Karel Dvořák',
      eloRating: 980,
      compositeScore: 820,
      winRate: 0.4,
      gamesPlayed: 5,
      attendanceRate: 0.2,
      reliabilityScore: 60,
      currentStreak: 0,
      recentResults: [],
      activityStatus: 'inactive',
    },
  ],
  activeLeaderboard: [],
  inactiveLeaderboard: [],
  formTrend: {
    last5WinRate: 0.8,
    last10WinRate: 0.7,
    allTimeWinRate: 0.65,
    trend: 'up',
    recentResults: [true, true, false, true, true],
  },
  nemesis: {
    favorite: { userId: 'u4', name: 'Tomáš Král', gamesAgainst: 5, winRate: 0.8 },
    nemesis: { userId: 'u5', name: 'Lukáš Malý', gamesAgainst: 4, winRate: 0.25 },
  },
  eventHealth: {
    avgFillRate: 0.85,
    avgSetMargin: 3.4,
    mostCompetitiveGames: [
      { eventId: 'e1', eventTitle: 'Finále', date: '2026-06-01', avgMargin: 2.0 },
    ],
  },
  clutchData: {
    clutchSetsPlayed: 6,
    clutchWinRate: 4 / 6,
    blowoutWinRate: 0.75,
  },
  dayHeatmap: [2, 0, 3, 1, 0, 2, 0],
  isReady: true,
  isCompacted: false,
  updatedAt: null,
  isSnapshotLoading: false,
  isRecomputing: false,
  recomputeError: null,
  recompute: vi.fn(),
  ...overrides,
});

describe('StatsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedUseCompactedStats.mockReturnValue(makeStatsResult());
  });

  it('renders empty state when fewer than 3 events exist', () => {
    const events = [makeEvent('e1'), makeEvent('e2')];
    render(
      <StatsPage
        events={events}
        currentUser={currentUser}
        isLoading={false}
        onClose={vi.fn()}
        sportConfigs={DEFAULT_SPORT_CONFIGS}
      />
    );

    expect(screen.getByText('Zatím není dostatek dat')).toBeInTheDocument();
    expect(screen.getByText('Vytvořte více událostí pro zobrazení statistik.')).toBeInTheDocument();
  });

  it('renders full stats cards, active leaderboard, and toggles inactive players', () => {
    const events = [makeEvent('e1'), makeEvent('e2'), makeEvent('e3')];
    render(
      <StatsPage
        events={events}
        currentUser={currentUser}
        isLoading={false}
        onClose={vi.fn()}
        sportConfigs={DEFAULT_SPORT_CONFIGS}
      />
    );

    // Leaderboard active vs inactive
    expect(screen.getByText('Žebříček')).toBeInTheDocument();
    expect(screen.getAllByText('Jan Novák').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Petr Svoboda').length).toBeGreaterThan(0);
    expect(screen.getByText('Pauza')).toBeInTheDocument();
    expect(screen.getByText('🔥 3')).toBeInTheDocument();

    // Inactive player initially hidden behind collapsible toggle
    expect(screen.queryByText('Karel Dvořák')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Neaktivní hráči (1)'));
    expect(screen.getByText('Karel Dvořák')).toBeInTheDocument();

    // Other sections
    expect(screen.getByText('Moje forma')).toBeInTheDocument();
    expect(screen.getByText('Denní rozložení')).toBeInTheDocument();
    expect(screen.getByText('Soupeři')).toBeInTheDocument();
    expect(screen.getByText('Tomáš Král')).toBeInTheDocument();
    expect(screen.getByText('Lukáš Malý')).toBeInTheDocument();
    expect(screen.getByText('Clutch faktor')).toBeInTheDocument();
    expect(screen.getByText('Přehled')).toBeInTheDocument();
    expect(screen.getByText('Ocenění')).toBeInTheDocument();
    expect(screen.getByText('Nejlepší dvojice')).toBeInTheDocument();
    expect(screen.getByText('Zdraví událostí')).toBeInTheDocument();
    expect(screen.getByText('Měsíční přehled')).toBeInTheDocument();
  });

  it('switches time horizon filters and shows compacted status + recompute action on "all"', () => {
    const recomputeMock = vi.fn();
    mockedUseCompactedStats.mockReturnValue(
      makeStatsResult({
        isCompacted: true,
        updatedAt: '2026-06-15T10:30:00Z',
        recompute: recomputeMock,
      })
    );

    const events = [makeEvent('e1'), makeEvent('e2'), makeEvent('e3')];
    render(
      <StatsPage
        events={events}
        currentUser={currentUser}
        isLoading={false}
        onClose={vi.fn()}
        sportConfigs={DEFAULT_SPORT_CONFIGS}
      />
    );

    // Default timeFilter is 'last3months'
    expect(mockedUseCompactedStats).toHaveBeenLastCalledWith(
      events,
      currentUser,
      false,
      DEFAULT_SPORT_CONFIGS,
      'last3months',
      null
    );

    fireEvent.click(screen.getByText('Tento rok'));
    expect(mockedUseCompactedStats).toHaveBeenLastCalledWith(
      events,
      currentUser,
      false,
      DEFAULT_SPORT_CONFIGS,
      'year',
      null
    );

    fireEvent.click(screen.getByText('Celá historie'));
    expect(mockedUseCompactedStats).toHaveBeenLastCalledWith(
      events,
      currentUser,
      false,
      DEFAULT_SPORT_CONFIGS,
      'all',
      null
    );

    expect(screen.getByText(/Předpočteno ze serveru/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Přepočítat'));
    expect(recomputeMock).toHaveBeenCalledTimes(1);
  });

  it('filters by sport and shows sport-specific empty state when selected sport has < 3 events', () => {
    const events = [
      makeEvent('e1', 'volejbal'),
      makeEvent('e2', 'volejbal'),
      makeEvent('e3', 'volejbal'),
      makeEvent('e4', 'tenis'),
    ];
    render(
      <StatsPage
        events={events}
        currentUser={currentUser}
        isLoading={false}
        onClose={vi.fn()}
        sportConfigs={DEFAULT_SPORT_CONFIGS}
      />
    );

    const sportFilterContainer = screen.getByTestId('stats-sport-filter');
    expect(sportFilterContainer).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Tenis/i }));
    expect(mockedUseCompactedStats).toHaveBeenLastCalledWith(
      events,
      currentUser,
      false,
      DEFAULT_SPORT_CONFIGS,
      'last3months',
      'tenis'
    );
    expect(screen.getByText('Pro tento sport nemáte dostatek událostí.')).toBeInTheDocument();

    // Reset back to all sports
    fireEvent.click(screen.getByRole('button', { name: 'Všechny sporty' }));
    expect(screen.getByText('Žebříček')).toBeInTheDocument();
  });

  it('shows insufficient data placeholders when leaderboard, nemesis, and clutch lack data', () => {
    mockedUseCompactedStats.mockReturnValue(
      makeStatsResult({
        leaderboard: [],
        nemesis: { favorite: null, nemesis: null },
        clutchData: { clutchSetsPlayed: 1, clutchWinRate: null, blowoutWinRate: null },
        badges: [],
        duoStats: [],
        monthlyTrends: [],
        recomputeError: 'Nepodařilo se přepočítat',
      })
    );

    const events = [makeEvent('e1'), makeEvent('e2'), makeEvent('e3')];
    render(
      <StatsPage
        events={events}
        currentUser={currentUser}
        isLoading={true}
        onClose={vi.fn()}
        sportConfigs={DEFAULT_SPORT_CONFIGS}
      />
    );

    expect(screen.getByText('Nedostatek dat pro žebříček (min. 3 události a 5 zápasů na hráče)')).toBeInTheDocument();
    expect(screen.getByText('Nedostatek dat o soupeřích (min. 3 zápasy proti jednomu hráči)')).toBeInTheDocument();
    expect(screen.getByText('Nedostatek těsných setů pro clutch statistiku (min. 5 setů s rozdílem ≤2)')).toBeInTheDocument();
    expect(screen.getByText('Nepodařilo se přepočítat')).toBeInTheDocument();
  });

  it('calls onClose when back button is clicked', () => {
    const onClose = vi.fn();
    render(
      <StatsPage
        events={[]}
        currentUser={currentUser}
        isLoading={false}
        onClose={onClose}
        sportConfigs={DEFAULT_SPORT_CONFIGS}
      />
    );

    fireEvent.click(screen.getByTitle('Zpět'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
