import type { IncomingMessage, ServerResponse } from 'node:http';
import { redis } from './_utils/redis.js';
import { getAuthTeam } from './_utils/auth.js';

interface ApiRequest extends IncomingMessage {
  body: any;
  query: Record<string, string | string[]>;
}

interface ApiResponse extends ServerResponse {
  status(code: number): ApiResponse;
  json(data: any): void;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  try {
    if (req.method !== 'PUT') {
      return res.status(405).json({ error: 'Method not allowed. Use PUT.' });
    }

    const authTeam = getAuthTeam(req);
    if (!authTeam) {
      return res.status(401).json({ error: 'Neautorizováno. Přihlaste se prosím k týmu.' });
    }

    const { eventId, eventIds, userId, userIds, status, hasPaid, waitlistedAt, promotedAt } = req.body;

    // Bulk payment update mode across multiple events for a single user
    if (userId && Array.isArray(eventIds)) {
      if (eventIds.length === 0 || typeof hasPaid !== 'boolean') {
        return res.status(400).json({ error: 'userId, non-empty eventIds array, and boolean hasPaid are required' });
      }

      const now = Date.now();
      let updatedCount = 0;

      for (const eid of eventIds) {
        if (!eid) continue;
        const rawEvent = await redis.get(`event:${eid}`);
        const event = rawEvent ? (typeof rawEvent === 'string' ? JSON.parse(rawEvent) : rawEvent) : null;
        const attendanceKeys = (await redis.smembers(`attendance:event:${eid}`)) || [];
        const isCompacted = Boolean(event?.isCompacted || (event?.participants?.length > 0 && attendanceKeys.length === 0));

        if (isCompacted && event) {
          event.participants = (event.participants || []).map((p: any) =>
            p.userId === userId ? { ...p, hasPaid } : p
          );
          await redis.set(`event:${eid}`, JSON.stringify(event));
          updatedCount++;
          continue;
        }

        const compositeKey = `${eid}_${userId}`;
        const existing: any = await redis.get(`attendance:${compositeKey}`);
        const parsed = existing ? (typeof existing === 'string' ? JSON.parse(existing) : existing) : {};
        const effectiveStatus = parsed.status || 'joined';
        const firstJoinedAt = effectiveStatus === 'joined'
          ? (parsed.firstJoinedAt || (parsed.status === 'joined' && parsed.timestamp ? parsed.timestamp : now))
          : parsed.firstJoinedAt;

        const record = {
          ...parsed,
          eventId: eid,
          userId,
          status: effectiveStatus,
          hasPaid,
          timestamp: now,
          firstJoinedAt,
        };

        await redis.set(`attendance:${compositeKey}`, JSON.stringify(record));
        await redis.sadd(`attendance:event:${eid}`, compositeKey);
        await redis.sadd(`attendance:user:${userId}`, compositeKey);
        updatedCount++;
      }

      await redis.del(`team:${authTeam.teamId}:stats`);
      return res.status(200).json({ success: true, updatedCount });
    }

    // Bulk payment update mode
    if (Array.isArray(userIds)) {
      if (!eventId || userIds.length === 0 || typeof hasPaid !== 'boolean') {
        return res.status(400).json({ error: 'eventId, non-empty userIds array, and boolean hasPaid are required' });
      }

      const targetUserIds = new Set<string>(userIds);
      const rawEvent = await redis.get(`event:${eventId}`);
      const event = rawEvent ? (typeof rawEvent === 'string' ? JSON.parse(rawEvent) : rawEvent) : null;

      const attendanceKeys = (await redis.smembers(`attendance:event:${eventId}`)) || [];
      const isCompacted = Boolean(event?.isCompacted || (event?.participants?.length > 0 && attendanceKeys.length === 0));

      if (isCompacted && event) {
        event.participants = (event.participants || []).map((p: any) =>
          targetUserIds.has(p.userId) ? { ...p, hasPaid } : p
        );
        await redis.set(`event:${eventId}`, JSON.stringify(event));
        await redis.del(`team:${authTeam.teamId}:stats`);

        return res.status(200).json({ success: true, compacted: true, updatedCount: targetUserIds.size });
      }

      const now = Date.now();
      for (const uid of targetUserIds) {
        const compositeKey = `${eventId}_${uid}`;
        const existing: any = await redis.get(`attendance:${compositeKey}`);
        const parsed = existing ? (typeof existing === 'string' ? JSON.parse(existing) : existing) : {};
        const effectiveStatus = parsed.status || 'joined';
        const firstJoinedAt = effectiveStatus === 'joined'
          ? (parsed.firstJoinedAt || (parsed.status === 'joined' && parsed.timestamp ? parsed.timestamp : now))
          : parsed.firstJoinedAt;

        const record = {
          ...parsed,
          eventId,
          userId: uid,
          status: effectiveStatus,
          hasPaid,
          timestamp: now,
          firstJoinedAt,
        };

        await redis.set(`attendance:${compositeKey}`, JSON.stringify(record));
        await redis.sadd(`attendance:event:${eventId}`, compositeKey);
        await redis.sadd(`attendance:user:${uid}`, compositeKey);
      }

      await redis.del(`team:${authTeam.teamId}:stats`);
      return res.status(200).json({ success: true, compacted: false, updatedCount: targetUserIds.size });
    }

    if (!eventId || !userId || !status) {
      return res.status(400).json({ error: 'eventId, userId, and status are required' });
    }

    const rawEvent = await redis.get(`event:${eventId}`);
    const event = rawEvent ? (typeof rawEvent === 'string' ? JSON.parse(rawEvent) : rawEvent) : null;

    const attendanceKeys = (await redis.smembers(`attendance:event:${eventId}`)) || [];
    const isCompacted = Boolean(event?.isCompacted || (event?.participants?.length > 0 && attendanceKeys.length === 0));

    if (isCompacted && event) {
      // Event is compacted — update embedded participant directly in event object
      let found = false;
      const now = Date.now();
      const nextWaitlistedAt = status === 'waitlist' ? (waitlistedAt ?? undefined) : undefined;
      const updatedParticipants = (event.participants || []).map((p: any) => {
        if (p.userId === userId) {
          found = true;
          const resolvedWaitlistedAt = status === 'waitlist' ? (nextWaitlistedAt ?? p.waitlistedAt ?? now) : undefined;
          const resolvedPromotedAt = promotedAt !== undefined
            ? (promotedAt === null ? undefined : promotedAt)
            : (status === 'declined' || status === 'maybe' ? undefined : p.promotedAt);
          return {
            ...p,
            status,
            hasPaid: hasPaid ?? p.hasPaid ?? false,
            ...(resolvedWaitlistedAt !== undefined ? { waitlistedAt: resolvedWaitlistedAt } : { waitlistedAt: undefined }),
            ...(resolvedPromotedAt !== undefined ? { promotedAt: resolvedPromotedAt } : { promotedAt: undefined }),
          };
        }
        return p;
      });

      if (!found) {
        const rawUser = await redis.get(`user:${userId}`);
        const user = rawUser ? (typeof rawUser === 'string' ? JSON.parse(rawUser) : rawUser) : null;
        updatedParticipants.push({
          userId,
          name: user ? user.name : 'Neznámý',
          photoUrl: user?.photoUrl,
          status,
          hasPaid: hasPaid ?? false,
          ...(status === 'waitlist' ? { waitlistedAt: waitlistedAt ?? now } : {}),
          ...(promotedAt ? { promotedAt } : {}),
        });
      }

      event.participants = updatedParticipants;
      await redis.set(`event:${eventId}`, JSON.stringify(event));
      await redis.del(`team:${authTeam.teamId}:stats`);

      return res.status(200).json({ success: true, compacted: true });
    }

    const compositeKey = `${eventId}_${userId}`;

    // Get existing record for merge
    const existing: any = await redis.get(`attendance:${compositeKey}`);
    const parsed = existing ? (typeof existing === 'string' ? JSON.parse(existing) : existing) : {};

    // Preserve firstJoinedAt immutable when user joined
    const now = Date.now();
    const firstJoinedAt = status === 'joined'
      ? (parsed.firstJoinedAt || (parsed.status === 'joined' && parsed.timestamp ? parsed.timestamp : now))
      : parsed.firstJoinedAt;

    const resolvedWaitlistedAt = status === 'waitlist'
      ? (waitlistedAt ?? parsed.waitlistedAt ?? now)
      : undefined;

    const resolvedPromotedAt = promotedAt !== undefined
      ? (promotedAt === null ? undefined : promotedAt)
      : (status === 'declined' || status === 'maybe' ? undefined : parsed.promotedAt);

    const record = {
      eventId,
      userId,
      status,
      hasPaid: hasPaid ?? parsed.hasPaid ?? false,
      timestamp: now,
      firstJoinedAt,
      ...(resolvedWaitlistedAt !== undefined ? { waitlistedAt: resolvedWaitlistedAt } : {}),
      ...(resolvedPromotedAt !== undefined ? { promotedAt: resolvedPromotedAt } : {}),
      kudosReceived: parsed.kudosReceived,
    };

    // Store the attendance record
    await redis.set(`attendance:${compositeKey}`, JSON.stringify(record));

    // Maintain index sets for efficient lookups
    await redis.sadd(`attendance:event:${eventId}`, compositeKey);
    await redis.sadd(`attendance:user:${userId}`, compositeKey);
    await redis.del(`team:${authTeam.teamId}:stats`);

    return res.status(200).json({ success: true, compacted: false });
  } catch (error: any) {
    console.error('API /api/attendance error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}
