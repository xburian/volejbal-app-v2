import crypto from 'node:crypto';
import { startOfDay, subDays } from 'date-fns';
import { redis as defaultRedis } from './redis.js';
import {
  SportEvent,
  User,
  SportType,
  SportConfig,
  DEFAULT_SPORT_CONFIGS,
  CompactedStats,
  SportStatsBundle,
  PlayerFormTrend,
  NemesisData,
  ClutchData,
  UserStats,
  Participant,
} from '../../types.js';
import {
  computeUserStats,
  computeEloRatings,
  computeMonthlyTrends,
  computeExtendedBadges,
  computeDuoStats,
  computeLeaderboard,
  computeEventHealth,
  computeFormTrend,
  computeNemesis,
  computeClutchFactor,
  computeDayHeatmap,
  computeReliabilityScore,
  THRESHOLDS,
} from '../../services/statsEngine.js';

export function parseJson(val: any): any {
  if (typeof val === 'string') {
    try {
      return JSON.parse(val);
    } catch {
      return val;
    }
  }
  return val;
}

/**
 * Distributed mutex lock wrapper for team compaction operations.
 */
export async function withTeamLock<T>(
  teamId: string,
  fn: () => Promise<T>,
  redisClient = defaultRedis,
  ttlSeconds = 60
): Promise<T> {
  const lockKey = `lock:team:${teamId}:compaction`;
  const lockToken = crypto.randomUUID();

  // Try to acquire lock
  const acquired = await redisClient.set(lockKey, lockToken, { nx: true, ex: ttlSeconds });
  if (!acquired) {
    throw new Error('Kompaktace nebo přepočet pro tento tým již právě probíhá.');
  }

  try {
    return await fn();
  } finally {
    // Release lock only if token matches
    try {
      const currentToken = await redisClient.get(lockKey);
      if (currentToken === lockToken) {
        await redisClient.del(lockKey);
      }
    } catch (err) {
      console.warn(`Failed to release lock "${lockKey}":`, err);
    }
  }
}

/**
 * Fetches all users belonging to a team and maps them by id.
 */
export async function getTeamUsersMap(teamId: string, redisClient = defaultRedis): Promise<Record<string, User>> {
  const userIds: string[] = (await redisClient.smembers(`team:${teamId}:users`)) || [];
  const map: Record<string, User> = {};
  if (userIds.length === 0) return map;

  const pipe = redisClient.pipeline();
  for (const uid of userIds) {
    pipe.get(`user:${uid}`);
  }
  const users = (await pipe.exec()).filter(Boolean).map(parseJson);
  for (const u of users) {
    if (u?.id) map[u.id] = u;
  }
  return map;
}

/**
 * Merge embedded participants and live attendance records while preserving
 * immutable metadata such as firstJoinedAt and kudosReceived.
 */
function mergeEventParticipants(
  embeddedParticipants: Participant[],
  liveRecords: any[],
  usersMap: Record<string, User>
): Participant[] {
  const mergedMap = new Map<string, Participant>();

  for (const p of embeddedParticipants) {
    const user = usersMap[p.userId];
    mergedMap.set(p.userId, {
      ...p,
      name: user ? user.name : p.name,
      photoUrl: user ? user.photoUrl : p.photoUrl,
    });
  }

  for (const record of liveRecords) {
    const user = usersMap[record.userId];
    const prev = mergedMap.get(record.userId);
    const firstJoinedAt = record.firstJoinedAt ?? prev?.firstJoinedAt;
    const kudosReceived = record.kudosReceived ?? prev?.kudosReceived;

    const merged: Participant = {
      userId: record.userId,
      name: user ? user.name : prev?.name || 'Neznámý',
      photoUrl: user ? user.photoUrl : prev?.photoUrl,
      status: record.status,
      hasPaid: Boolean(record.hasPaid),
      ...(firstJoinedAt !== undefined ? { firstJoinedAt } : {}),
      ...(kudosReceived !== undefined ? { kudosReceived } : {}),
    };
    mergedMap.set(record.userId, merged);
  }

  return Array.from(mergedMap.values());
}

/**
 * Compacts a single past event:
 * - Embeds current participants into event object
 * - Sets isCompacted: true and compactedAt
 * - Prunes separate attendance:* records and sets
 */
export async function compactSingleEvent(
  eventId: string,
  teamId: string,
  redisClient = defaultRedis,
  preloadedUsersMap?: Record<string, User>,
  preloadedEvent?: SportEvent
): Promise<{ success: boolean; prunedKeysCount: number }> {
  const event: SportEvent | null = preloadedEvent ?? (() => null)();
  let resolvedEvent = event;
  if (!resolvedEvent) {
    const rawEvent = await redisClient.get(`event:${eventId}`);
    if (!rawEvent) return { success: false, prunedKeysCount: 0 };
    resolvedEvent = parseJson(rawEvent);
  }

  // Idempotence check: if already compacted and no dangling keys, skip
  const attendanceKeys: string[] = (await redisClient.smembers(`attendance:event:${eventId}`)) || [];
  if (resolvedEvent.isCompacted && attendanceKeys.length === 0) {
    return { success: true, prunedKeysCount: 0 };
  }

  const usersMap = preloadedUsersMap || (await getTeamUsersMap(teamId, redisClient));

  // Determine participants: start with existing embedded or build from live keys
  let participants: Participant[] = Array.isArray(resolvedEvent.participants) ? resolvedEvent.participants : [];

  if (attendanceKeys.length > 0) {
    const pipe = redisClient.pipeline();
    for (const k of attendanceKeys) {
      pipe.get(`attendance:${k}`);
    }
    const liveRecords = (await pipe.exec()).filter(Boolean).map(parseJson);
    participants = mergeEventParticipants(participants, liveRecords, usersMap);
  } else {
    // Refresh names and photos from usersMap
    participants = mergeEventParticipants(participants, [], usersMap);
  }

  const updatedEvent: SportEvent = {
    ...resolvedEvent,
    participants,
    isCompacted: true,
    compactedAt: new Date().toISOString(),
  };

  const pipe = redisClient.pipeline();
  pipe.set(`event:${eventId}`, JSON.stringify(updatedEvent));

  let prunedCount = 0;
  if (attendanceKeys.length > 0) {
    const prefix = `${eventId}_`;
    for (const key of attendanceKeys) {
      const keyStr = String(key);
      pipe.del(`attendance:${keyStr}`);
      if (keyStr.startsWith(prefix)) {
        const userId = keyStr.slice(prefix.length);
        pipe.srem(`attendance:user:${userId}`, keyStr);
      }
      prunedCount++;
    }
    pipe.del(`attendance:event:${eventId}`);
    prunedCount++;
  }

  await pipe.exec();
  return { success: true, prunedKeysCount: prunedCount };
}

/**
 * Compacts all events for a team older than specified days (default: 30 days).
 */
export async function compactTeamEvents(
  teamId: string,
  olderThanDays = 30,
  redisClient = defaultRedis
): Promise<{ compactedEventsCount: number; prunedKeysCount: number }> {
  const eventIds: string[] = (await redisClient.smembers(`team:${teamId}:events`)) || [];
  if (eventIds.length === 0) return { compactedEventsCount: 0, prunedKeysCount: 0 };

  const cutoff = subDays(startOfDay(new Date()), olderThanDays);
  const usersMap = await getTeamUsersMap(teamId, redisClient);

  // Batch fetch all events in a single pipeline
  const eventPipe = redisClient.pipeline();
  for (const eid of eventIds) {
    eventPipe.get(`event:${eid}`);
  }
  const rawEvents = (await eventPipe.exec()).filter(Boolean).map(parseJson) as SportEvent[];

  let compactedCount = 0;
  let totalPrunedKeys = 0;

  for (const event of rawEvents) {
    if (!event?.id) continue;
    const eventDate = new Date(event.date);

    if (eventDate < cutoff) {
      const res = await compactSingleEvent(event.id, teamId, redisClient, usersMap, event);
      if (res.success && res.prunedKeysCount > 0) {
        compactedCount++;
        totalPrunedKeys += res.prunedKeysCount;
      }
    }
  }

  return { compactedEventsCount: compactedCount, prunedKeysCount: totalPrunedKeys };
}

/**
 * Helper to build a complete stats bundle from a list of past events.
 */
function buildStatsBundle(
  pastEvents: SportEvent[],
  teamUsers: User[],
  sportConfigs: SportConfig[] = []
): SportStatsBundle {
  const statsMap = computeUserStats(pastEvents);
  const eloMap = computeEloRatings(pastEvents);

  // Enrich user stats
  for (const [userId, stats] of statsMap) {
    stats.eloRating = Math.round(eloMap.get(userId) ?? 1000);
    stats.reliabilityScore = computeReliabilityScore(stats);
    stats.dayOfWeekDistribution = computeDayHeatmap(pastEvents, userId);
  }

  const leaderboard = computeLeaderboard(statsMap, eloMap, pastEvents);
  const monthlyTrends = computeMonthlyTrends(pastEvents);
  const badges = computeExtendedBadges(statsMap, pastEvents);
  const duoStats = computeDuoStats(pastEvents);
  const eventHealth = computeEventHealth(pastEvents, sportConfigs);

  const userStatsObj: Record<string, UserStats> = {};
  const formTrendsObj: Record<string, PlayerFormTrend> = {};
  const dayHeatmapsObj: Record<string, number[]> = {};
  const nemesisDataObj: Record<string, NemesisData> = {};
  const clutchDataObj: Record<string, ClutchData> = {};

  // Compute metrics for all known users
  for (const user of teamUsers) {
    const s = statsMap.get(user.id);
    if (s) {
      userStatsObj[user.id] = s;
    }

    formTrendsObj[user.id] = computeFormTrend(pastEvents, user.id);
    nemesisDataObj[user.id] = computeNemesis(pastEvents, user.id);
    clutchDataObj[user.id] = computeClutchFactor(pastEvents, user.id);

    const heatmap = computeDayHeatmap(pastEvents, user.id);
    const totalDays = heatmap.reduce((a, b) => a + b, 0);
    dayHeatmapsObj[user.id] = totalDays >= THRESHOLDS.DAY_HEATMAP_MIN_EVENTS ? heatmap : heatmap;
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
    totalEventsCount: pastEvents.length,
  };
}

/**
 * Computes and caches the compacted statistics snapshot for a team.
 * Saves directly into `team:{teamId}:stats`.
 */
export async function computeTeamCompactedStats(
  teamId: string,
  redisClient = defaultRedis
): Promise<CompactedStats> {
  const eventIds: string[] = (await redisClient.smembers(`team:${teamId}:events`)) || [];
  const usersMap = await getTeamUsersMap(teamId, redisClient);
  const teamUsers = Object.values(usersMap);

  const rawConfigs = await redisClient.get(`team:${teamId}:sportconfigs`);
  const parsedConfigs = rawConfigs ? parseJson(rawConfigs) : null;
  const sportConfigs: SportConfig[] = Array.isArray(parsedConfigs) ? parsedConfigs : DEFAULT_SPORT_CONFIGS;

  // 1. Batch fetch all events
  let rawEvents: SportEvent[] = [];
  if (eventIds.length > 0) {
    const eventPipe = redisClient.pipeline();
    for (const eid of eventIds) {
      eventPipe.get(`event:${eid}`);
    }
    rawEvents = (await eventPipe.exec()).filter(Boolean).map(parseJson);
  }

  // 2. Batch fetch attendance composite key sets for all events
  const attendanceKeysByEvent: string[][] = [];
  if (rawEvents.length > 0) {
    const attSetPipe = redisClient.pipeline();
    for (const event of rawEvents) {
      attSetPipe.smembers(`attendance:event:${event.id}`);
    }
    const setResults = await attSetPipe.exec();
    for (const res of setResults) {
      attendanceKeysByEvent.push(Array.isArray(res) ? res : []);
    }
  }

  // 3. Batch fetch all live attendance records in a single pipeline
  const allAttendanceKeys: string[] = [];
  for (const keys of attendanceKeysByEvent) {
    for (const k of keys) allAttendanceKeys.push(k);
  }

  const attendanceRecordByKey = new Map<string, any>();
  if (allAttendanceKeys.length > 0) {
    const attGetPipe = redisClient.pipeline();
    for (const k of allAttendanceKeys) {
      attGetPipe.get(`attendance:${k}`);
    }
    const attResults = await attGetPipe.exec();
    allAttendanceKeys.forEach((k, idx) => {
      if (attResults[idx]) {
        attendanceRecordByKey.set(k, parseJson(attResults[idx]));
      }
    });
  }

  // 4. Hydrate events
  const hydratedEvents: SportEvent[] = rawEvents.map((event, idx) => {
    const attendanceKeys = attendanceKeysByEvent[idx] || [];
    const embeddedParticipants = Array.isArray(event.participants) ? event.participants : [];

    if (attendanceKeys.length > 0) {
      const liveRecords = attendanceKeys.map(k => attendanceRecordByKey.get(k)).filter(Boolean);
      return {
        ...event,
        participants: mergeEventParticipants(embeddedParticipants, liveRecords, usersMap),
      };
    }

    return {
      ...event,
      participants: mergeEventParticipants(embeddedParticipants, [], usersMap),
    };
  });

  const today = startOfDay(new Date());
  const pastEvents = hydratedEvents
    .filter(e => new Date(e.date) <= today)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  // Active sports
  const sportSet = new Set<SportType>();
  for (const e of pastEvents) {
    sportSet.add((e.sportType as SportType) || 'volejbal');
  }
  const activeSports = Array.from(sportSet);
  const primarySport = activeSports.length === 1 ? activeSports[0] : undefined;

  // Build bundle for 'all'
  const allBundle = buildStatsBundle(pastEvents, teamUsers, sportConfigs);

  const bySport: CompactedStats['bySport'] = {
    all: allBundle,
  };

  // If team plays multiple sports, build bundles for each
  if (activeSports.length > 1) {
    for (const sport of activeSports) {
      const sportEvents = pastEvents.filter(e => (e.sportType || 'volejbal') === sport);
      bySport[sport] = buildStatsBundle(sportEvents, teamUsers, sportConfigs);
    }
  }

  const compactedStats: CompactedStats = {
    version: 1,
    updatedAt: new Date().toISOString(),
    pastEventsCount: pastEvents.length,
    lastEventDate: pastEvents.length > 0 ? pastEvents[pastEvents.length - 1].date : '',
    activeSports,
    primarySport,
    bySport,
  };

  await redisClient.set(`team:${teamId}:stats`, JSON.stringify(compactedStats));
  return compactedStats;
}

/**
 * Prunes expired refresh tokens across the database.
 */
export async function pruneExpiredTokens(redisClient = defaultRedis): Promise<number> {
  const tokenKeys: string[] = (await redisClient.keys('refreshtoken:*')) || [];
  let pruned = 0;

  for (const key of tokenKeys) {
    const ttl = await redisClient.ttl(key);
    // If expired or key no longer has valid value
    if (ttl === -2 || ttl === 0) {
      await redisClient.del(key);
      pruned++;
    }
  }
  return pruned;
}

/**
 * Prunes orphaned photo keys that are no longer referenced by any user across all teams.
 */
export async function pruneOrphanedPhotos(redisClient = defaultRedis): Promise<number> {
  const photoKeys: string[] = (await redisClient.keys('photo:*')) || [];
  if (photoKeys.length === 0) return 0;

  const userIdSet = new Set<string>((await redisClient.smembers('users:all')) || []);
  const teamIds: string[] = (await redisClient.smembers('teams:all')) || [];
  if (teamIds.length > 0) {
    const teamPipe = redisClient.pipeline();
    for (const tid of teamIds) {
      teamPipe.smembers(`team:${tid}:users`);
    }
    const teamUserLists = await teamPipe.exec();
    for (const list of teamUserLists) {
      if (Array.isArray(list)) {
        for (const uid of list) {
          if (uid) userIdSet.add(uid);
        }
      }
    }
  }

  const userIds = Array.from(userIdSet);
  const referencedPhotoIds = new Set<string>();
  if (userIds.length > 0) {
    const pipe = redisClient.pipeline();
    for (const uid of userIds) pipe.get(`user:${uid}`);
    const users = (await pipe.exec()).filter(Boolean).map(parseJson);

    for (const u of users) {
      if (u?.photoUrl) {
        const match = u.photoUrl.match(/id=([^&]+)/);
        if (match) referencedPhotoIds.add(match[1]);
      }
    }
  }

  let pruned = 0;
  const delPipe = redisClient.pipeline();
  for (const pk of photoKeys) {
    const pid = pk.startsWith('photo:') ? pk.slice('photo:'.length) : pk;
    if (!referencedPhotoIds.has(pid)) {
      delPipe.del(pk);
      pruned++;
    }
  }
  if (pruned > 0) {
    await delPipe.exec();
  }
  return pruned;
}
