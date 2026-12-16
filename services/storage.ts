import { SportEvent, User, AttendanceRecord, Participant, BankAccount, SportConfig, SportType, VALID_SPORT_TYPES, DEFAULT_SPORT_CONFIGS, normalizeSportConfig, Issue, Team, TeamAuthResponse, CompactedStats, SportStatsBundle, UserStats, PlayerFormTrend, NemesisData, ClutchData, EventComment } from '../types';
import {
  computeUserStats, computeEloRatings, computeFormTrend, computeDayHeatmap,
  computeNemesis, computeClutchFactor, computeReliabilityScore, computeLeaderboard,
  computeEventHealth, computeMonthlyTrends, computeDuoStats, computeExtendedBadges,
} from './statsEngine';

// Local Storage Keys (fallback for offline / test / dev:vite mode)
const LS_TEAMS = 'volleyball_teams_db_v1';
const LS_USERS = 'volleyball_users_db_v1';
const LS_EVENTS = 'volleyball_events_db_v1';
const LS_ATTENDANCE = 'volleyball_attendance_db_v1';
const LS_BANK_ACCOUNTS = 'volleyball_bank_accounts_db_v1';
const LS_SPORT_CONFIGS = 'sport_configs_db_v1';
const LS_ISSUES = 'volleyball_issues_db_v1';

// Auth session keys
const STORAGE_ACCESS_TOKEN = 'team_access_token';
const STORAGE_REFRESH_TOKEN = 'team_refresh_token';
const STORAGE_CURRENT_TEAM = 'current_team';

// In-memory token cache for fast access
let inMemoryAccessToken: string | null = null;
let inMemoryRefreshToken: string | null = null;

export const getAccessToken = (): string | null => {
  if (inMemoryAccessToken) return inMemoryAccessToken;
  try {
    return localStorage.getItem(STORAGE_ACCESS_TOKEN);
  } catch {
    return null;
  }
};

export const getRefreshToken = (): string | null => {
  if (inMemoryRefreshToken) return inMemoryRefreshToken;
  try {
    return localStorage.getItem(STORAGE_REFRESH_TOKEN);
  } catch {
    return null;
  }
};

export const getCurrentTeam = (): Team | null => {
  try {
    const raw = localStorage.getItem(STORAGE_CURRENT_TEAM);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const setSession = (accessToken: string | null, refreshToken: string | null, team?: Team | null) => {
  inMemoryAccessToken = accessToken;
  inMemoryRefreshToken = refreshToken;
  try {
    if (accessToken) {
      localStorage.setItem(STORAGE_ACCESS_TOKEN, accessToken);
    } else {
      localStorage.removeItem(STORAGE_ACCESS_TOKEN);
    }

    if (refreshToken) {
      localStorage.setItem(STORAGE_REFRESH_TOKEN, refreshToken);
    } else {
      localStorage.removeItem(STORAGE_REFRESH_TOKEN);
    }

    if (team !== undefined) {
      if (team) {
        localStorage.setItem(STORAGE_CURRENT_TEAM, JSON.stringify(team));
      } else {
        localStorage.removeItem(STORAGE_CURRENT_TEAM);
      }
    }
  } catch {
    // Ignore localStorage availability / quota errors
  }
};

// --- In-memory cache with TTL ---
interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

const USERS_CACHE_TTL = 60_000;  // 60 seconds
const EVENTS_CACHE_TTL = 30_000; // 30 seconds
const BANK_ACCOUNTS_CACHE_TTL = 30_000; // 30 seconds

let usersCache: CacheEntry<User[]> | null = null;
let eventsCache: CacheEntry<SportEvent[]> | null = null;
let bankAccountsCache: CacheEntry<BankAccount[]> | null = null;

function getCached<T>(entry: CacheEntry<T> | null, ttl: number): T | null {
  if (entry && Date.now() - entry.timestamp < ttl) {
    return entry.data;
  }
  return null;
}

export const invalidateUsersCache = () => { usersCache = null; };
export const invalidateEventsCache = () => { eventsCache = null; };
export const invalidateBankAccountsCache = () => { bankAccountsCache = null; };
export const invalidateAllCaches = () => {
  usersCache = null;
  eventsCache = null;
  bankAccountsCache = null;
};

export const clearTeamSession = () => {
  setSession(null, null, null);
  invalidateAllCaches();
};

// Detect if API is available (running via `vercel dev` or deployed on Vercel)
const API_BASE = '/api';

const useApi = (): boolean => {
  // In test environment (vitest / jsdom), always use localStorage
  if (typeof process !== 'undefined' && (process as any).env?.VITEST) return false;
  if (typeof window !== 'undefined' && (window as any).__VITEST__) return false;
  // If running in browser, try API
  return typeof window !== 'undefined';
};

// Helper for ID generation
const generateId = (): string => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return Date.now().toString(36) + Math.random().toString(36).substring(2);
};

// Local Storage Helpers
const getLS = <T>(key: string): T[] => {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : [];
  } catch { return []; }
};

const setLS = (key: string, data: any[]) => {
  localStorage.setItem(key, JSON.stringify(data));
};

// --- Refresh Token Promise Mutex ---
let refreshPromise: Promise<string | null> | null = null;

async function doRefreshAccessToken(): Promise<string | null> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;

  try {
    const res = await fetch(`${API_BASE}/auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'refresh', refreshToken }),
    });

    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        // Refresh token revoked or expired
        clearTeamSession();
      }
      return null;
    }

    const data: { accessToken: string; refreshToken?: string } = await res.json();
    setSession(data.accessToken, data.refreshToken || refreshToken);
    return data.accessToken;
  } catch (error) {
    // Network glitch: don't clear session, allow retry when back online
    console.warn('Network issue during token refresh:', error);
    return null;
  }
}

async function refreshAccessToken(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = doRefreshAccessToken().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

// --- Fetch helper with bearer auth & transparent 401 silent retry ---
async function apiFetch<T>(path: string, options?: RequestInit, isRetry = false): Promise<T> {
  const token = getAccessToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...((options?.headers as Record<string, string>) || {}),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401 && !isRetry && !path.startsWith('/auth')) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      return apiFetch<T>(path, options, true);
    }
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `API error ${res.status}`);
  }
  return res.json();
}

// --- Users ---

export const getUsers = async (): Promise<User[]> => {
  if (!useApi()) {
    return getLS<User>(LS_USERS);
  }

  const cached = getCached(usersCache, USERS_CACHE_TTL);
  if (cached) return cached;

  try {
    const data = await apiFetch<User[]>('/users');
    usersCache = { data, timestamp: Date.now() };
    return data;
  } catch (e) {
    console.error("Failed to load users from API, falling back to localStorage", e);
    return getLS<User>(LS_USERS);
  }
};

export const getUser = async (id: string): Promise<User | undefined> => {
  const users = await getUsers();
  return users.find(u => u.id === id);
};

export const createUser = async (name: string, photoUrl?: string): Promise<User> => {
  if (!useApi()) {
    const users = getLS<User>(LS_USERS);
    if (users.some(u => u.name.toLowerCase() === name.trim().toLowerCase())) {
      throw new Error('Uživatel s tímto jménem již existuje.');
    }
    const newUser: User = {
      id: generateId(),
      name: name.trim(),
      ...(photoUrl && { photoUrl })
    };
    users.push(newUser);
    setLS(LS_USERS, users);
    return newUser;
  }

  const newUser = await apiFetch<User>('/users', {
    method: 'POST',
    body: JSON.stringify({ name, photoUrl }),
  });
  invalidateUsersCache();
  return newUser;
};

export const updateUser = async (userId: string, updates: Partial<User>): Promise<User> => {
  if (!useApi()) {
    const users = getLS<User>(LS_USERS);
    const idx = users.findIndex(u => u.id === userId);
    if (idx === -1) throw new Error('Uživatel nenalezen.');
    users[idx] = { ...users[idx], ...updates };
    setLS(LS_USERS, users);
    return users[idx];
  }

  const updatedUser = await apiFetch<User>('/users', {
    method: 'PUT',
    body: JSON.stringify({ id: userId, ...updates }),
  });
  invalidateUsersCache();
  return updatedUser;
};

export const deleteUser = async (userId: string): Promise<void> => {
  if (!useApi()) {
    const users = getLS<User>(LS_USERS).filter(u => u.id !== userId);
    setLS(LS_USERS, users);
    const attendance = getLS<AttendanceRecord>(LS_ATTENDANCE).filter(a => a.userId !== userId);
    setLS(LS_ATTENDANCE, attendance);
    return;
  }

  await apiFetch<void>(`/users?id=${encodeURIComponent(userId)}`, {
    method: 'DELETE',
  });
  invalidateUsersCache();
};

// --- User Photos ---

export const uploadUserPhoto = async (userId: string, photoBase64: string): Promise<string> => {
  if (!useApi()) {
    const users = getLS<User>(LS_USERS);
    const idx = users.findIndex(u => u.id === userId);
    if (idx !== -1) {
      users[idx].photoUrl = photoBase64;
      setLS(LS_USERS, users);
    }
    return photoBase64;
  }

  const result = await apiFetch<{ photoUrl: string }>('/photos', {
    method: 'POST',
    body: JSON.stringify({ userId, photoBase64 }),
  });
  invalidateUsersCache();
  return result.photoUrl;
};

export const deleteUserPhoto = async (userId: string): Promise<void> => {
  if (!useApi()) {
    const users = getLS<User>(LS_USERS);
    const idx = users.findIndex(u => u.id === userId);
    if (idx !== -1) {
      delete users[idx].photoUrl;
      setLS(LS_USERS, users);
    }
    return;
  }

  await apiFetch<void>(`/photos?id=${encodeURIComponent(userId)}`, {
    method: 'DELETE',
  });
  invalidateUsersCache();
};

// --- Attendance ---

export const updateAttendance = async (
  eventId: string,
  userId: string,
  status: Participant['status'],
  hasPaid?: boolean,
  extra?: { waitlistedAt?: number; promotedAt?: number | null },
): Promise<void> => {
  if (!useApi()) {
    const now = Date.now();
    const all = getLS<AttendanceRecord>(LS_ATTENDANCE);
    const existingIndex = all.findIndex(a => a.eventId === eventId && a.userId === userId);
    const existing = existingIndex >= 0 ? all[existingIndex] : undefined;
    const firstJoinedAt = status === 'joined'
      ? (existing?.firstJoinedAt ?? now)
      : existing?.firstJoinedAt;
    const waitlistedAt = status === 'waitlist'
      ? (extra?.waitlistedAt ?? existing?.waitlistedAt ?? now)
      : undefined;
    const promotedAt = extra?.promotedAt !== undefined
      ? (extra.promotedAt === null ? undefined : extra.promotedAt)
      : (status === 'declined' || status === 'maybe' ? undefined : existing?.promotedAt);

    const record: AttendanceRecord = {
      eventId,
      userId,
      status,
      hasPaid: hasPaid ?? existing?.hasPaid ?? false,
      timestamp: now,
      ...(firstJoinedAt !== undefined ? { firstJoinedAt } : {}),
      ...(waitlistedAt !== undefined ? { waitlistedAt } : {}),
      ...(promotedAt !== undefined ? { promotedAt } : {}),
      ...(existing?.kudosReceived ? { kudosReceived: existing.kudosReceived } : {}),
    };
    if (existingIndex >= 0) {
      all[existingIndex] = record;
    } else {
      all.push(record);
    }
    setLS(LS_ATTENDANCE, all);
    return;
  }

  await apiFetch<void>('/attendance', {
    method: 'PUT',
    body: JSON.stringify({ eventId, userId, status, hasPaid, ...extra }),
  });
  invalidateEventsCache();
};

export const markUserEventsPaid = async (
  userId: string,
  eventIds: string[],
  hasPaid = true,
): Promise<void> => {
  if (!userId || eventIds.length === 0) return;

  if (!useApi()) {
    const targetEvents = new Set(eventIds);
    const now = Date.now();

    // Update compacted events' embedded participants if present
    const rawEvents = getLS<SportEvent>(LS_EVENTS);
    let eventsChanged = false;
    const updatedEvents = rawEvents.map(ev => {
      if (targetEvents.has(ev.id) && ev.isCompacted && Array.isArray(ev.participants)) {
        eventsChanged = true;
        return {
          ...ev,
          participants: ev.participants.map(p =>
            p.userId === userId ? { ...p, hasPaid } : p
          ),
        };
      }
      return ev;
    });
    if (eventsChanged) {
      setLS(LS_EVENTS, updatedEvents);
    }

    const all = getLS<AttendanceRecord>(LS_ATTENDANCE);
    const updatedEventIds = new Set<string>();
    const next = all.map(a => {
      if (a.userId === userId && targetEvents.has(a.eventId)) {
        updatedEventIds.add(a.eventId);
        return { ...a, hasPaid, timestamp: now };
      }
      return a;
    });

    for (const eid of targetEvents) {
      const ev = rawEvents.find(e => e.id === eid);
      if (!updatedEventIds.has(eid) && !ev?.isCompacted) {
        next.push({
          eventId: eid,
          userId,
          status: 'joined',
          hasPaid,
          timestamp: now,
        });
      }
    }

    setLS(LS_ATTENDANCE, next);
    return;
  }

  await apiFetch<void>('/attendance', {
    method: 'PUT',
    body: JSON.stringify({ userId, eventIds, hasPaid }),
  });
  invalidateEventsCache();
};

export const markAllParticipantsPaid = async (eventId: string, userIds: string[]): Promise<void> => {
  if (userIds.length === 0) return;

  if (!useApi()) {
    const targetIds = new Set(userIds);
    const all = getLS<AttendanceRecord>(LS_ATTENDANCE);
    const now = Date.now();
    const updatedIds = new Set<string>();

    const next = all.map(a => {
      if (a.eventId === eventId && targetIds.has(a.userId)) {
        updatedIds.add(a.userId);
        return { ...a, hasPaid: true, timestamp: now };
      }
      return a;
    });

    for (const uid of targetIds) {
      if (!updatedIds.has(uid)) {
        next.push({
          eventId,
          userId: uid,
          status: 'joined',
          hasPaid: true,
          timestamp: now,
        });
      }
    }

    setLS(LS_ATTENDANCE, next);
    return;
  }

  await apiFetch<void>('/attendance', {
    method: 'PUT',
    body: JSON.stringify({ eventId, userIds, hasPaid: true }),
  });
  invalidateEventsCache();
};

// --- Events ---

export const getEvents = async (): Promise<SportEvent[]> => {
  if (!useApi()) {
    // Local join logic (same as before)
    const rawEvents = getLS<Omit<SportEvent, 'participants'>>(LS_EVENTS);
    const attendances = getLS<AttendanceRecord>(LS_ATTENDANCE);
    const users = getLS<User>(LS_USERS);

    return rawEvents.map(event => {
      const eventAttendance = attendances.filter(a => a.eventId === event.id);
      const participants: Participant[] = eventAttendance.map(record => {
        const user = users.find(u => u.id === record.userId);
        return {
          userId: record.userId,
          name: user ? user.name : 'Neznámý',
          photoUrl: user?.photoUrl,
          status: record.status,
          hasPaid: record.hasPaid,
          ...(record.firstJoinedAt !== undefined ? { firstJoinedAt: record.firstJoinedAt } : {}),
          ...(record.waitlistedAt !== undefined ? { waitlistedAt: record.waitlistedAt } : {}),
          ...(record.promotedAt !== undefined ? { promotedAt: record.promotedAt } : {}),
          ...(record.kudosReceived !== undefined ? { kudosReceived: record.kudosReceived } : {}),
        };
      });
      const rawType = (event as any).sportType ?? 'volejbal';
      const sportType = (VALID_SPORT_TYPES as readonly string[]).includes(rawType) ? rawType : 'volejbal';
      return { ...event, participants, sportType: sportType as SportType };
    });
  }

  const cached = getCached(eventsCache, EVENTS_CACHE_TTL);
  if (cached) return cached;

  try {
    const data = await apiFetch<SportEvent[]>('/events');
    eventsCache = { data, timestamp: Date.now() };
    return data;
  } catch (e) {
    console.error("Failed to load events from API", e);
    return [];
  }
};

export const createEvent = async (event: SportEvent): Promise<SportEvent[]> => {
  if (!event.id) {
    event.id = generateId();
  }
  const { participants: _participants, ...eventData } = event;

  if (!useApi()) {
    const events = getLS<Omit<SportEvent, 'participants'>>(LS_EVENTS);
    events.push(eventData);
    setLS(LS_EVENTS, events);
    return getEvents();
  }

  await apiFetch('/events', {
    method: 'POST',
    body: JSON.stringify(eventData),
  });
  invalidateEventsCache();
  return getEvents();
};

export const createEventsBatch = async (events: SportEvent[]): Promise<SportEvent[]> => {
  const preparedEvents = events.map(event => {
    if (!event.id) {
      event.id = generateId();
    }
    const { participants: _participants, ...eventData } = event;
    return eventData;
  });

  if (!useApi()) {
    const existing = getLS<Omit<SportEvent, 'participants'>>(LS_EVENTS);
    existing.push(...preparedEvents);
    setLS(LS_EVENTS, existing);
    return getEvents();
  }

  await apiFetch('/events-batch', {
    method: 'POST',
    body: JSON.stringify({ events: preparedEvents }),
  });
  invalidateEventsCache();
  return getEvents();
};

export const updateEvent = async (updatedEvent: SportEvent): Promise<SportEvent[]> => {
  const { participants: _participants, ...eventData } = updatedEvent;

  if (!useApi()) {
    const events = getLS<Omit<SportEvent, 'participants'>>(LS_EVENTS);
    const idx = events.findIndex(e => e.id === updatedEvent.id);
    if (idx !== -1) {
      events[idx] = { ...events[idx], ...eventData };
      setLS(LS_EVENTS, events);
    }
    return getEvents();
  }

  // Use custom replacer so that undefined → null survives JSON serialization.
  // Without this, JSON.stringify strips undefined keys and the API merge
  // would keep stale values (e.g. winningTeam from the previous round).
  await apiFetch('/events', {
    method: 'PUT',
    body: JSON.stringify(eventData, (_key, value) => (value === undefined ? null : value)),
  });
  invalidateEventsCache();
  return getEvents();
};

export const deleteEvent = async (id: string): Promise<SportEvent[]> => {
  if (!useApi()) {
    const events = getLS<Omit<SportEvent, 'participants'>>(LS_EVENTS).filter(e => e.id !== id);
    setLS(LS_EVENTS, events);
    const attendance = getLS<AttendanceRecord>(LS_ATTENDANCE).filter(a => a.eventId !== id);
    setLS(LS_ATTENDANCE, attendance);
    return getEvents();
  }

  await apiFetch(`/events?id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  invalidateEventsCache();
  return getEvents();
};

export const addEventComment = async (
  eventId: string,
  comment: Omit<EventComment, 'id' | 'createdAt'> & { id?: string; createdAt?: number },
): Promise<EventComment[]> => {
  const newComment: EventComment = {
    id: comment.id || generateId(),
    userId: comment.userId,
    userName: comment.userName,
    text: comment.text.trim().slice(0, 280),
    tag: comment.tag ?? 'message',
    createdAt: comment.createdAt ?? Date.now(),
  };

  if (!useApi()) {
    const events = getLS<Omit<SportEvent, 'participants'>>(LS_EVENTS);
    const idx = events.findIndex(e => e.id === eventId);
    if (idx === -1) return [newComment];
    const prev = Array.isArray(events[idx].comments) ? events[idx].comments! : [];
    const nextComments = [...prev, newComment].slice(-50);
    events[idx] = { ...events[idx], comments: nextComments };
    setLS(LS_EVENTS, events);
    return nextComments;
  }

  const res = await apiFetch<{ success: boolean; comments: EventComment[] }>('/events', {
    method: 'PUT',
    body: JSON.stringify({ id: eventId, action: 'add-comment', comment: newComment }),
  });
  invalidateEventsCache();
  return res.comments;
};

export const deleteEventComment = async (eventId: string, commentId: string): Promise<EventComment[]> => {
  if (!useApi()) {
    const events = getLS<Omit<SportEvent, 'participants'>>(LS_EVENTS);
    const idx = events.findIndex(e => e.id === eventId);
    if (idx === -1) return [];
    const prev = Array.isArray(events[idx].comments) ? events[idx].comments! : [];
    const nextComments = prev.filter(c => c.id !== commentId);
    events[idx] = { ...events[idx], comments: nextComments };
    setLS(LS_EVENTS, events);
    return nextComments;
  }

  const res = await apiFetch<{ success: boolean; comments: EventComment[] }>('/events', {
    method: 'PUT',
    body: JSON.stringify({ id: eventId, action: 'delete-comment', commentId }),
  });
  invalidateEventsCache();
  return res.comments;
};

export const addEventKudos = async (
  eventId: string,
  toUserId: string,
  fromUserId: string,
  tag: string,
): Promise<void> => {
  if (fromUserId === toUserId) {
    throw new Error('Nemůžete udělit pochvalu sami sobě.');
  }

  if (!useApi()) {
    const events = getLS<SportEvent>(LS_EVENTS);
    const idx = events.findIndex(e => e.id === eventId);
    if (idx !== -1) {
      const prevLog = Array.isArray(events[idx].kudosLog) ? events[idx].kudosLog! : [];
      if (prevLog.some(k => k.fromUserId === fromUserId && k.toUserId === toUserId)) {
        throw new Error('Tomuto hráči jste již na této události pochvalu udělil(a).');
      }
      events[idx] = {
        ...events[idx],
        kudosLog: [...prevLog, { fromUserId, toUserId, tag }],
      };
      setLS(LS_EVENTS, events);
    }

    const attendance = getLS<AttendanceRecord>(LS_ATTENDANCE);
    const attIdx = attendance.findIndex(a => a.eventId === eventId && a.userId === toUserId);
    if (attIdx !== -1) {
      const prevKudos = attendance[attIdx].kudosReceived || [];
      attendance[attIdx] = { ...attendance[attIdx], kudosReceived: [...prevKudos, tag] };
      setLS(LS_ATTENDANCE, attendance);
    }
    return;
  }

  await apiFetch('/events', {
    method: 'PUT',
    body: JSON.stringify({ id: eventId, action: 'add-kudos', toUserId, fromUserId, tag }),
  });
  invalidateEventsCache();
};

// --- Bank Accounts ---

export const getBankAccounts = async (): Promise<BankAccount[]> => {
  if (!useApi()) {
    return getLS<BankAccount>(LS_BANK_ACCOUNTS);
  }

  const cached = getCached(bankAccountsCache, BANK_ACCOUNTS_CACHE_TTL);
  if (cached) return cached;

  try {
    const data = await apiFetch<BankAccount[]>('/bank-accounts');
    bankAccountsCache = { data, timestamp: Date.now() };
    return data;
  } catch (e) {
    console.error("Failed to load bank accounts from API", e);
    return [];
  }
};

export const createBankAccount = async (
  ownerName: string,
  accountNumber: string,
  userId: string,
): Promise<BankAccount> => {
  if (!useApi()) {
    const accounts = getLS<BankAccount>(LS_BANK_ACCOUNTS);

    if (accounts.some(a => a.userId === userId)) {
      throw new Error('Již máte nastavený bankovní účet.');
    }

    const newAccount: BankAccount = {
      id: generateId(),
      ownerName: ownerName.trim(),
      accountNumber: accountNumber.trim(),
      userId,
    };
    accounts.push(newAccount);
    setLS(LS_BANK_ACCOUNTS, accounts);
    return newAccount;
  }

  const newAccount = await apiFetch<BankAccount>('/bank-accounts', {
    method: 'POST',
    body: JSON.stringify({ ownerName, accountNumber, userId }),
  });
  invalidateBankAccountsCache();
  return newAccount;
};

// --- Sport Configs ---

/** Only keep configs whose type is in the valid allow-list and normalize min/max players */
const filterValidConfigs = (configs: SportConfig[]): SportConfig[] =>
  configs
    .filter(c => (VALID_SPORT_TYPES as readonly string[]).includes(c.type))
    .map(normalizeSportConfig);

export const getSportConfigs = async (): Promise<SportConfig[]> => {
  if (!useApi()) {
    const stored = getLS<SportConfig>(LS_SPORT_CONFIGS);
    return filterValidConfigs(stored.length > 0 ? stored : DEFAULT_SPORT_CONFIGS);
  }

  try {
    const data = await apiFetch<SportConfig[]>('/sport-configs');
    return filterValidConfigs(data);
  } catch (e) {
    console.error("Failed to load sport configs from API", e);
    return DEFAULT_SPORT_CONFIGS;
  }
};

export const updateSportConfigs = async (configs: SportConfig[]): Promise<SportConfig[]> => {
  // Strip out any invalid sport types before persisting
  const valid = filterValidConfigs(configs);

  if (!useApi()) {
    setLS(LS_SPORT_CONFIGS, valid);
    return valid;
  }

  const updated = await apiFetch<SportConfig[]>('/sport-configs', {
    method: 'PUT',
    body: JSON.stringify(valid),
  });
  return filterValidConfigs(updated);
};

// --- Issues ---

export const getIssues = async (): Promise<Issue[]> => {
  if (!useApi()) {
    return getLS<Issue>(LS_ISSUES);
  }

  try {
    return await apiFetch<Issue[]>('/issues');
  } catch (e) {
    console.error("Failed to load issues from API, falling back to localStorage", e);
    return getLS<Issue>(LS_ISSUES);
  }
};

export const createIssue = async (issue: Omit<Issue, 'status' | 'createdAt' | 'updatedAt'>): Promise<Issue> => {
  const now = new Date().toISOString();
  const fullIssue: Issue = {
    ...issue,
    status: 'todo',
    createdAt: now,
    updatedAt: now,
  };

  if (!useApi()) {
    const issues = getLS<Issue>(LS_ISSUES);
    issues.push(fullIssue);
    setLS(LS_ISSUES, issues);
    return fullIssue;
  }

  return await apiFetch<Issue>('/issues', {
    method: 'POST',
    body: JSON.stringify(fullIssue),
  });
};

export const updateIssue = async (id: string, updates: Partial<Pick<Issue, 'status' | 'title' | 'description'>>): Promise<Issue> => {
  if (!useApi()) {
    const issues = getLS<Issue>(LS_ISSUES);
    const idx = issues.findIndex(i => i.id === id);
    if (idx === -1) throw new Error('Issue not found');
    issues[idx] = { ...issues[idx], ...updates, updatedAt: new Date().toISOString() };
    setLS(LS_ISSUES, issues);
    return issues[idx];
  }

  return await apiFetch<Issue>('/issues', {
    method: 'PUT',
    body: JSON.stringify({ id, ...updates }),
  });
};

export const deleteIssue = async (id: string): Promise<void> => {
  if (!useApi()) {
    const issues = getLS<Issue>(LS_ISSUES);
    setLS(LS_ISSUES, issues.filter(i => i.id !== id));
    return;
  }

  await apiFetch<{ success: boolean }>(`/issues?id=${id}`, {
    method: 'DELETE',
  });
};

// --- Teams ---

export const getTeams = async (): Promise<Team[]> => {
  if (!useApi()) {
    const stored = getLS<Team>(LS_TEAMS);
    if (stored.length > 0) return stored;
    return [{ id: 'team-nahravame-si', name: 'nahravame-si', createdAt: new Date().toISOString() }];
  }

  try {
    return await apiFetch<Team[]>('/teams');
  } catch (e) {
    console.error('Failed to load teams from API', e);
    return [{ id: 'team-nahravame-si', name: 'nahravame-si', createdAt: new Date().toISOString() }];
  }
};

export const loginTeam = async (teamId: string, password: string): Promise<TeamAuthResponse> => {
  if (!useApi()) {
    const response: TeamAuthResponse = {
      accessToken: 'test-access-token',
      refreshToken: 'test-refresh-token',
      team: { id: teamId, name: 'nahravame-si', createdAt: new Date().toISOString() },
    };
    setSession(response.accessToken, response.refreshToken, response.team);
    invalidateAllCaches();
    return response;
  }

  const response = await apiFetch<TeamAuthResponse>('/auth', {
    method: 'POST',
    body: JSON.stringify({ action: 'login', teamId, password }),
  });
  setSession(response.accessToken, response.refreshToken, response.team);
  invalidateAllCaches();
  return response;
};

export const createTeam = async (name: string, password: string): Promise<TeamAuthResponse> => {
  if (!useApi()) {
    const newTeam: Team = {
      id: `team_${Date.now()}`,
      name: name.trim(),
      createdAt: new Date().toISOString(),
    };
    const teams = getLS<Team>(LS_TEAMS);
    teams.push(newTeam);
    setLS(LS_TEAMS, teams);
    const response: TeamAuthResponse = {
      accessToken: 'test-access-token',
      refreshToken: 'test-refresh-token',
      team: newTeam,
    };
    setSession(response.accessToken, response.refreshToken, newTeam);
    invalidateAllCaches();
    return response;
  }

  const response = await apiFetch<TeamAuthResponse>('/teams', {
    method: 'POST',
    body: JSON.stringify({ name, password }),
  });
  setSession(response.accessToken, response.refreshToken, response.team);
  invalidateAllCaches();
  return response;
};

export const logoutTeamSession = async (): Promise<void> => {
  const refreshToken = getRefreshToken();
  if (useApi() && refreshToken) {
    try {
      await apiFetch<void>('/auth', {
        method: 'POST',
        body: JSON.stringify({ action: 'logout', refreshToken }),
      });
    } catch (e) {
      console.warn('Logout notification error:', e);
    }
  }
  clearTeamSession();
};

export const changeTeamPassword = async (oldPassword: string, newPassword: string): Promise<void> => {
  if (!useApi()) {
    return;
  }

  const res = await apiFetch<{ success: boolean; accessToken: string; refreshToken: string }>('/auth', {
    method: 'POST',
    body: JSON.stringify({ action: 'change-password', oldPassword, newPassword }),
  });
  if (res.accessToken && res.refreshToken) {
    setSession(res.accessToken, res.refreshToken);
  }
};

// --- Compacted Statistics ---

function computeLocalStatsBundle(events: SportEvent[], users: User[]): SportStatsBundle {
  const statsMap = computeUserStats(events);
  const eloMap = computeEloRatings(events);

  for (const [userId, stats] of statsMap) {
    stats.eloRating = Math.round(eloMap.get(userId) ?? 1000);
    stats.reliabilityScore = computeReliabilityScore(stats);
    stats.dayOfWeekDistribution = computeDayHeatmap(events, userId);
  }

  const leaderboard = computeLeaderboard(statsMap, eloMap, events);
  const monthlyTrends = computeMonthlyTrends(events);
  const badges = computeExtendedBadges(statsMap, events);
  const duoStats = computeDuoStats(events);
  const eventHealth = computeEventHealth(events, []);

  const userStatsObj: Record<string, UserStats> = {};
  const formTrendsObj: Record<string, PlayerFormTrend> = {};
  const dayHeatmapsObj: Record<string, number[]> = {};
  const nemesisDataObj: Record<string, NemesisData> = {};
  const clutchDataObj: Record<string, ClutchData> = {};

  for (const user of users) {
    const s = statsMap.get(user.id);
    if (s) userStatsObj[user.id] = s;
    formTrendsObj[user.id] = computeFormTrend(events, user.id);
    nemesisDataObj[user.id] = computeNemesis(events, user.id);
    clutchDataObj[user.id] = computeClutchFactor(events, user.id);
    const hm = computeDayHeatmap(events, user.id);
    dayHeatmapsObj[user.id] = hm;
  }

  return {
    leaderboard,
    userStats: userStatsObj,
    formTrends: formTrendsObj,
    dayHeatmaps: dayHeatmapsObj,
    nemesisData: nemesisDataObj,
    clutchData: clutchDataObj,
    badges,
    duoStats,
    eventHealth,
    monthlyTrends,
    totalEventsCount: events.length,
  };
}

export const getCompactedStats = async (forceRefresh = false): Promise<CompactedStats> => {
  if (!useApi()) {
    const events = await getEvents();
    const users = await getUsers();
    const now = new Date();
    const pastEvents = events
      .filter(e => new Date(e.date) <= now)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    const allBundle = computeLocalStatsBundle(pastEvents, users);

    return {
      version: 1,
      updatedAt: new Date().toISOString(),
      pastEventsCount: pastEvents.length,
      lastEventDate: pastEvents.length > 0 ? pastEvents[pastEvents.length - 1].date : '',
      activeSports: ['volejbal'],
      bySport: {
        all: allBundle,
        volejbal: allBundle,
      },
    };
  }

  const endpoint = forceRefresh ? '/stats?refresh=true' : '/stats';
  return apiFetch<CompactedStats>(endpoint);
};

export const recomputeStats = async (): Promise<{ success: boolean; stats: CompactedStats }> => {
  if (!useApi()) {
    const stats = await getCompactedStats(true);
    return { success: true, stats };
  }

  return apiFetch<{ success: boolean; stats: CompactedStats }>('/stats', {
    method: 'POST',
  });
};

