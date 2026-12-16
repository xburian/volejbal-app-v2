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
    if (!s) { s = new Set(); this.sets.set(key, s); }
    let added = 0;
    for (const m of members) {
      if (!s.has(m)) { s.add(m); added++; }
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
  async scard(key: string) {
    return this.sets.get(key)?.size ?? 0;
  }
  pipeline() {
    const operations: Array<() => Promise<any>> = [];
    const pipe = {
      get: (key: string) => { operations.push(() => this.get(key)); return pipe; },
      set: (key: string, val: any) => { operations.push(() => this.set(key, val)); return pipe; },
      del: (key: string) => { operations.push(() => this.del(key)); return pipe; },
      sadd: (key: string, ...members: string[]) => { operations.push(() => this.sadd(key, ...members)); return pipe; },
      srem: (key: string, ...members: string[]) => { operations.push(() => this.srem(key, ...members)); return pipe; },
      exec: async () => {
        const results = [];
        for (const op of operations) results.push(await op());
        return results;
      }
    };
    return pipe;
  }
}

const mockRedisInstance = new MockRedis();

vi.mock('@upstash/redis', () => {
  return {
    Redis: class {
      get = mockRedisInstance.get.bind(mockRedisInstance);
      set = mockRedisInstance.set.bind(mockRedisInstance);
      del = mockRedisInstance.del.bind(mockRedisInstance);
      sadd = mockRedisInstance.sadd.bind(mockRedisInstance);
      srem = mockRedisInstance.srem.bind(mockRedisInstance);
      sismember = mockRedisInstance.sismember.bind(mockRedisInstance);
      smembers = (...args: [string]) => mockRedisInstance.smembers(...args);
      scard = mockRedisInstance.scard.bind(mockRedisInstance);
      pipeline = mockRedisInstance.pipeline.bind(mockRedisInstance);
    },
  };
});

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

describe('API /api/users handler', () => {
  let handler: any;
  const team1Token = createAccessToken({ teamId: 'team-1', teamName: 'Team 1' });
  const team2Token = createAccessToken({ teamId: 'team-2', teamName: 'Team 2' });

  beforeEach(async () => {
    vi.clearAllMocks();
    mockRedisInstance.data.clear();
    mockRedisInstance.sets.clear();

    const mod = await import('../../api/users.js');
    handler = mod.default;
  });

  it('rejects unauthenticated requests with 401', async () => {
    const { req, res } = createReqRes({ method: 'GET' });
    await handler(req, res);
    expect(res.getStatus()).toBe(401);
    expect(res.getJson().error).toMatch(/Neautorizováno/);
  });

  it('creates user with teamId and retrieves only for that team', async () => {
    // Team 1 creates "Alice"
    const { req: createReq, res: createRes } = createReqRes({
      method: 'POST',
      body: { name: 'Alice' },
      token: team1Token,
    });
    await handler(createReq, createRes);
    expect(createRes.getStatus()).toBe(201);
    const alice = createRes.getJson();
    expect(alice.name).toBe('Alice');
    expect(alice.teamId).toBe('team-1');

    // Team 1 lists users -> should see Alice
    const { req: listReq1, res: listRes1 } = createReqRes({ method: 'GET', token: team1Token });
    await handler(listReq1, listRes1);
    expect(listRes1.getStatus()).toBe(200);
    expect(listRes1.getJson()).toHaveLength(1);
    expect(listRes1.getJson()[0].name).toBe('Alice');

    // Team 2 lists users -> should see empty array (tenant isolation)
    const { req: listReq2, res: listRes2 } = createReqRes({ method: 'GET', token: team2Token });
    await handler(listReq2, listRes2);
    expect(listRes2.getStatus()).toBe(200);
    expect(listRes2.getJson()).toHaveLength(0);
  });

  it('allows same user name in different teams', async () => {
    // Team 1 creates "Petr"
    const { req: req1, res: res1 } = createReqRes({
      method: 'POST',
      body: { name: 'Petr' },
      token: team1Token,
    });
    await handler(req1, res1);
    expect(res1.getStatus()).toBe(201);

    // Team 2 creates "Petr"
    const { req: req2, res: res2 } = createReqRes({
      method: 'POST',
      body: { name: 'Petr' },
      token: team2Token,
    });
    await handler(req2, res2);
    expect(res2.getStatus()).toBe(201);
  });

  it('rejects duplicate user name within the same team', async () => {
    const { req: req1, res: res1 } = createReqRes({
      method: 'POST',
      body: { name: 'Petr' },
      token: team1Token,
    });
    await handler(req1, res1);
    expect(res1.getStatus()).toBe(201);

    // Second time in same team -> 409
    const { req: req2, res: res2 } = createReqRes({
      method: 'POST',
      body: { name: 'petr ' },
      token: team1Token,
    });
    await handler(req2, res2);
    expect(res2.getStatus()).toBe(409);
    expect(res2.getJson().error).toMatch(/Hráč s tímto jménem v týmu již existuje/);
  });

  it('updates a user within the team', async () => {
    const { req: createReq, res: createRes } = createReqRes({
      method: 'POST',
      body: { name: 'Jan' },
      token: team1Token,
    });
    await handler(createReq, createRes);
    const user = createRes.getJson();

    const { req: updateReq, res: updateRes } = createReqRes({
      method: 'PUT',
      body: { id: user.id, name: 'Jan Novák' },
      token: team1Token,
    });
    await handler(updateReq, updateRes);
    expect(updateRes.getStatus()).toBe(200);
    expect(updateRes.getJson().name).toBe('Jan Novák');
  });

  it('deletes a user and removes from team users set', async () => {
    const { req: createReq, res: createRes } = createReqRes({
      method: 'POST',
      body: { name: 'ToDelete' },
      token: team1Token,
    });
    await handler(createReq, createRes);
    const user = createRes.getJson();

    const { req: delReq, res: delRes } = createReqRes({
      method: 'DELETE',
      query: { id: user.id },
      token: team1Token,
    });
    await handler(delReq, delRes);
    expect(delRes.getStatus()).toBe(200);

    const teamUsers = await mockRedisInstance.smembers('team:team-1:users');
    expect(teamUsers).not.toContain(user.id);
  });

  it('strictly isolates users per team on GET', async () => {
    // Create user in team 1
    const { req: req1, res: res1 } = createReqRes({
      method: 'POST',
      body: { name: 'Team1 User' },
      token: team1Token,
    });
    await handler(req1, res1);

    // Create user in team 2
    const { req: req2, res: res2 } = createReqRes({
      method: 'POST',
      body: { name: 'Team2 User' },
      token: team2Token,
    });
    await handler(req2, res2);

    // GET for team 1 should only return team 1's user
    const { req: getReq1, res: getRes1 } = createReqRes({ method: 'GET', token: team1Token });
    await handler(getReq1, getRes1);
    expect(getRes1.getStatus()).toBe(200);
    const users1 = getRes1.getJson();
    expect(users1.length).toBe(1);
    expect(users1[0].name).toBe('Team1 User');

    // GET for team 2 should only return team 2's user
    const { req: getReq2, res: getRes2 } = createReqRes({ method: 'GET', token: team2Token });
    await handler(getReq2, getRes2);
    expect(getRes2.getStatus()).toBe(200);
    const users2 = getRes2.getJson();
    expect(users2.length).toBe(1);
    expect(users2[0].name).toBe('Team2 User');
  });

  it('rejects updating a user that belongs to a different team with 403', async () => {
    // Create user in team 1
    const { req: createReq, res: createRes } = createReqRes({
      method: 'POST',
      body: { name: 'Team1 Player' },
      token: team1Token,
    });
    await handler(createReq, createRes);
    const user = createRes.getJson();

    // Try to update with team 2's token
    const { req: updateReq, res: updateRes } = createReqRes({
      method: 'PUT',
      body: { id: user.id, name: 'Hacked Name' },
      token: team2Token,
    });
    await handler(updateReq, updateRes);
    expect(updateRes.getStatus()).toBe(403);
    expect(updateRes.getJson().error).toBe('Tento uživatel nepatří do vašeho týmu.');
  });

  it('handles 405, missing fields, 404 on PUT, and cascade delete of attendance and bank account', async () => {
    const rMethod = createReqRes({ method: 'PATCH', token: team1Token });
    await handler(rMethod.req, rMethod.res);
    expect(rMethod.res.getStatus()).toBe(405);

    const rEmptyPost = createReqRes({ method: 'POST', body: { name: '  ' }, token: team1Token });
    await handler(rEmptyPost.req, rEmptyPost.res);
    expect(rEmptyPost.res.getStatus()).toBe(400);

    const rPutNoId = createReqRes({ method: 'PUT', body: { name: 'X' }, token: team1Token });
    await handler(rPutNoId.req, rPutNoId.res);
    expect(rPutNoId.res.getStatus()).toBe(400);

    const rPutMissing = createReqRes({ method: 'PUT', body: { id: 'missing', name: 'X' }, token: team1Token });
    await handler(rPutMissing.req, rPutMissing.res);
    expect(rPutMissing.res.getStatus()).toBe(404);

    const rDelNoId = createReqRes({ method: 'DELETE', token: team1Token });
    await handler(rDelNoId.req, rDelNoId.res);
    expect(rDelNoId.res.getStatus()).toBe(400);

    // Cascade delete user with attendance, photo, and bank account
    await mockRedisInstance.set('user:u-cas', JSON.stringify({ id: 'u-cas', name: 'Cascade' }));
    await mockRedisInstance.sadd('team:team-1:users', 'u-cas');
    await mockRedisInstance.set('photo:u-cas', 'data:image/png;base64,AA==');
    await mockRedisInstance.set('attendance:evt1_u-cas', JSON.stringify({ eventId: 'evt1', userId: 'u-cas' }));
    await mockRedisInstance.sadd('attendance:user:u-cas', 'evt1_u-cas');
    await mockRedisInstance.sadd('attendance:event:evt1', 'evt1_u-cas');
    await mockRedisInstance.set('bankaccount:user:u-cas', JSON.stringify({ id: 'ba1', userId: 'u-cas' }));
    await mockRedisInstance.sadd('bankaccounts:users', 'u-cas');

    const rDel = createReqRes({ method: 'DELETE', query: { id: 'u-cas' }, token: team1Token });
    await handler(rDel.req, rDel.res);
    expect(rDel.res.getStatus()).toBe(200);
    expect(await mockRedisInstance.get('photo:u-cas')).toBeNull();
    expect(await mockRedisInstance.get('attendance:evt1_u-cas')).toBeNull();
    expect(await mockRedisInstance.smembers('attendance:event:evt1')).toEqual([]);
    expect(await mockRedisInstance.get('bankaccount:user:u-cas')).toBeNull();
  });

  it('migrates legacy base64 photos on GET, sorts Czech names, filters by search, handles photoUrl on POST, duplicates, and 500 errors', async () => {
    // POST with base64 photoUrl and external URL photoUrl, plus duplicate rejection
    const rPost1 = createReqRes({ method: 'POST', body: { id: 'u-cenda', name: 'Čenda', photoUrl: 'data:image/png;base64,BBB' }, token: team1Token });
    await handler(rPost1.req, rPost1.res);
    expect(rPost1.res.getStatus()).toBe(201);
    expect(rPost1.res.getJson().photoUrl).toContain('/api/photos?id=u-cenda');
    expect(await mockRedisInstance.get('photo:u-cenda')).toBe('data:image/png;base64,BBB');

    const rPostDup = createReqRes({ method: 'POST', body: { name: 'čenda' }, token: team1Token });
    await handler(rPostDup.req, rPostDup.res);
    expect(rPostDup.res.getStatus()).toBe(409);
    expect(rPostDup.res.getJson().error).toBe('Hráč s tímto jménem v týmu již existuje.');

    const rPost2 = createReqRes({ method: 'POST', body: { id: 'u-adam', name: 'Adam', photoUrl: 'https://img.test/a.png' }, token: team1Token });
    await handler(rPost2.req, rPost2.res);
    expect(rPost2.res.getJson().photoUrl).toBe('https://img.test/a.png');

    // Legacy user with inline base64 photoUrl triggers migration on GET
    await mockRedisInstance.set('user:u-leg', JSON.stringify({ id: 'u-leg', name: 'Božena', photoUrl: 'data:image/jpeg;base64,OLD' }));
    await mockRedisInstance.sadd('team:team-1:users', 'u-leg');

    const rGetAll = createReqRes({ method: 'GET', token: team1Token });
    await handler(rGetAll.req, rGetAll.res);
    expect(rGetAll.res.getStatus()).toBe(200);
    expect(rGetAll.res.getJson().map((u: any) => u.name)).toEqual(['Adam', 'Božena', 'Čenda']);
    expect(await mockRedisInstance.get('photo:u-leg')).toBe('data:image/jpeg;base64,OLD');
    expect(JSON.parse(await mockRedisInstance.get('user:u-leg')).photoUrl).toContain('/api/photos?id=u-leg');

    // Search filter normalizes diacritics
    const rSearch = createReqRes({ method: 'GET', query: { search: 'cenda' }, token: team1Token });
    await handler(rSearch.req, rSearch.res);
    expect(rSearch.res.getJson().map((u: any) => u.id)).toEqual(['u-cenda']);

    // 500 error catch path
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const smSpy = vi.spyOn(mockRedisInstance, 'smembers').mockRejectedValueOnce(new Error('Redis oops'));
    const r500 = createReqRes({ method: 'GET', token: team1Token });
    await handler(r500.req, r500.res);
    expect(r500.res.getStatus()).toBe(500);
    expect(r500.res.getJson().error).toBe('Redis oops');
    smSpy.mockRestore();
    errSpy.mockRestore();
  });
});
