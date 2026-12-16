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
    async sismember(key: string, member: string) {
      return this.sets.get(key)?.has(member) ? 1 : 0;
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
    await mockRedisInstance.sadd(`team:${TEAM_ID}:events`, 'e1');
    await mockRedisInstance.sadd(`team:${TEAM_ID}:users`, 'u1', 'u2', 'u3');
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
    await mockRedisInstance.sadd(`team:${TEAM_ID}:events`, 'e-compact');
    await mockRedisInstance.sadd(`team:${TEAM_ID}:users`, 'u1', 'u2');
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

  it('rejects missing body and invalid attendance status with 400', async () => {
    await mockRedisInstance.sadd(`team:${TEAM_ID}:events`, 'e1');
    await mockRedisInstance.sadd(`team:${TEAM_ID}:users`, 'u1');

    const emptyRes = createMockRes();
    await handler(createMockReq('PUT', undefined), emptyRes);
    expect(emptyRes.statusCode).toBe(400);

    const badStatusRes = createMockRes();
    await handler(
      createMockReq('PUT', { eventId: 'e1', userId: 'u1', status: 'hacked' }),
      badStatusRes
    );
    expect(badStatusRes.statusCode).toBe(400);
  });

  it('rejects cross-tenant event or user access with 403', async () => {
    await mockRedisInstance.sadd('team:other-team:events', 'e-other');
    await mockRedisInstance.sadd('team:other-team:users', 'u-other');
    await mockRedisInstance.sadd(`team:${TEAM_ID}:events`, 'e-own');
    await mockRedisInstance.sadd(`team:${TEAM_ID}:users`, 'u-own');

    // Event not owned by caller team
    const res1 = createMockRes();
    await handler(
      createMockReq('PUT', { eventId: 'e-other', userId: 'u-own', status: 'joined' }),
      res1
    );
    expect(res1.statusCode).toBe(403);

    // User not in caller team
    const res2 = createMockRes();
    await handler(
      createMockReq('PUT', { eventId: 'e-own', userId: 'u-other', status: 'joined' }),
      res2
    );
    expect(res2.statusCode).toBe(403);

    // Bulk payment with user outside team
    const res3 = createMockRes();
    await handler(
      createMockReq('PUT', { eventId: 'e-own', userIds: ['u-own', 'u-other'], hasPaid: true }),
      res3
    );
    expect(res3.statusCode).toBe(403);
  });
});
