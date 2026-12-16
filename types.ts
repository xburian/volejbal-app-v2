export type SportType = 'volejbal' | 'tenis' | 'badminton';

/** Runtime array of allowed sport types — used for validation / filtering */
export const VALID_SPORT_TYPES: SportType[] = ['volejbal', 'tenis', 'badminton'];

export const SPORT_EMOJI: Record<SportType, string> = {
  volejbal: '🏐',
  tenis: '🎾',
  badminton: '🏸',
};

/** Mask a bank account number, showing only the last 8 characters */
export const maskAccountNumber = (accountNumber: string): string => {
  if (accountNumber.length <= 8) return accountNumber;
  return '•••' + accountNumber.slice(-8);
};

export interface VenuePreset {
  name: string;
  defaultCost?: number;
}

export interface SportConfig {
  type: SportType;
  label: string;
  maxPlayers: number;
  minPlayers?: number;
  defaultCost: number;
  defaultLocation: string;
  /** null = split evenly into 2 teams, number = fixed team size (e.g. 2 for doubles) */
  teamSize: number | null;
  multisportDiscount?: number;
  multisportMode?: 'pool' | 'holder';
  venuePresets?: VenuePreset[];
}

export const DEFAULT_SPORT_CONFIGS: SportConfig[] = [
  { type: 'volejbal', label: 'Volejbal', maxPlayers: 12, minPlayers: 6, defaultCost: 1000, defaultLocation: 'Hala', teamSize: null },
  { type: 'tenis', label: 'Tenis', maxPlayers: 4, minPlayers: 2, defaultCost: 500, defaultLocation: 'Tenisový kurt', teamSize: 2 },
  { type: 'badminton', label: 'Badminton', maxPlayers: 4, minPlayers: 2, defaultCost: 400, defaultLocation: 'Sportovní centrum', teamSize: 2 },
];

export type ResolvedSportConfig = SportConfig & { minPlayers: number };

/** Default minimum players required for a sport type */
export const getDefaultMinPlayers = (sportType: SportType = 'volejbal'): number =>
  DEFAULT_SPORT_CONFIGS.find(c => c.type === sportType)?.minPlayers ?? 2;

/** Normalize a SportConfig so maxPlayers >= 1 and minPlayers is within [1, maxPlayers] */
export const normalizeSportConfig = (config: SportConfig): ResolvedSportConfig => {
  const maxPlayers = Math.max(1, Number(config.maxPlayers) || 1);
  const fallbackMin = getDefaultMinPlayers(config.type);
  const rawMin = config.minPlayers ?? fallbackMin;
  const parsedMin = Number(rawMin);
  const minPlayers = Math.min(maxPlayers, Math.max(1, Number.isFinite(parsedMin) && parsedMin > 0 ? parsedMin : fallbackMin));
  const multisportDiscount = Math.max(0, Number(config.multisportDiscount) || 0);
  const multisportMode = config.multisportMode === 'holder' ? 'holder' : 'pool';
  const venuePresets = Array.isArray(config.venuePresets)
    ? config.venuePresets
        .filter(v => v && typeof v.name === 'string' && v.name.trim().length > 0)
        .map(v => ({
          name: v.name.trim(),
          ...(v.defaultCost !== undefined && Number.isFinite(Number(v.defaultCost))
            ? { defaultCost: Math.max(0, Number(v.defaultCost)) }
            : {}),
        }))
    : undefined;
  return {
    ...config,
    maxPlayers,
    minPlayers,
    ...(config.multisportDiscount !== undefined ? { multisportDiscount } : {}),
    ...(config.multisportMode !== undefined ? { multisportMode } : {}),
    ...(venuePresets ? { venuePresets } : {}),
  };
};

/** Resolve the effective SportConfig for a sport type from configured list or defaults */
export const resolveSportConfig = (
  sportType: SportType | undefined,
  sportConfigs: SportConfig[] = [],
): ResolvedSportConfig => {
  const type = sportType ?? 'volejbal';
  const found =
    sportConfigs.find(c => c.type === type) ??
    DEFAULT_SPORT_CONFIGS.find(c => c.type === type) ??
    DEFAULT_SPORT_CONFIGS[0];
  return normalizeSportConfig(found);
};

export interface Team {
  id: string;
  name: string;
  createdAt: string;
}

export interface TeamAuthResponse {
  accessToken: string;
  refreshToken: string;
  team: Team;
}

export type PlayerPosition =
  | 'setter'          // Nahrávač 🎯
  | 'outside_hitter'  // Smečař 💥
  | 'middle_blocker'  // Blokař 🛡️
  | 'opposite'        // Univerzál ⚡
  | 'libero'          // Libero 🛡️
  | 'allrounder';     // Univerzální hráč 🌟

export const PLAYER_POSITIONS: { type: PlayerPosition; label: string; shortLabel: string; icon: string }[] = [
  { type: 'allrounder', label: 'Univerzál (Všestranný)', shortLabel: 'UNI', icon: '🌟' },
  { type: 'setter', label: 'Nahrávač', shortLabel: 'NAH', icon: '🎯' },
  { type: 'outside_hitter', label: 'Smečař', shortLabel: 'SME', icon: '💥' },
  { type: 'middle_blocker', label: 'Blokař', shortLabel: 'BLO', icon: '🛡️' },
  { type: 'opposite', label: 'Diagonální útočník', shortLabel: 'DIA', icon: '⚡' },
  { type: 'libero', label: 'Libero / Polař', shortLabel: 'LIB', icon: '🛡️' },
];

export interface User {
  id: string;
  name: string;
  teamId?: string;
  photoUrl?: string; // URL or base64 encoded image
  hasMultisportCard?: boolean; // Multisport discount card holder
  autoAttendSportTypes?: SportType[]; // sport types to auto-join on event creation
  preferredPosition?: PlayerPosition;
  playerMotto?: string;
  dominantHand?: 'right' | 'left' | 'ambidextrous';
  activeTitle?: string;
  pinnedBadgeIds?: string[];
  highestLevelAchieved?: number;
  lastAcknowledgedLevel?: number;
}

export interface BankAccount {
  id: string;
  ownerName: string;
  accountNumber: string; // e.g., 123456789/0100
  userId: string; // Personal account belonging to a user
}

export interface Participant {
  userId: string; // Foreign key to User
  name: string;   // Denormalized name for display
  photoUrl?: string; // Denormalized photo for display
  status: 'joined' | 'declined' | 'maybe' | 'waitlist';
  hasPaid: boolean;
  firstJoinedAt?: number; // Immutable timestamp of first joining (for Early Bird bonus)
  waitlistedAt?: number;  // Timestamp when user joined waitlist (for FIFO order)
  promotedAt?: number;    // Timestamp when user was auto-promoted from waitlist
  kudosReceived?: string[]; // E.g. ['setter', 'spikes']
}

export interface EventGuest {
  id: string;
  name: string;
  invitedByUserId: string;
  invitedByName: string;
  status: 'joined' | 'waitlist';
  hasPaid: boolean;
  createdAt: number;
}

export type EventCommentTag = 'message' | 'carpool' | 'equipment' | 'late';

export interface EventComment {
  id: string;
  userId: string;
  userName: string;
  text: string;
  tag?: EventCommentTag;
  createdAt: number;
}

export interface TeamMember {
  userId: string;
  name: string;
  photoUrl?: string;
}

/** Default team animal names — randomly assigned on shuffle */
export const TEAM_COLOR_NAMES = [
  'Vlci', 'Orli', 'Medvědi', 'Tygři', 'Lvi', 'Panteři', 'Jestřábi', 'Sokoli', 'Rysové', 'Žraloci',
] as const;

export interface GameRound {
  teams: [TeamMember[], TeamMember[]];
  teamNames?: [string, string];
  winningTeam?: 0 | 1;
  /** Set scores for the round, e.g. [[25,20],[25,18],[22,25]] */
  score?: [number, number][];
}

export interface EventAwards {
  mvpUserId?: string;      // Hvězda zápasu (+40 XP)
  fairPlayUserId?: string; // Srdcař večera / Fair-play (+30 XP)
  ironmanUserId?: string;  // Bojovník večera (+30 XP)
}

export interface SportEvent {
  id: string;
  title: string;
  date: string; // ISO string YYYY-MM-DD
  time: string;
  location: string;
  totalCost: number;
  accountNumber: string; // e.g., 123456789/0100
  selectedBankAccountId?: string; // ID of selected bank account from the bank accounts list
  description?: string;
  participants: Participant[]; // Constructed/Hydrated array, not necessarily stored directly
  teams?: [TeamMember[], TeamMember[]]; // current round team split
  teamNames?: [string, string]; // current round team names
  winningTeam?: 0 | 1; // current round winner
  /** Set scores for the current round */
  score?: [number, number][];
  gameHistory?: GameRound[]; // completed previous rounds
  sportType?: SportType; // optional for backward compat — defaults to 'volejbal'
  teamId?: string; // club/group tenant ID
  isCompacted?: boolean; // true if participants are embedded and separate attendance:* keys pruned
  compactedAt?: string;  // ISO timestamp of when compaction occurred
  eventAwards?: EventAwards; // Match awards (MVP, Fair-play, Ironman)
  guests?: EventGuest[]; // "+1" / Host players
  comments?: EventComment[]; // Event mini-chat / carpool notes
  kudosLog?: { fromUserId: string; toUserId: string; tag: string }[];
  multisportDiscount?: number;
  multisportMode?: 'pool' | 'holder';
}

// ── Compacted Statistics Types ──

export interface SportStatsBundle {
  leaderboard: LeaderboardEntry[];
  userStats: Record<string, UserStats>;        // keyed by userId
  formTrends: Record<string, PlayerFormTrend>; // keyed by userId
  dayHeatmaps: Record<string, number[]>;       // keyed by userId (7 numbers Mon-Sun)
  nemesisData: Record<string, NemesisData>;    // keyed by userId
  clutchData: Record<string, ClutchData>;      // keyed by userId
  badges: Badge[];
  duoStats: DuoStats[];
  eventHealth: EventHealthMetrics;
  monthlyTrends: MonthlyTrend[];
  totalEventsCount: number;
}

export interface CompactedStats {
  version: 1;
  updatedAt: string;          // ISO timestamp of compaction (e.g. "2026-10-14T03:00:00.000Z")
  pastEventsCount: number;    // Number of past events included
  lastEventDate: string;      // Date of latest event in snapshot
  activeSports: SportType[];  // List of sports with events in this team
  primarySport?: SportType;   // Set if team only plays one sport
  bySport: {
    all: SportStatsBundle;
    volejbal?: SportStatsBundle;
    tenis?: SportStatsBundle;
    badminton?: SportStatsBundle;
  };
}

/** @deprecated Use SportEvent instead */
export type VolleyballEvent = SportEvent;

export interface AttendanceRecord {
  eventId: string;
  userId: string;
  status: 'joined' | 'declined' | 'maybe' | 'waitlist';
  hasPaid: boolean;
  timestamp: number;
  firstJoinedAt?: number;
  waitlistedAt?: number;
  promotedAt?: number;
  kudosReceived?: string[];
}

export interface DebtItem {
  event: SportEvent;
  amount: number;
  daysOverdue: number;
}

export type ViewMode = 'calendar' | 'list';

export interface UserStats {
  userId: string;
  name: string;
  photoUrl?: string;
  totalEvents: number;        // events where user has any participation record
  eventsJoined: number;
  eventsDeclined: number;
  eventsMaybe: number;
  attendanceRate: number;     // eventsJoined / totalEvents (0-1)
  paymentRate: number;        // timesPaid / eventsJoined (0-1)
  totalPaid: number;          // sum of cost-per-person for paid events (CZK)
  totalOwed: number;          // sum of cost-per-person for unpaid joined events (CZK)
  longestStreak: number;      // consecutive joined events by date
  currentStreak: number;
  favoriteLocation: string;
  gamesPlayed: number;        // events with teams + winner recorded
  gamesWon: number;
  winRate: number;             // gamesWon / gamesPlayed (0-1)
  winStreak: number;           // current consecutive wins
  longestWinStreak: number;
  setsWon: number;
  setsLost: number;
  setWinRate: number;          // setsWon / (setsWon + setsLost) (0-1)
  // v1.6 additions
  eloRating?: number;
  reliabilityScore?: number;
  dayOfWeekDistribution?: number[];  // [Mon,Tue,Wed,Thu,Fri,Sat,Sun]
  recentFormRate?: number;
  averageSetMargin?: number;
}

export interface MonthlyTrend {
  month: string;              // 'YYYY-MM'
  label: string;              // e.g. 'Led 2026'
  eventCount: number;
  averageAttendance: number;
  totalParticipants: number;
}

export interface DuoStats {
  players: [{ userId: string; name: string; photoUrl?: string }, { userId: string; name: string; photoUrl?: string }];
  gamesPlayed: number;
  gamesWon: number;
  winRate: number;
  setsWon: number;
  setsLost: number;
  setWinRate: number;
}

export type TimeFilter = 'last3months' | 'year' | 'all';

export type PlayerActivityStatus = 'active' | 'lapsing' | 'inactive';

export interface LeaderboardEntry {
  userId: string;
  name: string;
  photoUrl?: string;
  rank: number;
  eloRating: number;
  compositeScore: number;
  winRate: number;
  gamesPlayed: number;
  attendanceRate: number;
  reliabilityScore: number;
  activityStatus?: PlayerActivityStatus;
  currentStreak?: number;
  recentResults?: boolean[];
}

export interface PlayerFormTrend {
  last5WinRate: number | null;
  last10WinRate: number | null;
  allTimeWinRate: number;
  trend: 'up' | 'down' | 'stable';
  recentResults: boolean[];      // last N results (true=win), most recent first
}

export interface NemesisData {
  nemesis: { userId: string; name: string; photoUrl?: string; winRate: number; gamesAgainst: number } | null;
  favorite: { userId: string; name: string; photoUrl?: string; winRate: number; gamesAgainst: number } | null;
}

export interface EventHealthMetrics {
  avgFillRate: number;
  mostCompetitiveGames: { eventId: string; eventTitle: string; date: string; avgMargin: number }[];
  avgSetMargin: number;
}

export interface ClutchData {
  clutchWinRate: number | null;
  blowoutWinRate: number | null;
  clutchSetsPlayed: number;
}

export type BadgeType = 'ironman' | 'ghost' | 'maybeMaster' | 'quickPayer' | 'socialButterfly' | 'luckyPlayer' | 'comebackKing' | 'clutchPlayer' | 'consistent' | 'weekdayWarrior' | 'teamPillar' | 'mvpMonth';

export interface Badge {
  type: BadgeType;
  label: string;
  description: string;
  iconName: string;
  userId: string;
  userName: string;
  photoUrl?: string;
  value: string;
}

// ── Issue Tracker Types ──

export type IssueTag = 'bug' | 'feature';
export type IssueStatus = 'todo' | 'in_progress' | 'done';

export interface Issue {
  id: string;
  title: string;
  description: string;
  tag: IssueTag;
  status: IssueStatus;
  authorId: string;
  authorName: string;
  createdAt: string;
  updatedAt: string;
}

// ── Gamification & Player Dashboard Types ──

export type RankTier = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'hall_of_fame';

export interface PlayerAttributes {
  reliability: number; // SPO (Spolehlivost: attendance + on-time payments) 50-99
  form: number;        // FOR (Forma: recent win rate + normalized ELO) 50-99
  clutch: number;      // CLU (Clutch: performance in close sets <=2pts) 50-99
  teamplay: number;    // TÝM (Týmovost: partner diversity & attendance) 50-99
  endurance: number;   // VÝD (Výdrž: total events played) 50-99
}

export interface ActiveQuest {
  id: string;
  title: string;
  description: string;
  type: 'weekly' | 'monthly' | 'lifetime';
  progress: number;
  goal: number;
  xpReward: number;
  isCompleted: boolean;
  expiresAt?: string;
}

export interface PlayerGamificationState {
  userId: string;
  totalXp: number;
  currentLevel: number;
  highestLevelAchieved: number;
  rankTitle: string;
  rankTier: RankTier;
  xpInCurrentLevel: number;
  xpForNextLevel: number;
  levelProgressPercent: number; // 0 - 100
  currentAttendanceStreak: number;
  longestAttendanceStreak: number;
  streakShieldsAvailable: number; // 0 - 2
  isOnFire: boolean; // streak >= 3 -> +10% XP bonus
  isStreakFrozen: boolean;
  attributes: PlayerAttributes;
  activeQuests: ActiveQuest[];
  nextLevelDeficit: number;
  nextLevelHintText: string;
  mvpAwardsCount: number;
  kudosCount: number;
}