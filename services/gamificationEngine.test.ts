import { describe, it, expect } from 'vitest';
import {
  getXpDeltaForLevel,
  calculateLevelFromTotalXp,
  getRankForLevel,
  isValidSetScore,
  calculateEventXp,
  sanitizeRadarStat,
  calculatePlayerAttributes,
  generateActiveQuests,
  computePlayerGamification,
} from './gamificationEngine';
import { SportEvent, User } from '../types';

describe('Gamification Engine: Level Curve & Ranks', () => {
  it('correctly calculates XP deltas across all 4 phases', () => {
    // Phase 1 (1–5): 50 + 100 * (L - 1)
    expect(getXpDeltaForLevel(2)).toBe(150);
    expect(getXpDeltaForLevel(3)).toBe(250);
    expect(getXpDeltaForLevel(4)).toBe(350);
    expect(getXpDeltaForLevel(5)).toBe(450);

    // Phase 2 (6–15): 500 + 50 * (L - 5)
    expect(getXpDeltaForLevel(6)).toBe(550);
    expect(getXpDeltaForLevel(10)).toBe(750);
    expect(getXpDeltaForLevel(15)).toBe(1000);

    // Phase 3 (16–35): 1000 + 25 * (L - 15)
    expect(getXpDeltaForLevel(16)).toBe(1025);
    expect(getXpDeltaForLevel(25)).toBe(1250);
    expect(getXpDeltaForLevel(35)).toBe(1500);

    // Phase 4 (36+): 1500 fixně
    expect(getXpDeltaForLevel(36)).toBe(1500);
    expect(getXpDeltaForLevel(50)).toBe(1500);
  });

  it('calculates initial Level 1 for 0 XP', () => {
    const res = calculateLevelFromTotalXp(0);
    expect(res.currentLevel).toBe(1);
    expect(res.xpInCurrentLevel).toBe(0);
    expect(res.xpForNextLevel).toBe(150);
    expect(res.levelProgressPercent).toBe(0);
    expect(res.rankTitle).toBe('Antukový zelenáč');
    expect(res.rankTier).toBe('bronze');
  });

  it('advances to Level 2 after 150 XP (first match)', () => {
    const res = calculateLevelFromTotalXp(200);
    expect(res.currentLevel).toBe(2);
    expect(res.xpInCurrentLevel).toBe(50);
    expect(res.xpForNextLevel).toBe(250);
    expect(res.levelProgressPercent).toBe(20);
    expect(res.rankTitle).toBe('Volejbalový rekrut');
    expect(res.rankTier).toBe('bronze');
  });

  it('matches silver tier at Level 10 and gold at Level 16', () => {
    expect(getRankForLevel(10).tier).toBe('silver');
    expect(getRankForLevel(10).title).toBe('Týmový pilíř');

    expect(getRankForLevel(16).tier).toBe('gold');
    expect(getRankForLevel(16).title).toBe('Mistr plachtícího servisu');

    expect(getRankForLevel(50).tier).toBe('hall_of_fame');
    expect(getRankForLevel(50).title).toBe('Volejbalová Síň slávy');
  });

  it('guarantees monotonic high-water mark (never deranks)', () => {
    // Player previously earned Level 12 (highestLevelAchieved = 12)
    // but totalXp recalculation temporarily drops to 500 XP
    const res = calculateLevelFromTotalXp(500, 12);
    expect(res.currentLevel).toBe(12);
    expect(res.levelProgressPercent).toBe(0);
  });
});

describe('Gamification Engine: Anti-Farming & Set Validation', () => {
  it('validates genuine volleyball sets and rejects spam scores', () => {
    expect(isValidSetScore([25, 20])).toBe(true);
    expect(isValidSetScore([26, 24])).toBe(true);
    expect(isValidSetScore([15, 13])).toBe(true); // valid tiebreak

    // Spam / invalid scores
    expect(isValidSetScore([1, 0])).toBe(false);
    expect(isValidSetScore([5, 3])).toBe(false);
    expect(isValidSetScore([25, 25])).toBe(false); // no 2 pt diff
    expect(isValidSetScore([14, 12])).toBe(false); // below 15
  });

  it('calculates event XP with attendance, on-time payment, and caps at 320 XP', () => {
    const event: SportEvent = {
      id: 'ev-1',
      title: 'Volejbal',
      date: '2026-10-10',
      time: '18:00',
      location: 'Hala',
      totalCost: 1000,
      accountNumber: '123/0100',
      participants: [
        {
          userId: 'u1',
          name: 'Lukáš',
          status: 'joined',
          hasPaid: true,
          firstJoinedAt: new Date('2026-10-07T12:00:00').getTime(), // >48h Early bird!
        },
      ],
      teams: [
        [{ userId: 'u1', name: 'Lukáš' }],
        [{ userId: 'u2', name: 'Petr' }],
      ],
      winningTeam: 0,
      score: [
        [25, 20],
        [26, 24], // clutch!
      ],
    };

    const result = calculateEventXp(event, 'u1', 3); // with On-Fire streak >= 3
    expect(result.details.attendance).toBe(100);
    expect(result.details.earlyBird).toBe(30);
    expect(result.details.onTimePayment).toBe(25);
    expect(result.details.setsPlayed).toBe(20); // 2 sets * 10
    expect(result.details.setsWon).toBe(30); // 2 sets * 15
    expect(result.details.matchWon).toBe(30);
    expect(result.details.clutchMoments).toBe(25); // 1 clutch set * 25
    expect(result.details.onFireBonus).toBeGreaterThan(0);
    expect(result.xp).toBeLessThanOrEqual(320); // Hard cap check
  });

  it('awards flat 25 XP compensation for historical events with no recorded scores', () => {
    const historicalEvent: SportEvent = {
      id: 'ev-old',
      title: 'Starý Volejbal',
      date: '2026-01-10',
      time: '18:00',
      location: 'Hala',
      totalCost: 1000,
      accountNumber: '123/0100',
      participants: [
        { userId: 'u1', name: 'Lukáš', status: 'joined', hasPaid: true },
      ],
    };

    const res = calculateEventXp(historicalEvent, 'u1', 0);
    expect(res.details.attendance).toBe(100);
    expect(res.details.setsPlayed).toBe(25); // compensation
    expect(res.details.onTimePayment).toBe(25);
    expect(res.xp).toBe(150);
  });
});

describe('Gamification Engine: Radar Attributes (50–99 Scale)', () => {
  it('sanitizes NaN and null values safely into 50–99 range', () => {
    expect(sanitizeRadarStat(NaN)).toBe(70);
    expect(sanitizeRadarStat(null)).toBe(70);
    expect(sanitizeRadarStat(undefined)).toBe(70);
    expect(sanitizeRadarStat(120)).toBe(99);
    expect(sanitizeRadarStat(30)).toBe(50);
    expect(sanitizeRadarStat(84.7)).toBe(85);
  });

  it('calibrates ELO form correctly for amateur range (850–1150)', () => {
    const events: SportEvent[] = [
      {
        id: 'ev-1',
        title: 'Volejbal',
        date: '2026-10-01',
        time: '18:00',
        location: 'Hala',
        totalCost: 1000,
        accountNumber: '123/0100',
        participants: [{ userId: 'u1', name: 'Lukáš', status: 'joined', hasPaid: true }],
        teams: [
          [{ userId: 'u1', name: 'Lukáš' }, { userId: 'u2', name: 'Petr' }],
          [{ userId: 'u3', name: 'Jan' }, { userId: 'u4', name: 'Tomáš' }],
        ],
        winningTeam: 0,
        score: [[25, 23]],
      },
    ];

    const attrs = calculatePlayerAttributes(events, 'u1', { eloRating: 1100, currentStreak: 1 }, ['u1', 'u2', 'u3', 'u4']);
    expect(attrs.reliability).toBeGreaterThanOrEqual(50);
    expect(attrs.reliability).toBeLessThanOrEqual(99);
    expect(attrs.form).toBeGreaterThan(70); // 1100 ELO + win
    expect(attrs.clutch).toBeGreaterThan(60); // Bayes smoothed
    expect(attrs.teamplay).toBeGreaterThanOrEqual(50);
    expect(attrs.endurance).toBeGreaterThanOrEqual(50);
  });
});

describe('Gamification Engine: Streaks & Season Pause', () => {
  it('preserves attendance streak across a season pause (>14 days gap)', () => {
    const events: SportEvent[] = [
      {
        id: 'ev-dec',
        date: '2025-12-15',
        time: '18:00',
        title: 'Volejbal',
        location: 'Hala',
        totalCost: 1000,
        accountNumber: '123/0100',
        participants: [{ userId: 'u1', name: 'Lukáš', status: 'joined', hasPaid: true }],
      },
      {
        id: 'ev-jan',
        date: '2026-01-10', // 26 days gap (Vánoční pauza)
        time: '18:00',
        title: 'Volejbal',
        location: 'Hala',
        totalCost: 1000,
        accountNumber: '123/0100',
        participants: [{ userId: 'u1', name: 'Lukáš', status: 'joined', hasPaid: true }],
      },
    ];

    const state = computePlayerGamification(events, 'u1');
    expect(state.currentAttendanceStreak).toBe(2); // Streak was preserved!
  });

  it('resets streak if player declines an event', () => {
    const events: SportEvent[] = [
      {
        id: 'ev-1',
        date: '2026-10-01',
        time: '18:00',
        title: 'Volejbal',
        location: 'Hala',
        totalCost: 1000,
        accountNumber: '123/0100',
        participants: [{ userId: 'u1', name: 'Lukáš', status: 'joined', hasPaid: true }],
      },
      {
        id: 'ev-2',
        date: '2026-10-08',
        time: '18:00',
        title: 'Volejbal',
        location: 'Hala',
        totalCost: 1000,
        accountNumber: '123/0100',
        participants: [{ userId: 'u1', name: 'Lukáš', status: 'declined', hasPaid: false }],
      },
    ];

    const state = computePlayerGamification(events, 'u1');
    expect(state.currentAttendanceStreak).toBe(0);
  });
});

describe('Gamification Engine: Quests & Milestones', () => {
  it('generates active quests with correct progress', () => {
    const events: SportEvent[] = [
      {
        id: 'ev-1',
        date: new Date().toISOString().split('T')[0],
        time: '18:00',
        title: 'Volejbal',
        location: 'Hala',
        totalCost: 1000,
        accountNumber: '123/0100',
        participants: [{ userId: 'u1', name: 'Lukáš', status: 'joined', hasPaid: true }],
      },
    ];

    const quests = generateActiveQuests(events, 'u1');
    expect(quests.length).toBe(3);
    const weeklyQuest = quests.find(q => q.id === 'quest-weekly-2');
    expect(weeklyQuest?.progress).toBe(1);
    expect(weeklyQuest?.goal).toBe(2);
    expect(weeklyQuest?.isCompleted).toBe(false);

    const cleanSheetQuest = quests.find(q => q.id === 'quest-clean-sheet');
    expect(cleanSheetQuest?.isCompleted).toBe(true);
  });
});

describe('Gamification Engine: Boundary Conditions', () => {
  it('handles getXpDeltaForLevel boundaries at <=1, 5/6, 15/16, and 35/36', () => {
    expect(getXpDeltaForLevel(0)).toBe(0);
    expect(getXpDeltaForLevel(1)).toBe(0);
    expect(getXpDeltaForLevel(5)).toBe(450);
    expect(getXpDeltaForLevel(6)).toBe(550);
    expect(getXpDeltaForLevel(15)).toBe(1000);
    expect(getXpDeltaForLevel(16)).toBe(1025);
    expect(getXpDeltaForLevel(35)).toBe(1500);
    expect(getXpDeltaForLevel(36)).toBe(1500);
  });

  it('advances exact boundary XP and produces deficit hint tiers', () => {
    const exactLvl2 = calculateLevelFromTotalXp(150);
    expect(exactLvl2.currentLevel).toBe(2);
    expect(exactLvl2.xpInCurrentLevel).toBe(0);
    expect(exactLvl2.xpForNextLevel).toBe(250);
    expect(exactLvl2.nextLevelDeficit).toBe(250);
    expect(exactLvl2.nextLevelHintText).toContain('250 XP');

    // <= 100 XP deficit hint
    const closeLvl2 = calculateLevelFromTotalXp(100); // 150 - 100 = 50 deficit
    expect(closeLvl2.nextLevelDeficit).toBe(50);
    expect(closeLvl2.nextLevelHintText).toContain('už jen 50 XP');

    // <= 200 XP deficit hint (Level 2 needs 250; at 150+100=250 -> deficit 150)
    const midLvl2 = calculateLevelFromTotalXp(250);
    expect(midLvl2.nextLevelDeficit).toBe(150);
    expect(midLvl2.nextLevelHintText).toContain('Už jen 150 XP');
  });

  it('enforces exact 2-point diff and 15-point tiebreak boundaries in isValidSetScore', () => {
    expect(isValidSetScore([15, 14])).toBe(false);
    expect(isValidSetScore([15, 13])).toBe(true);
    expect(isValidSetScore([13, 15])).toBe(true);
    expect(isValidSetScore([25, 24])).toBe(false);
    expect(isValidSetScore([25, 23])).toBe(true);
    expect(isValidSetScore([27, 25])).toBe(true);
  });

  it('returns 0 XP for non-joined/absent user and awards lastMinuteHero, comeback, and threeSetBattle bonuses', () => {
    const event: SportEvent = {
      id: 'ev-comeback',
      title: 'Volejbal',
      date: '2026-10-10',
      time: '18:00',
      location: 'Hala',
      totalCost: 1000,
      accountNumber: '123/0100',
      participants: [
        {
          userId: 'u1',
          name: 'Lukáš',
          status: 'joined',
          hasPaid: false,
          firstJoinedAt: new Date('2026-10-10T10:00:00').getTime(), // 8h before (<12h => lastMinuteHero)
        },
        { userId: 'u2', name: 'Petr', status: 'declined', hasPaid: false },
      ],
      teams: [
        [{ userId: 'u1', name: 'Lukáš' }],
        [{ userId: 'u2', name: 'Petr' }],
      ],
      winningTeam: 0,
      score: [
        [20, 25], // lost 1st set
        [25, 18], // won 2nd
        [15, 13], // won 3rd clutch tiebreak
      ],
      eventAwards: {
        mvpUserId: 'u1',
        fairPlayUserId: 'u1',
      },
    };

    expect(calculateEventXp(event, 'u2', 0).xp).toBe(0);
    expect(calculateEventXp(event, 'missing', 0).xp).toBe(0);

    const streak2 = calculateEventXp(event, 'u1', 2);
    expect(streak2.details.onFireBonus).toBe(0);

    const res = calculateEventXp(event, 'u1', 3);
    expect(res.details.lastMinuteHero).toBe(40);
    expect(res.details.earlyBird).toBe(0);
    expect(res.details.onTimePayment).toBe(0);
    expect(res.details.comebackBonus).toBe(25);
    expect(res.details.threeSetBattle).toBe(20);
    expect(res.details.mvpAward).toBe(40);
    expect(res.details.fairPlayAward).toBe(30);
    expect(res.details.onFireBonus).toBeGreaterThan(0);
    expect(res.xp).toBe(320); // capped at 320
  });

  it('covers level progress pluralization, invalid set score shapes, earlyBird boundary, gameHistory rounds, attributes, and streak shields', () => {
    // Exact 100 / 200 / >200 deficit boundaries and pluralization ('zápasy' vs 'zápasů')
    expect(calculateLevelFromTotalXp(50).nextLevelHintText).toContain('už jen 100 XP');
    expect(calculateLevelFromTotalXp(200).nextLevelHintText).toContain('Už jen 200 XP');
    expect(calculateLevelFromTotalXp(450).nextLevelHintText).toContain('300 XP (cca 2 zápasy)');
    // At high-water mark 15 with 0 XP -> xpForNextLevel(16)=1025 -> approxGames=6 -> 'zápasů'
    const lvlHigh = calculateLevelFromTotalXp(0, 15);
    expect(lvlHigh.nextLevelHintText).toContain('cca 6 zápasů');
    expect(lvlHigh.currentLevel).toBe(15);

    // Non-array / wrong-length / non-number set guards
    expect(isValidSetScore(null as any)).toBe(false);
    expect(isValidSetScore([25] as any)).toBe(false);
    expect(isValidSetScore(['25', 20] as any)).toBe(false);
    expect(isValidSetScore([14, 12])).toBe(false);

    // Exact 48h earlyBird boundary & default time '18:00' + ironmanUserId + gameHistory with team1
    const multiRoundEvent: SportEvent = {
      id: 'ev-gh',
      title: 'Liga',
      date: '2026-10-10',
      time: '', // defaults to 18:00
      location: 'Hala',
      totalCost: 1000,
      accountNumber: '',
      participants: [
        {
          userId: 'u1',
          name: 'Lukáš',
          status: 'joined',
          hasPaid: true,
          firstJoinedAt: new Date('2026-10-08T18:00:00').getTime(), // exact 48h -> earlyBird
          kudosReceived: ['u2', 'u3'],
        },
        { userId: 'u2', name: 'Petr', status: 'joined', hasPaid: false },
      ],
      gameHistory: [
        {
          teams: [[{ userId: 'u2', name: 'Petr' }], [{ userId: 'u1', name: 'Lukáš' }]],
          winningTeam: 1,
          score: [[23, 25], [20, 25]], // 1 clutch set (diff 2), 1 blowout
        },
        {
          // u1 not in this round -> skipped cleanly
          teams: [[{ userId: 'u2', name: 'Petr' }], [{ userId: 'u3', name: 'Jan' }]],
          winningTeam: 0,
          score: [[25, 10]],
        },
      ],
      eventAwards: { ironmanUserId: 'u1', mvpUserId: 'u1' },
    };

    const evXp = calculateEventXp(multiRoundEvent, 'u1', 0);
    expect(evXp.details.earlyBird).toBe(30);
    expect(evXp.details.onTimePayment).toBe(25);
    expect(evXp.details.fairPlayAward).toBe(30);
    expect(evXp.details.mvpAward).toBe(40);
    expect(evXp.details.clutchMoments).toBe(25);

    // Attributes & full profile across 6 past events (including >14d gap freeze, declined reset, shields=1)
    const pastSeries: SportEvent[] = [
      { ...multiRoundEvent, id: 'p1', date: '2025-01-01' },
      { ...multiRoundEvent, id: 'p2', date: '2025-01-05' },
      {
        ...multiRoundEvent,
        id: 'p3',
        date: '2025-01-25', // +20 days (>14d gap)
        participants: [{ userId: 'u1', name: 'Lukáš', status: 'maybe', hasPaid: false }],
        gameHistory: undefined,
      },
      { ...multiRoundEvent, id: 'p4', date: '2025-02-01' },
      { ...multiRoundEvent, id: 'p5', date: '2025-02-08' },
      { ...multiRoundEvent, id: 'p6', date: '2025-02-15' },
    ];

    const attrs = calculatePlayerAttributes(pastSeries, 'u1', { eloRating: 1150 } as any, ['u1', 'u2', 'u3', 'u4']);
    expect(attrs.reliability).toBeGreaterThan(75);
    expect(attrs.form).toBe(99); // elo 1150 -> normElo 1, last5WinRate 1
    expect(attrs.clutch).toBeGreaterThan(75);
    expect(attrs.endurance).toBe(60); // 5 joined / 25 * 49 + 50 = 59.8 -> 60

    const profile = computePlayerGamification(pastSeries, 'u1', { id: 'u1', name: 'Lukáš', highestLevelAchieved: 2 }, ['u1', 'u2'], { eloRating: 1000 });
    expect(profile.currentAttendanceStreak).toBe(3); // p4, p5, p6 after maybe reset
    expect(profile.longestAttendanceStreak).toBe(3);
    expect(profile.isOnFire).toBe(true);
    expect(profile.streakShieldsAvailable).toBe(1); // 5 joined -> floor(5/5)=1
    expect(profile.mvpAwardsCount).toBe(6);
    expect(profile.kudosCount).toBe(10); // 5 joined events * 2 kudos
  });

  it('asserts exact uncapped XP sum, lastMinuteHero hour boundaries (<=0, 12, 13), non-comeback loss, and 0/10 quest completion', () => {
    // 1. Uncapped XP sum check: attendance(50) + lastMinuteHero(40) + onTimePayment(25) + 1 setPlayed(15) + 1 setWon(15) + matchWon(40) = 185
    const makeTimed = (joinIso: string, score: [number, number][], winningTeam: 0 | 1): SportEvent => ({
      id: 'ev-t',
      title: 'Test',
      date: '2026-10-10',
      time: '18:00',
      location: 'Hala',
      totalCost: 200,
      accountNumber: '',
      participants: [
        { userId: 'u1', name: 'Lukáš', status: 'joined', hasPaid: true, firstJoinedAt: new Date(joinIso).getTime() },
      ],
      teams: [[{ userId: 'u1', name: 'Lukáš' }], [{ userId: 'u2', name: 'Petr' }]],
      winningTeam,
      score,
    });

    // Exactly 12h before (06:00 vs 18:00) -> lastMinuteHero(40)
    const h12 = calculateEventXp(makeTimed('2026-10-10T06:00:00', [[25, 18]], 0), 'u1', 0);
    expect(h12.details.lastMinuteHero).toBe(40);
    expect(h12.details.comebackBonus).toBe(0);
    expect(h12.xp).toBe(220);
    expect(h12.xp).toBe(
      h12.details.attendance + h12.details.earlyBird + h12.details.lastMinuteHero +
      h12.details.onTimePayment + h12.details.setsPlayed + h12.details.setsWon +
      h12.details.matchWon + h12.details.clutchMoments + h12.details.comebackBonus +
      h12.details.threeSetBattle + h12.details.mvpAward + h12.details.fairPlayAward +
      h12.details.onFireBonus
    );

    // 13h before -> neither earlyBird nor lastMinuteHero; 0h (exact event start) -> neither
    const h13 = calculateEventXp(makeTimed('2026-10-10T05:00:00', [[25, 18]], 0), 'u1', 0);
    expect(h13.details.lastMinuteHero).toBe(0);
    expect(h13.details.earlyBird).toBe(0);

    const h0 = calculateEventXp(makeTimed('2026-10-10T18:00:00', [[25, 18]], 0), 'u1', 0);
    expect(h0.details.lastMinuteHero).toBe(0);

    // Losing set 1 AND losing match -> NO comebackBonus
    const lossMatch = calculateEventXp(makeTimed('2026-10-08T00:00:00', [[18, 25], [20, 25]], 1), 'u1', 0);
    expect(lossMatch.details.comebackBonus).toBe(0);
    expect(lossMatch.details.matchWon).toBe(0);

    // 2. Quests at 0 joined vs 10 joined within last 7 days + shields cap at 2 for 15 events
    const zeroQuests = generateActiveQuests([], 'u1');
    expect(zeroQuests.find(q => q.id === 'quest-clean-sheet')).toMatchObject({ progress: 1, goal: 1, isCompleted: false });
    expect(zeroQuests.find(q => q.id === 'quest-marathon-10')).toMatchObject({ progress: 0, goal: 10, isCompleted: false });

    const todayStr = new Date().toISOString().split('T')[0];
    const tenPast: SportEvent[] = Array.from({ length: 10 }, (_, i) => ({
      id: `q-${i}`,
      title: 'Hra',
      date: i === 9 ? todayStr : `2025-01-${String(i + 1).padStart(2, '0')}`,
      time: '18:00',
      location: 'Hala',
      totalCost: 200,
      accountNumber: '',
      participants: [{ userId: 'u1', name: 'Lukáš', status: 'joined', hasPaid: i < 9 }],
    }));
    const q10 = generateActiveQuests([...tenPast, { ...tenPast[9], id: 'q-today-2' }], 'u1');
    expect(q10.find(q => q.id === 'quest-weekly-2')?.isCompleted).toBe(true);
    expect(q10.find(q => q.id === 'quest-clean-sheet')?.isCompleted).toBe(false);
    expect(q10.find(q => q.id === 'quest-marathon-10')?.isCompleted).toBe(true);

    // Extreme ELO clamping (<850 and >1150) + shields capped at 2 when 15 joined events
    const fifteen = Array.from({ length: 15 }, (_, i) => ({ ...tenPast[0], id: `s-${i}`, date: `2025-01-${String(i + 1).padStart(2, '0')}` }));
    const attrLow = calculatePlayerAttributes(fifteen, 'u1', { eloRating: 700 } as any, ['u1', 'u2']);
    expect(attrLow.form).toBe(62); // round(50 + 49 * (0.5*0.5 + 0.5*0)) = round(62.25) = 62
    const profile15 = computePlayerGamification(fifteen, 'u1');
    expect(profile15.streakShieldsAvailable).toBe(2);
  });
});
