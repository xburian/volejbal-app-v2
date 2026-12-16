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
    expect(res.data.error).toBe('Method not allowed. Use PUT.');
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = createMockRes();
    await handler(createMockReq('PUT', { eventId: 'e1', userIds: ['u1'], hasPaid: true }, null), res);
    expect(res.statusCode).toBe(401);
    expect(res.data.error).toBe('Neautorizováno. Přihlaste se prosím k týmu.');
  });

  it('validates bulk payload', async () => {
    const res = createMockRes();
    await handler(createMockReq('PUT', { eventId: 'e1', userIds: [], hasPaid: true }), res);
    expect(res.statusCode).toBe(400);
    expect(res.data.error).toBe('eventId, non-empty userIds array, and boolean hasPaid are required');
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

  it('validates single-user attendance required fields', async () => {
    const res = createMockRes();
    await handler(createMockReq('PUT', { eventId: 'e1', userId: 'u1' }), res);
    expect(res.statusCode).toBe(400);
  });

  it('creates and merges live single-user attendance while preserving firstJoinedAt', async () => {
    await mockRedisInstance.set('event:e2', JSON.stringify({ id: 'e2', title: 'Live' }));

    const r1 = createMockRes();
    await handler(createMockReq('PUT', { eventId: 'e2', userId: 'u1', status: 'joined' }), r1);
    expect(r1.statusCode).toBe(200);
    expect(r1.data).toEqual({ success: true, compacted: false });

    const saved1 = JSON.parse(await mockRedisInstance.get('attendance:e2_u1'));
    expect(saved1.status).toBe('joined');
    expect(saved1.hasPaid).toBe(false);
    expect(saved1.firstJoinedAt).toBeDefined();
    const origFirstJoinedAt = saved1.firstJoinedAt;

    // Second update toggling hasPaid preserves firstJoinedAt
    const r2 = createMockRes();
    await handler(createMockReq('PUT', { eventId: 'e2', userId: 'u1', status: 'joined', hasPaid: true }), r2);
    expect(r2.statusCode).toBe(200);
    const saved2 = JSON.parse(await mockRedisInstance.get('attendance:e2_u1'));
    expect(saved2.hasPaid).toBe(true);
    expect(saved2.firstJoinedAt).toBe(origFirstJoinedAt);
  });

  it('updates existing and appends new participant on compacted events', async () => {
    await mockRedisInstance.set('user:u2', JSON.stringify({ id: 'u2', name: 'Bob', photoUrl: '/p/u2' }));
    await mockRedisInstance.set(
      'event:e-comp-single',
      JSON.stringify({
        id: 'e-comp-single',
        isCompacted: true,
        participants: [{ userId: 'u1', name: 'Alice', status: 'joined', hasPaid: false }],
      })
    );

    // Update existing participant
    const r1 = createMockRes();
    await handler(createMockReq('PUT', { eventId: 'e-comp-single', userId: 'u1', status: 'joined', hasPaid: true }), r1);
    expect(r1.statusCode).toBe(200);
    expect(r1.data).toEqual({ success: true, compacted: true });

    // Append new participant looked up from user:{userId}
    const r2 = createMockRes();
    await handler(createMockReq('PUT', { eventId: 'e-comp-single', userId: 'u2', status: 'waitlist' }), r2);
    expect(r2.statusCode).toBe(200);

    const updated = JSON.parse(await mockRedisInstance.get('event:e-comp-single'));
    expect(updated.participants).toHaveLength(2);
    expect(updated.participants[0]).toMatchObject({ userId: 'u1', hasPaid: true });
    expect(updated.participants[1]).toMatchObject({ userId: 'u2', name: 'Bob', status: 'waitlist', hasPaid: false });
  });

  it('validates bulk payment inputs, preserves existing waitlist/timestamps, falls back to Neznamy on missing user, and returns 500 on Redis failure', async () => {
    const rBad1 = createMockRes();
    await handler(createMockReq('PUT', { eventId: 'e1', userIds: [], hasPaid: true }), rBad1);
    expect(rBad1.statusCode).toBe(400);
    expect(rBad1.data.error).toContain('non-empty userIds');

    const rBad2 = createMockRes();
    await handler(createMockReq('PUT', { eventId: 'e1', userIds: ['u1'], hasPaid: 'yes' }), rBad2);
    expect(rBad2.statusCode).toBe(400);

    // Live bulk payment preserves prior waitlist status and old joined timestamp
    await mockRedisInstance.set('event:e-live', JSON.stringify({ id: 'e-live' }));
    await mockRedisInstance.set(
      'attendance:e-live_u1',
      JSON.stringify({ eventId: 'e-live', userId: 'u1', status: 'waitlist', hasPaid: false, timestamp: 111 })
    );
    await mockRedisInstance.set(
      'attendance:e-live_u2',
      JSON.stringify({ eventId: 'e-live', userId: 'u2', status: 'joined', hasPaid: false, timestamp: 222 })
    );
    const rBulkLive = createMockRes();
    await handler(createMockReq('PUT', { eventId: 'e-live', userIds: ['u1', 'u2'], hasPaid: true }), rBulkLive);
    expect(rBulkLive.statusCode).toBe(200);
    expect(rBulkLive.data).toEqual({ success: true, compacted: false, updatedCount: 2 });
    const rec1 = JSON.parse(await mockRedisInstance.get('attendance:e-live_u1'));
    expect(rec1.status).toBe('waitlist');
    expect(rec1.firstJoinedAt).toBeUndefined();
    const rec2 = JSON.parse(await mockRedisInstance.get('attendance:e-live_u2'));
    expect(rec2.firstJoinedAt).toBe(222);
    expect(await mockRedisInstance.smembers('attendance:user:u1')).toContain('e-live_u1');

    // Compacted missing user fallback name 'Neznámý'
    await mockRedisInstance.set(
      'event:e-comp-ghost',
      JSON.stringify({ id: 'e-comp-ghost', isCompacted: true, participants: [] })
    );
    const rGhost = createMockRes();
    await handler(createMockReq('PUT', { eventId: 'e-comp-ghost', userId: 'ghost', status: 'joined' }), rGhost);
    expect(rGhost.statusCode).toBe(200);
    const compGhost = JSON.parse(await mockRedisInstance.get('event:e-comp-ghost'));
    expect(compGhost.participants[0]).toMatchObject({ userId: 'ghost', name: 'Neznámý', hasPaid: false });

    // Implicitly compacted detection (participants non-empty and attendanceKeys empty without isCompacted flag)
    await mockRedisInstance.set(
      'event:e-implicit-comp',
      JSON.stringify({ id: 'e-implicit-comp', participants: [{ userId: 'u1', name: 'A', status: 'joined', hasPaid: false }] })
    );
    const rImpBulk = createMockRes();
    await handler(createMockReq('PUT', { eventId: 'e-implicit-comp', userIds: ['u1'], hasPaid: true }), rImpBulk);
    expect(rImpBulk.statusCode).toBe(200);
    expect(rImpBulk.data.compacted).toBe(true);
    const rImpSingle = createMockRes();
    await handler(createMockReq('PUT', { eventId: 'e-implicit-comp', userId: 'u1', status: 'declined' }), rImpSingle);
    expect(rImpSingle.statusCode).toBe(200);
    expect(rImpSingle.data.compacted).toBe(true);

    // 500 error catch path
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const getSpy = vi.spyOn(mockRedisInstance, 'get').mockRejectedValueOnce(new Error('Redis boom'));
    const r500 = createMockRes();
    await handler(createMockReq('PUT', { eventId: 'e-live', userId: 'u1', status: 'joined' }), r500);
    expect(r500.statusCode).toBe(500);
    expect(r500.data.error).toBe('Redis boom');
    getSpy.mockRestore();
    errSpy.mockRestore();
  });
});
