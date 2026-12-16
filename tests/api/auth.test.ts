import { describe, it, expect, vi, beforeEach } from 'vitest';
import { hashPassword, createAccessToken } from '../../api/_utils/auth.js';

// In-memory Redis simulation
class MockRedis {
  data = new Map<string, any>();
  sets = new Map<string, Set<string>>();
  ttls = new Map<string, number>();

  async get(key: string) {
    return this.data.get(key) ?? null;
  }
  async set(key: string, value: any, options?: { ex?: number }) {
    this.data.set(key, value);
    if (options?.ex) this.ttls.set(key, options.ex);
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
  async incr(key: string) {
    const val = (Number(this.data.get(key)) || 0) + 1;
    this.data.set(key, val);
    return val;
  }
  async expire(key: string, seconds: number) {
    this.ttls.set(key, seconds);
    return 1;
  }
  async ttl(key: string) {
    return this.ttls.get(key) ?? -1;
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
      incr = mockRedisInstance.incr.bind(mockRedisInstance);
      expire = mockRedisInstance.expire.bind(mockRedisInstance);
      ttl = mockRedisInstance.ttl.bind(mockRedisInstance);
      sadd = mockRedisInstance.sadd.bind(mockRedisInstance);
      srem = mockRedisInstance.srem.bind(mockRedisInstance);
      smembers = (...args: [string]) => mockRedisInstance.smembers(...args);
      scard = mockRedisInstance.scard.bind(mockRedisInstance);
      pipeline = mockRedisInstance.pipeline.bind(mockRedisInstance);
    },
  };
});

// Helper to create mock request and response
function createReqRes(options: {
  method?: string;
  body?: any;
  headers?: Record<string, string>;
}) {
  const req: any = {
    method: options.method || 'POST',
    body: options.body || {},
    headers: options.headers || {},
    query: {},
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

describe('API /api/auth handler', () => {
  let handler: any;

  beforeEach(async () => {
    vi.clearAllMocks();
    mockRedisInstance.data.clear();
    mockRedisInstance.sets.clear();
    mockRedisInstance.ttls.clear();

    const mod = await import('../../api/auth.js');
    handler = mod.default;

    // Seed a test team in mock Redis
    const testTeam = {
      id: 'team-nahravame-si',
      name: 'nahravame-si',
      passwordHash: hashPassword('1234'),
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    await mockRedisInstance.set('team:team-nahravame-si', JSON.stringify(testTeam));
    await mockRedisInstance.sadd('teams:all', 'team-nahravame-si');
  });

  describe('HTTP Method and Action Validation', () => {
    it('rejects unsupported HTTP methods with 405', async () => {
      const { req, res } = createReqRes({ method: 'PUT' });
      await handler(req, res);
      expect(res.getStatus()).toBe(405);
      expect(res.getJson()).toEqual({ error: 'Method not allowed' });
    });

    it('rejects unknown action with 400', async () => {
      const { req, res } = createReqRes({ body: { action: 'unknown-action' } });
      await handler(req, res);
      expect(res.getStatus()).toBe(400);
      expect(res.getJson()).toEqual({ error: 'Neznámá akce (action)' });
    });
  });

  describe('action: login', () => {
    it('rejects missing teamId or password with 400', async () => {
      const { req, res } = createReqRes({ body: { action: 'login', teamId: '' } });
      await handler(req, res);
      expect(res.getStatus()).toBe(400);
      expect(res.getJson().error).toMatch(/Vyberte tým a zadejte heslo/);
    });

    it('rejects nonexistent team with 401', async () => {
      const { req, res } = createReqRes({
        body: { action: 'login', teamId: 'nonexistent-team', password: '1234' },
      });
      await handler(req, res);
      expect(res.getStatus()).toBe(401);
      expect(res.getJson().error).toMatch(/Tým nebyl nalezen/);
    });

    it('rejects incorrect password with 401', async () => {
      const { req, res } = createReqRes({
        body: { action: 'login', teamId: 'team-nahravame-si', password: 'wrong-password' },
      });
      await handler(req, res);
      expect(res.getStatus()).toBe(401);
      expect(res.getJson().error).toMatch(/Nesprávné heslo týmu/);
    });

    it('logs in successfully with valid credentials', async () => {
      const { req, res } = createReqRes({
        body: { action: 'login', teamId: 'team-nahravame-si', password: '1234' },
      });
      await handler(req, res);
      expect(res.getStatus()).toBe(200);

      const body = res.getJson();
      expect(body.accessToken).toBeDefined();
      expect(body.refreshToken).toBeDefined();
      expect(body.team).toBeDefined();
      expect(body.team.name).toBe('nahravame-si');
      expect(body.team.passwordHash).toBeUndefined(); // Sensitive data omitted

      // Verify refresh token was stored in Redis
      const sessionRaw = await mockRedisInstance.get(`refreshtoken:${body.refreshToken}`);
      expect(sessionRaw).not.toBeNull();
      const session = JSON.parse(sessionRaw);
      expect(session.teamId).toBe('team-nahravame-si');
    });

    it('logs in successfully with teamId alias nahravame-si and teamName', async () => {
      // 1. Using teamId: 'nahravame-si'
      const { req: req1, res: res1 } = createReqRes({
        body: { action: 'login', teamId: 'nahravame-si', password: '1234' },
      });
      await handler(req1, res1);
      expect(res1.getStatus()).toBe(200);
      expect(res1.getJson().team.id).toBe('team-nahravame-si');

      // 2. Using teamName: 'nahravame-si'
      const { req: req2, res: res2 } = createReqRes({
        body: { action: 'login', teamName: 'nahravame-si', password: '1234' },
      });
      await handler(req2, res2);
      expect(res2.getStatus()).toBe(200);
      expect(res2.getJson().team.id).toBe('team-nahravame-si');
    });

    it('auto-seeds default team if not already in Redis on login', async () => {
      // Clear Redis completely
      mockRedisInstance.data.clear();
      mockRedisInstance.sets.clear();

      const { req, res } = createReqRes({
        body: { action: 'login', teamId: 'nahravame-si', password: '1234' },
      });
      await handler(req, res);
      expect(res.getStatus()).toBe(200);
      expect(res.getJson().team.id).toBe('team-nahravame-si');
      expect(res.getJson().team.name).toBe('nahravame-si');
    });

    it('enforces rate limit after exceeding max attempts', async () => {
      for (let i = 0; i < 10; i++) {
        const { req, res } = createReqRes({
          body: { action: 'login', teamId: 'team-nahravame-si', password: 'wrong' },
          headers: { 'x-forwarded-for': '1.2.3.4' },
        });
        await handler(req, res);
        expect(res.getStatus()).toBe(401);
      }

      // 11th attempt should be blocked with 429
      const { req, res } = createReqRes({
        body: { action: 'login', teamId: 'team-nahravame-si', password: '1234' },
        headers: { 'x-forwarded-for': '1.2.3.4' },
      });
      await handler(req, res);
      expect(res.getStatus()).toBe(429);
      expect(res.getJson().error).toMatch(/Příliš mnoho pokusů o přihlášení/);
    });
  });

  describe('action: refresh', () => {
    it('rejects missing refreshToken with 400', async () => {
      const { req, res } = createReqRes({ body: { action: 'refresh' } });
      await handler(req, res);
      expect(res.getStatus()).toBe(400);
      expect(res.getJson().error).toMatch(/Chybí refresh token/);
    });

    it('rejects invalid or expired refreshToken with 401', async () => {
      const { req, res } = createReqRes({
        body: { action: 'refresh', refreshToken: 'invalid-token' },
      });
      await handler(req, res);
      expect(res.getStatus()).toBe(401);
      expect(res.getJson().error).toMatch(/Neplatný nebo vypršený refresh token/);
    });

    it('refreshes token successfully with active session', async () => {
      const refreshToken = 'valid-refresh-token-123';
      const session = {
        teamId: 'team-nahravame-si',
        createdAt: new Date().toISOString(),
      };
      await mockRedisInstance.set(`refreshtoken:${refreshToken}`, JSON.stringify(session));

      const { req, res } = createReqRes({
        body: { action: 'refresh', refreshToken },
      });
      await handler(req, res);
      expect(res.getStatus()).toBe(200);

      const body = res.getJson();
      expect(body.accessToken).toBeDefined();
      expect(body.refreshToken).toBe(refreshToken);
    });
  });

  describe('action: logout', () => {
    it('deletes session from Redis and succeeds', async () => {
      const refreshToken = 'logout-refresh-token';
      await mockRedisInstance.set(`refreshtoken:${refreshToken}`, JSON.stringify({ teamId: 'team-nahravame-si' }));
      await mockRedisInstance.sadd('team:team-nahravame-si:refresh_tokens', refreshToken);

      const { req, res } = createReqRes({
        body: { action: 'logout', refreshToken },
      });
      await handler(req, res);
      expect(res.getStatus()).toBe(200);
      expect(res.getJson()).toEqual({ success: true });

      const session = await mockRedisInstance.get(`refreshtoken:${refreshToken}`);
      expect(session).toBeNull();
    });
  });

  describe('action: change-password', () => {
    it('rejects unauthorized request with 401', async () => {
      const { req, res } = createReqRes({
        body: { action: 'change-password', oldPassword: '1234', newPassword: 'new-pass-5678' },
      });
      await handler(req, res);
      expect(res.getStatus()).toBe(401);
      expect(res.getJson().error).toMatch(/Neautorizováno/);
    });

    it('rejects short new password with 400', async () => {
      const validToken = createAccessToken({ teamId: 'team-nahravame-si', teamName: 'nahravame-si' });
      const { req, res } = createReqRes({
        body: { action: 'change-password', oldPassword: '1234', newPassword: 'ab' },
        headers: { authorization: `Bearer ${validToken}` },
      });
      await handler(req, res);
      expect(res.getStatus()).toBe(400);
      expect(res.getJson().error).toMatch(/Nové heslo musí mít alespoň 3 znaky/);
    });

    it('rejects incorrect old password with 401', async () => {
      const validToken = createAccessToken({ teamId: 'team-nahravame-si', teamName: 'nahravame-si' });
      const { req, res } = createReqRes({
        body: { action: 'change-password', oldPassword: 'wrong-old-password', newPassword: 'new-pass-5678' },
        headers: { authorization: `Bearer ${validToken}` },
      });
      await handler(req, res);
      expect(res.getStatus()).toBe(401);
      expect(res.getJson().error).toMatch(/Stávající heslo není správné/);
    });

    it('successfully changes team password and updates hash in Redis', async () => {
      const validToken = createAccessToken({ teamId: 'team-nahravame-si', teamName: 'nahravame-si' });
      const { req, res } = createReqRes({
        body: { action: 'change-password', oldPassword: '1234', newPassword: 'super-secret-new-pass' },
        headers: { authorization: `Bearer ${validToken}` },
      });
      await handler(req, res);
      expect(res.getStatus()).toBe(200);

      const body = res.getJson();
      expect(body.success).toBe(true);
      expect(body.accessToken).toBeDefined();
      expect(body.refreshToken).toBeDefined();

      // Verify that Redis was updated with the new password hash
      const updatedTeamRaw = await mockRedisInstance.get('team:team-nahravame-si');
      const updatedTeam = JSON.parse(updatedTeamRaw);
      expect(updatedTeam.passwordHash).not.toBe(hashPassword('1234'));
    });

    it('revokes prior refresh tokens on password change and validates missing passwords / missing team', async () => {
      const validToken = createAccessToken({ teamId: 'team-nahravame-si', teamName: 'nahravame-si' });
      // Seed default team & existing old refresh token
      await handler(createReqRes({ method: 'GET' }).req, createReqRes({ method: 'GET' }).res);
      await mockRedisInstance.set('refreshtoken:old-rt', JSON.stringify({ teamId: 'team-nahravame-si' }));
      await mockRedisInstance.sadd('team:team-nahravame-si:refresh_tokens', 'old-rt');

      const rMissing = createReqRes({
        body: { action: 'change-password', oldPassword: '1234' },
        headers: { authorization: `Bearer ${validToken}` },
      });
      await handler(rMissing.req, rMissing.res);
      expect(rMissing.res.getStatus()).toBe(400);
      expect(rMissing.res.getJson().error).toBe('Zadejte stávající i nové heslo.');

      const rChange = createReqRes({
        body: { action: 'change-password', oldPassword: '1234', newPassword: 'new-pass-ok' },
        headers: { authorization: `Bearer ${validToken}` },
      });
      await handler(rChange.req, rChange.res);
      expect(rChange.res.getStatus()).toBe(200);
      expect(await mockRedisInstance.get('refreshtoken:old-rt')).toBeNull();
      const activeTokens = await mockRedisInstance.smembers('team:team-nahravame-si:refresh_tokens');
      expect(activeTokens).toEqual([rChange.res.getJson().refreshToken]);

      const ghostToken = createAccessToken({ teamId: 'team-ghost', teamName: 'Ghost' });
      const r404 = createReqRes({
        body: { action: 'change-password', oldPassword: '1234', newPassword: 'new-pass-ok' },
        headers: { authorization: `Bearer ${ghostToken}` },
      });
      await handler(r404.req, r404.res);
      expect(r404.res.getStatus()).toBe(404);
      expect(r404.res.getJson().error).toBe('Tým nebyl nalezen.');
    });
  });

  describe('routing, validation, rate limit, string body, and error paths', () => {
    it('rejects unsupported HTTP methods, unknown actions, empty GET teams, and handles string/invalid JSON bodies', async () => {
      const r405 = createReqRes({ method: 'DELETE' });
      await handler(r405.req, r405.res);
      expect(r405.res.getStatus()).toBe(405);
      expect(r405.res.getJson().error).toBe('Method not allowed');

      const rUnknown = createReqRes({ body: { action: 'mystery' } });
      await handler(rUnknown.req, rUnknown.res);
      expect(rUnknown.res.getStatus()).toBe(400);
      expect(rUnknown.res.getJson().error).toBe('Neznámá akce (action)');

      const rMalformed = createReqRes({ body: '{bad-json' });
      await handler(rMalformed.req, rMalformed.res);
      expect(rMalformed.res.getStatus()).toBe(400);

      // Stringified JSON body works cleanly
      const rString = createReqRes({
        body: JSON.stringify({ action: 'create-team', name: 'Řetězec', password: 'abc' }),
      });
      await handler(rString.req, rString.res);
      expect(rString.res.getStatus()).toBe(201);
      expect(rString.res.getJson().team.name).toBe('Řetězec');
    });

    it('validates create-team name and password lengths', async () => {
      const rNoName = createReqRes({ body: { action: 'create-team', name: ' ', password: '123' } });
      await handler(rNoName.req, rNoName.res);
      expect(rNoName.res.getStatus()).toBe(400);
      expect(rNoName.res.getJson().error).toBe('Název týmu je povinný.');

      const rShortName = createReqRes({ body: { action: 'create-team', name: 'A', password: '123' } });
      await handler(rShortName.req, rShortName.res);
      expect(rShortName.res.getStatus()).toBe(400);
      expect(rShortName.res.getJson().error).toBe('Název týmu musí mít alespoň 2 znaky.');

      const rShortPw = createReqRes({ body: { action: 'create-team', name: 'Valid Team', password: '12' } });
      await handler(rShortPw.req, rShortPw.res);
      expect(rShortPw.res.getStatus()).toBe(400);
      expect(rShortPw.res.getJson().error).toBe('Heslo týmu musí mít alespoň 3 znaky.');
    });

    it('supports login by case-insensitive teamName, handles missing creds, unknown team, rate limit 429, refresh edge cases, and 500 catch', async () => {
      // Create team first
      const rCreate = createReqRes({
        body: { action: 'create-team', name: 'Brno Stars', password: 'secret' },
      });
      await handler(rCreate.req, rCreate.res);
      expect(rCreate.res.getStatus()).toBe(201);

      // Login using teamName in different case
      const rLoginName = createReqRes({
        body: { action: 'login', teamName: 'brno stars', password: 'secret' },
        headers: { 'x-forwarded-for': '10.0.0.1' },
      });
      await handler(rLoginName.req, rLoginName.res);
      expect(rLoginName.res.getStatus()).toBe(200);
      expect(rLoginName.res.getJson().team.name).toBe('Brno Stars');

      // Missing creds
      const rMissing = createReqRes({
        body: { action: 'login', teamId: 'x' },
        headers: { 'x-forwarded-for': '10.0.0.2' },
      });
      await handler(rMissing.req, rMissing.res);
      expect(rMissing.res.getStatus()).toBe(400);

      // Unknown team
      const rUnknownTeam = createReqRes({
        body: { action: 'login', teamName: 'Nonexistent', password: 'secret' },
        headers: { 'x-forwarded-for': '10.0.0.3' },
      });
      await handler(rUnknownTeam.req, rUnknownTeam.res);
      expect(rUnknownTeam.res.getStatus()).toBe(401);

      // Rate limit after 10 login attempts from same IP
      for (let i = 0; i < 10; i++) {
        await handler(
          createReqRes({ body: { action: 'login', teamId: 'x', password: 'y' }, headers: { 'x-forwarded-for': '9.9.9.9' } }).req,
          createReqRes({ body: { action: 'login', teamId: 'x', password: 'y' }, headers: { 'x-forwarded-for': '9.9.9.9' } }).res
        );
      }
      const r429 = createReqRes({
        body: { action: 'login', teamId: 'x', password: 'y' },
        headers: { 'x-forwarded-for': '9.9.9.9' },
      });
      await handler(r429.req, r429.res);
      expect(r429.res.getStatus()).toBe(429);

      // Refresh validation: missing token & orphaned teamId
      const rRefMissing = createReqRes({ body: { action: 'refresh' } });
      await handler(rRefMissing.req, rRefMissing.res);
      expect(rRefMissing.res.getStatus()).toBe(400);
      expect(rRefMissing.res.getJson().error).toBe('Chybí refresh token.');

      await mockRedisInstance.set('refreshtoken:orphan-rt', JSON.stringify({ teamId: 'deleted-team' }));
      const rRefOrphan = createReqRes({ body: { action: 'refresh', refreshToken: 'orphan-rt' } });
      await handler(rRefOrphan.req, rRefOrphan.res);
      expect(rRefOrphan.res.getStatus()).toBe(401);
      expect(rRefOrphan.res.getJson().error).toBe('Tým již neexistuje.');

      // 500 error catch path
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const smSpy = vi.spyOn(mockRedisInstance, 'smembers').mockRejectedValueOnce(new Error('Redis burst'));
      const r500 = createReqRes({ method: 'GET' });
      await handler(r500.req, r500.res);
      expect(r500.res.getStatus()).toBe(500);
      expect(r500.res.getJson().error).toBe('Redis burst');
      smSpy.mockRestore();
      errSpy.mockRestore();
    });
  });
});
