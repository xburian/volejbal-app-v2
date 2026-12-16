import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createAccessToken } from '../../api/_utils/auth.js';

const { mockRedisInstance } = vi.hoisted(() => {
  class MockRedis {
    data = new Map<string, any>();
    sets = new Map<string, Set<string>>();

    async get(key: string) {
      return this.data.get(key) ?? null;
    }
    async set(key: string, value: any) {
      this.data.set(key, value);
      return 'OK';
    }
    async del(...keys: string[]) {
      let count = 0;
      for (const k of keys) {
        if (this.data.delete(k)) count++;
        if (this.sets.delete(k)) count++;
      }
      return count;
    }
    async sadd(key: string, ...members: string[]) {
      let s = this.sets.get(key);
      if (!s) {
        s = new Set();
        this.sets.set(key, s);
      }
      let added = 0;
      for (const m of members) {
        if (!s.has(m)) {
          s.add(m);
          added++;
        }
      }
      return added;
    }
    async smembers(key: string) {
      const s = this.sets.get(key);
      return s ? Array.from(s) : [];
    }
  }
  return { mockRedisInstance: new MockRedis() };
});

vi.mock('../../api/_utils/redis.js', () => ({
  redis: mockRedisInstance,
}));

import handler from '../../api/attendance.js';

const TEAM_ID = 'team-att-1';
const validToken = createAccessToken({ teamId: TEAM_ID, teamName: 'Test Team' });

function createMockReq(method: string, body: any = {}, token: string | null = validToken) {
  return {
    method,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body,
    query: {},
  } as any;
}

function createMockRes() {
  const res: any = {
    statusCode: 200,
    data: null,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(data: any) {
      res.data = data;
      return res;
    },
  };
  return res;
}

describe('API /api/attendance', () => {
  beforeEach(() => {
    mockRedisInstance.data.clear();
    mockRedisInstance.sets.clear();
  });

  it('rejects non-PUT methods with 405', async () => {
    const res = createMockRes();
    await handler(createMockReq('GET'), res);
    expect(res.statusCode).toBe(405);
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = createMockRes();
    await handler(createMockReq('PUT', { eventId: 'e1', userIds: ['u1'], hasPaid: true }, null), res);
    expect(res.statusCode).toBe(401);
  });

  it('validates bulk payload', async () => {
    const res = createMockRes();
    await handler(createMockReq('PUT', { eventId: 'e1', userIds: [], hasPaid: true }), res);
    expect(res.statusCode).toBe(400);
  });

  it('marks multiple live attendance records as paid and invalidates stats cache', async () => {
    await mockRedisInstance.set('event:e1', JSON.stringify({ id: 'e1', title: 'Game' }));
    await mockRedisInstance.set(
      'attendance:e1_u1',
      JSON.stringify({ eventId: 'e1', userId: 'u1', status: 'joined', hasPaid: false, firstJoinedAt: 1000 })
    );
    await mockRedisInstance.set(
      'attendance:e1_u2',
      JSON.stringify({ eventId: 'e1', userId: 'u2', status: 'joined', hasPaid: false, firstJoinedAt: 2000 })
    );
    await mockRedisInstance.set(
      'attendance:e1_u3',
      JSON.stringify({ eventId: 'e1', userId: 'u3', status: 'declined', hasPaid: false })
    );
    await mockRedisInstance.sadd('attendance:event:e1', 'e1_u1', 'e1_u2', 'e1_u3');
    await mockRedisInstance.set(`team:${TEAM_ID}:stats`, JSON.stringify({ cached: true }));

    const res = createMockRes();
    await handler(createMockReq('PUT', { eventId: 'e1', userIds: ['u1', 'u2'], hasPaid: true }), res);

    expect(res.statusCode).toBe(200);
    expect(res.data).toEqual({ success: true, compacted: false, updatedCount: 2 });

    const r1 = JSON.parse(await mockRedisInstance.get('attendance:e1_u1'));
    const r2 = JSON.parse(await mockRedisInstance.get('attendance:e1_u2'));
    const r3 = JSON.parse(await mockRedisInstance.get('attendance:e1_u3'));
    expect(r1.hasPaid).toBe(true);
    expect(r1.firstJoinedAt).toBe(1000);
    expect(r2.hasPaid).toBe(true);
    expect(r3.hasPaid).toBe(false);
    expect(await mockRedisInstance.get(`team:${TEAM_ID}:stats`)).toBeNull();
  });

  it('marks multiple participants as paid on compacted events in one write', async () => {
    await mockRedisInstance.set(
      'event:e-compact',
      JSON.stringify({
        id: 'e-compact',
        isCompacted: true,
        participants: [
          { userId: 'u1', name: 'A', status: 'joined', hasPaid: false },
          { userId: 'u2', name: 'B', status: 'joined', hasPaid: false },
          { userId: 'u3', name: 'C', status: 'declined', hasPaid: false },
        ],
      })
    );
    await mockRedisInstance.set(`team:${TEAM_ID}:stats`, JSON.stringify({ cached: true }));

    const res = createMockRes();
    await handler(createMockReq('PUT', { eventId: 'e-compact', userIds: ['u1', 'u2'], hasPaid: true }), res);

    expect(res.statusCode).toBe(200);
    expect(res.data).toEqual({ success: true, compacted: true, updatedCount: 2 });

    const updatedEvent = JSON.parse(await mockRedisInstance.get('event:e-compact'));
    expect(updatedEvent.participants).toEqual([
      { userId: 'u1', name: 'A', status: 'joined', hasPaid: true },
      { userId: 'u2', name: 'B', status: 'joined', hasPaid: true },
      { userId: 'u3', name: 'C', status: 'declined', hasPaid: false },
    ]);
    expect(await mockRedisInstance.get(`team:${TEAM_ID}:stats`)).toBeNull();
  });

  it('marks multiple events paid for a single user across live and compacted events and invalidates stats once', async () => {
    await mockRedisInstance.set('event:e1', JSON.stringify({ id: 'e1', title: 'Live Game' }));
    await mockRedisInstance.set(
      'attendance:e1_u1',
      JSON.stringify({ eventId: 'e1', userId: 'u1', status: 'joined', hasPaid: false, firstJoinedAt: 1000 })
    );
    await mockRedisInstance.sadd('attendance:event:e1', 'e1_u1');

    await mockRedisInstance.set(
      'event:e2',
      JSON.stringify({
        id: 'e2',
        title: 'Compacted Game',
        isCompacted: true,
        participants: [{ userId: 'u1', name: 'Alice', status: 'joined', hasPaid: false }],
      })
    );
    await mockRedisInstance.set(`team:${TEAM_ID}:stats`, JSON.stringify({ cached: true }));

    const res = createMockRes();
    await handler(createMockReq('PUT', { userId: 'u1', eventIds: ['e1', 'e2'], hasPaid: true }), res);

    expect(res.statusCode).toBe(200);
    expect(res.data).toEqual({ success: true, updatedCount: 2 });

    const r1 = JSON.parse(await mockRedisInstance.get('attendance:e1_u1'));
    expect(r1.hasPaid).toBe(true);
    const e2 = JSON.parse(await mockRedisInstance.get('event:e2'));
    expect(e2.participants[0].hasPaid).toBe(true);
    expect(await mockRedisInstance.get(`team:${TEAM_ID}:stats`)).toBeNull();
  });

  it('persists waitlistedAt and promotedAt on live attendance records', async () => {
    await mockRedisInstance.set('event:e-wl', JSON.stringify({ id: 'e-wl', title: 'WL Game' }));

    const res1 = createMockRes();
    await handler(createMockReq('PUT', { eventId: 'e-wl', userId: 'u1', status: 'waitlist', waitlistedAt: 5000 }), res1);
    expect(res1.statusCode).toBe(200);
    const rWait = JSON.parse(await mockRedisInstance.get('attendance:e-wl_u1'));
    expect(rWait.waitlistedAt).toBe(5000);

    const res2 = createMockRes();
    await handler(createMockReq('PUT', { eventId: 'e-wl', userId: 'u1', status: 'joined', promotedAt: 9000 }), res2);
    expect(res2.statusCode).toBe(200);
    const rJoined = JSON.parse(await mockRedisInstance.get('attendance:e-wl_u1'));
    expect(rJoined.promotedAt).toBe(9000);
    expect(rJoined.waitlistedAt).toBeUndefined();
  });
});
