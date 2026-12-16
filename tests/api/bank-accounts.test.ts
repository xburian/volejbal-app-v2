import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createAccessToken } from '../../api/_utils/auth.js';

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
    if (!s) { s = new Set(); this.sets.set(key, s); }
    let added = 0;
    for (const m of members) {
      if (!s.has(m)) { s.add(m); added++; }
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
    const operations: Array<() => Promise<any>> = [];
    const pipe = {
      get: (key: string) => { operations.push(() => this.get(key)); return pipe; },
      exec: async () => {
        const results = [];
        for (const op of operations) results.push(await op());
        return results;
      },
    };
    return pipe;
  }
}

const mockRedisInstance = new MockRedis();

vi.mock('@upstash/redis', () => ({
  Redis: class {
    get = mockRedisInstance.get.bind(mockRedisInstance);
    set = mockRedisInstance.set.bind(mockRedisInstance);
    sadd = mockRedisInstance.sadd.bind(mockRedisInstance);
    sismember = mockRedisInstance.sismember.bind(mockRedisInstance);
    smembers = mockRedisInstance.smembers.bind(mockRedisInstance);
    pipeline = mockRedisInstance.pipeline.bind(mockRedisInstance);
  },
}));

function createReqRes(options: {
  method?: string;
  body?: any;
  query?: Record<string, string>;
  token?: string;
}) {
  const req: any = {
    method: options.method || 'GET',
    body: options.body || {},
    headers: options.token ? { authorization: `Bearer ${options.token}` } : {},
    query: options.query || {},
  };

  let statusCode = 200;
  let jsonBody: any = null;

  const res: any = {
    status: vi.fn((code: number) => {
      statusCode = code;
      return res;
    }),
    json: vi.fn((data: any) => {
      jsonBody = data;
    }),
    getStatus: () => statusCode,
    getJson: () => jsonBody,
  };

  return { req, res };
}

describe('API /api/bank-accounts handler', () => {
  let handler: any;
  const team1Token = createAccessToken({ teamId: 'team-1', teamName: 'Team 1' });

  beforeEach(async () => {
    mockRedisInstance.data.clear();
    mockRedisInstance.sets.clear();
    const mod = await import('../../api/bank-accounts.js');
    handler = mod.default;
  });

  it('returns 401 when unauthenticated', async () => {
    const { req, res } = createReqRes({ method: 'GET' });
    await handler(req, res);
    expect(res.getStatus()).toBe(401);
  });

  it('returns 405 for unsupported HTTP methods', async () => {
    const { req, res } = createReqRes({ method: 'DELETE', token: team1Token });
    await handler(req, res);
    expect(res.getStatus()).toBe(405);
  });

  describe('GET /api/bank-accounts', () => {
    it('returns empty array when team has no users or no bank accounts', async () => {
      const { req, res } = createReqRes({ method: 'GET', token: team1Token });
      await handler(req, res);
      expect(res.getStatus()).toBe(200);
      expect(res.getJson()).toEqual([]);

      await mockRedisInstance.sadd('team:team-1:users', 'u1');
      const r2 = createReqRes({ method: 'GET', token: team1Token });
      await handler(r2.req, r2.res);
      expect(r2.res.getStatus()).toBe(200);
      expect(r2.res.getJson()).toEqual([]);
    });

    it('filters accounts to team members and sorts by ownerName in Czech locale', async () => {
      await mockRedisInstance.sadd('team:team-1:users', 'u1', 'u2');
      await mockRedisInstance.sadd('team:team-2:users', 'u3');
      await mockRedisInstance.sadd('bankaccounts:users', 'u1', 'u2', 'u3');

      await mockRedisInstance.set('bankaccount:user:u1', JSON.stringify({ id: 'ba1', ownerName: 'Zdeněk', accountNumber: '111/0100', userId: 'u1' }));
      await mockRedisInstance.set('bankaccount:user:u2', JSON.stringify({ id: 'ba2', ownerName: 'Adam', accountNumber: '222/0100', userId: 'u2' }));
      await mockRedisInstance.set('bankaccount:user:u3', JSON.stringify({ id: 'ba3', ownerName: 'Cizí', accountNumber: '333/0100', userId: 'u3' }));

      const { req, res } = createReqRes({ method: 'GET', token: team1Token });
      await handler(req, res);

      expect(res.getStatus()).toBe(200);
      const data = res.getJson();
      expect(data).toHaveLength(2);
      expect(data.map((a: any) => a.ownerName)).toEqual(['Adam', 'Zdeněk']);
    });
  });

  describe('POST /api/bank-accounts', () => {
    it('validates required fields (ownerName, accountNumber, userId)', async () => {
      const r1 = createReqRes({ method: 'POST', token: team1Token, body: { ownerName: '  ', accountNumber: '123/0100', userId: 'u1' } });
      await handler(r1.req, r1.res);
      expect(r1.res.getStatus()).toBe(400);

      const r2 = createReqRes({ method: 'POST', token: team1Token, body: { ownerName: 'Jan', accountNumber: '', userId: 'u1' } });
      await handler(r2.req, r2.res);
      expect(r2.res.getStatus()).toBe(400);

      const r3 = createReqRes({ method: 'POST', token: team1Token, body: { ownerName: 'Jan', accountNumber: '123/0100' } });
      await handler(r3.req, r3.res);
      expect(r3.res.getStatus()).toBe(400);
    });

    it('returns 403 if userId does not belong to the authenticated team', async () => {
      const { req, res } = createReqRes({
        method: 'POST',
        token: team1Token,
        body: { ownerName: 'Jan', accountNumber: '123/0100', userId: 'outsider' },
      });
      await handler(req, res);
      expect(res.getStatus()).toBe(403);
    });

    it('creates bank account for team member and returns 409 on duplicate', async () => {
      await mockRedisInstance.sadd('team:team-1:users', 'u1');

      const r1 = createReqRes({
        method: 'POST',
        token: team1Token,
        body: { ownerName: ' Jan Novák ', accountNumber: ' 123456/0100 ', userId: 'u1' },
      });
      await handler(r1.req, r1.res);

      expect(r1.res.getStatus()).toBe(201);
      expect(r1.res.getJson()).toMatchObject({
        ownerName: 'Jan Novák',
        accountNumber: '123456/0100',
        userId: 'u1',
      });
      expect(await mockRedisInstance.sismember('bankaccounts:users', 'u1')).toBe(1);

      // Duplicate check
      const r2 = createReqRes({
        method: 'POST',
        token: team1Token,
        body: { ownerName: 'Jan Novák', accountNumber: '999/0100', userId: 'u1' },
      });
      await handler(r2.req, r2.res);
      expect(r2.res.getStatus()).toBe(409);
    });
  });
});
