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
    async srem(key: string, ...members: string[]) {
      const s = this.sets.get(key);
      if (!s) return 0;
      let removed = 0;
      for (const m of members) {
        if (s.delete(m)) removed++;
      }
      return removed;
    }
    async sismember(key: string, member: string) {
      return this.sets.get(key)?.has(member) ? 1 : 0;
    }
    async smembers(key: string) {
      const s = this.sets.get(key);
      return s ? Array.from(s) : [];
    }
    pipeline() {
      const ops: Array<() => Promise<any>> = [];
      const pipe = {
        get: (key: string) => {
          ops.push(() => this.get(key));
          return pipe;
        },
        exec: async () => {
          const out = [];
          for (const op of ops) out.push(await op());
          return out;
        },
      };
      return pipe;
    }
  }
  return { mockRedisInstance: new MockRedis() };
});

vi.mock('../../api/_utils/redis.js', () => ({
  redis: mockRedisInstance,
}));

import handler from '../../api/issues.js';

const TEAM_1 = 'team-issues-1';
const TEAM_2 = 'team-issues-2';
const token1 = createAccessToken({ teamId: TEAM_1, teamName: 'Team 1' });
const token2 = createAccessToken({ teamId: TEAM_2, teamName: 'Team 2' });

function createMockReq(options: {
  method: string;
  body?: any;
  query?: Record<string, string>;
  token?: string | null;
}) {
  return {
    method: options.method,
    headers: options.token ? { authorization: `Bearer ${options.token}` } : {},
    body: options.body,
    query: options.query || {},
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

describe('API /api/issues', () => {
  beforeEach(() => {
    mockRedisInstance.data.clear();
    mockRedisInstance.sets.clear();
  });

  it('requires authentication on GET, POST, PUT, DELETE', async () => {
    for (const method of ['GET', 'POST', 'PUT', 'DELETE']) {
      const res = createMockRes();
      await handler(createMockReq({ method }), res);
      expect(res.statusCode).toBe(401);
    }
  });

  it('handles missing req.body gracefully on POST and PUT', async () => {
    const postRes = createMockRes();
    await handler(createMockReq({ method: 'POST', token: token1, body: undefined }), postRes);
    expect(postRes.statusCode).toBe(400);

    const putRes = createMockRes();
    await handler(createMockReq({ method: 'PUT', token: token1, body: undefined }), putRes);
    expect(putRes.statusCode).toBe(400);
  });

  it('scopes issues per team and isolates teams on GET/PUT/DELETE', async () => {
    const createRes = createMockRes();
    await handler(
      createMockReq({
        method: 'POST',
        token: token1,
        body: { id: 'i1', title: 'Team 1 bug', description: 'desc', tag: 'bug', authorId: 'u1', authorName: 'Alice' },
      }),
      createRes
    );
    expect(createRes.statusCode).toBe(201);
    expect(createRes.data.teamId).toBe(TEAM_1);

    // Team 1 sees it
    const get1 = createMockRes();
    await handler(createMockReq({ method: 'GET', token: token1 }), get1);
    expect(get1.statusCode).toBe(200);
    expect(get1.data).toHaveLength(1);

    // Team 2 does NOT see it
    const get2 = createMockRes();
    await handler(createMockReq({ method: 'GET', token: token2 }), get2);
    expect(get2.statusCode).toBe(200);
    expect(get2.data).toHaveLength(0);

    // Team 2 cannot overwrite via POST with same ID (409)
    const conflictRes = createMockRes();
    await handler(
      createMockReq({
        method: 'POST',
        token: token2,
        body: { id: 'i1', title: 'Hijack', tag: 'bug', authorId: 'u2', authorName: 'Bob' },
      }),
      conflictRes
    );
    expect(conflictRes.statusCode).toBe(409);

    // Team 2 cannot PUT Team 1's issue (403)
    const put2 = createMockRes();
    await handler(createMockReq({ method: 'PUT', token: token2, body: { id: 'i1', status: 'done' } }), put2);
    expect(put2.statusCode).toBe(403);

    // Team 2 cannot DELETE Team 1's issue (403)
    const del2 = createMockRes();
    await handler(createMockReq({ method: 'DELETE', token: token2, query: { id: 'i1' } }), del2);
    expect(del2.statusCode).toBe(403);

    // Team 1 can update and delete its own issue
    const put1 = createMockRes();
    await handler(createMockReq({ method: 'PUT', token: token1, body: { id: 'i1', status: 'done' } }), put1);
    expect(put1.statusCode).toBe(200);
    expect(put1.data.status).toBe('done');

    const del1 = createMockRes();
    await handler(createMockReq({ method: 'DELETE', token: token1, query: { id: 'i1' } }), del1);
    expect(del1.statusCode).toBe(200);
  });

  it('falls back read-only to legacy issues:all when team issues set is empty', async () => {
    await mockRedisInstance.set(
      'issue:legacy-1',
      JSON.stringify({
        id: 'legacy-1',
        title: 'Legacy issue',
        description: '',
        tag: 'feature',
        status: 'todo',
        authorId: 'u0',
        authorName: 'Admin',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      })
    );
    await mockRedisInstance.sadd('issues:all', 'legacy-1');

    const res = createMockRes();
    await handler(createMockReq({ method: 'GET', token: token1 }), res);
    expect(res.statusCode).toBe(200);
    expect(res.data).toHaveLength(1);
    expect(res.data[0].id).toBe('legacy-1');
  });
});
