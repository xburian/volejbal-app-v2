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

import handler from '../../api/bank-accounts.js';

const TEAM_1 = 'team-bank-1';
const TEAM_2 = 'team-bank-2';
const token1 = createAccessToken({ teamId: TEAM_1, teamName: 'Team 1' });
const token2 = createAccessToken({ teamId: TEAM_2, teamName: 'Team 2' });

function createMockReq(options: { method: string; body?: any; token?: string | null }) {
  return {
    method: options.method,
    headers: options.token ? { authorization: `Bearer ${options.token}` } : {},
    body: options.body,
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

describe('API /api/bank-accounts', () => {
  beforeEach(() => {
    mockRedisInstance.data.clear();
    mockRedisInstance.sets.clear();
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = createMockRes();
    await handler(createMockReq({ method: 'GET' }), res);
    expect(res.statusCode).toBe(401);
  });

  it('rejects missing/non-string fields and undefined body with 400', async () => {
    const res1 = createMockRes();
    await handler(createMockReq({ method: 'POST', token: token1, body: undefined }), res1);
    expect(res1.statusCode).toBe(400);

    const res2 = createMockRes();
    await handler(
      createMockReq({ method: 'POST', token: token1, body: { ownerName: 123, accountNumber: '123/0100', userId: 'u1' } }),
      res2
    );
    expect(res2.statusCode).toBe(400);
  });

  it('rejects creating bank account for user outside team with 403', async () => {
    await mockRedisInstance.sadd(`team:${TEAM_1}:users`, 'u1');

    const res = createMockRes();
    await handler(
      createMockReq({
        method: 'POST',
        token: token2,
        body: { ownerName: 'Alice', accountNumber: '123456/0100', userId: 'u1' },
      }),
      res
    );
    expect(res.statusCode).toBe(403);
  });

  it('isolates GET bank accounts per team and prevents duplicate per user (409)', async () => {
    await mockRedisInstance.sadd(`team:${TEAM_1}:users`, 'u1');
    await mockRedisInstance.sadd(`team:${TEAM_2}:users`, 'u2');

    const create1 = createMockRes();
    await handler(
      createMockReq({
        method: 'POST',
        token: token1,
        body: { ownerName: 'Alice', accountNumber: '123456/0100', userId: 'u1' },
      }),
      create1
    );
    expect(create1.statusCode).toBe(201);

    const create2 = createMockRes();
    await handler(
      createMockReq({
        method: 'POST',
        token: token2,
        body: { ownerName: 'Bob', accountNumber: '654321/0800', userId: 'u2' },
      }),
      create2
    );
    expect(create2.statusCode).toBe(201);

    // Duplicate for u1 -> 409
    const dup = createMockRes();
    await handler(
      createMockReq({
        method: 'POST',
        token: token1,
        body: { ownerName: 'Alice', accountNumber: '123456/0100', userId: 'u1' },
      }),
      dup
    );
    expect(dup.statusCode).toBe(409);

    // GET for team 1 only returns Alice's account
    const get1 = createMockRes();
    await handler(createMockReq({ method: 'GET', token: token1 }), get1);
    expect(get1.statusCode).toBe(200);
    expect(get1.data).toHaveLength(1);
    expect(get1.data[0].userId).toBe('u1');
  });
});
