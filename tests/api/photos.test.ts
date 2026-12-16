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
  }
  return { mockRedisInstance: new MockRedis() };
});

vi.mock('../../api/_utils/redis.js', () => ({
  redis: mockRedisInstance,
}));

import handler from '../../api/photos.js';

const TEAM_1 = 'team-photo-1';
const TEAM_2 = 'team-photo-2';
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
    headers: {} as Record<string, any>,
    bodyBuffer: null as Buffer | null,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(data: any) {
      res.data = data;
      return res;
    },
    writeHead(code: number, headers: Record<string, any>) {
      res.statusCode = code;
      res.headers = headers;
      return res;
    },
    end(buf: Buffer) {
      res.bodyBuffer = buf;
      return res;
    },
  };
  return res;
}

describe('API /api/photos', () => {
  beforeEach(() => {
    mockRedisInstance.data.clear();
    mockRedisInstance.sets.clear();
  });

  describe('GET /api/photos', () => {
    it('serves allowed photo with nosniff and sandbox CSP headers', async () => {
      const payload = 'data:image/png;base64,iVBORw0KGgo=';
      await mockRedisInstance.set('photo:u1', payload);

      const res = createMockRes();
      await handler(createMockReq({ method: 'GET', query: { id: 'u1' } }), res);

      expect(res.statusCode).toBe(200);
      expect(res.headers['Content-Type']).toBe('image/png');
      expect(res.headers['X-Content-Type-Options']).toBe('nosniff');
      expect(res.headers['Content-Security-Policy']).toBe("default-src 'none'; sandbox");
      expect(res.bodyBuffer).toBeInstanceOf(Buffer);
    });

    it('rejects stored SVG photo format on GET', async () => {
      await mockRedisInstance.set('photo:u-svg', 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=');

      const res = createMockRes();
      await handler(createMockReq({ method: 'GET', query: { id: 'u-svg' } }), res);

      expect(res.statusCode).toBe(500);
    });
  });

  describe('POST /api/photos', () => {
    it('rejects unauthenticated requests with 401', async () => {
      const res = createMockRes();
      await handler(
        createMockReq({ method: 'POST', body: { userId: 'u1', photoBase64: 'data:image/jpeg;base64,abc' } }),
        res
      );
      expect(res.statusCode).toBe(401);
    });

    it('rejects SVG and non-string photoBase64 payloads with 400', async () => {
      await mockRedisInstance.sadd(`team:${TEAM_1}:users`, 'u1');

      const svgRes = createMockRes();
      await handler(
        createMockReq({
          method: 'POST',
          token: token1,
          body: { userId: 'u1', photoBase64: 'data:image/svg+xml;base64,PHN2Zz4=' },
        }),
        svgRes
      );
      expect(svgRes.statusCode).toBe(400);

      const numRes = createMockRes();
      await handler(
        createMockReq({
          method: 'POST',
          token: token1,
          body: { userId: 'u1', photoBase64: 12345 },
        }),
        numRes
      );
      expect(numRes.statusCode).toBe(400);
    });

    it('rejects upload for user belonging to another team with 403', async () => {
      await mockRedisInstance.sadd(`team:${TEAM_1}:users`, 'u1');

      const res = createMockRes();
      await handler(
        createMockReq({
          method: 'POST',
          token: token2,
          body: { userId: 'u1', photoBase64: 'data:image/jpeg;base64,/9j/4AAQ' },
        }),
        res
      );
      expect(res.statusCode).toBe(403);
    });

    it('accepts jpeg, png, webp, gif for team member', async () => {
      await mockRedisInstance.sadd(`team:${TEAM_1}:users`, 'u1');
      await mockRedisInstance.set('user:u1', JSON.stringify({ id: 'u1', name: 'Alice', teamId: TEAM_1 }));

      for (const mime of ['image/jpeg', 'image/png', 'image/webp', 'image/gif']) {
        const res = createMockRes();
        await handler(
          createMockReq({
            method: 'POST',
            token: token1,
            body: { userId: 'u1', photoBase64: `data:${mime};base64,AAAA` },
          }),
          res
        );
        expect(res.statusCode).toBe(200);
        expect(res.data.photoUrl).toContain('/api/photos?id=u1');
      }
    });
  });

  describe('DELETE /api/photos', () => {
    it('rejects unauthenticated DELETE with 401', async () => {
      const res = createMockRes();
      await handler(createMockReq({ method: 'DELETE', query: { id: 'u1' } }), res);
      expect(res.statusCode).toBe(401);
    });

    it('rejects DELETE for user not in team with 403', async () => {
      await mockRedisInstance.sadd(`team:${TEAM_1}:users`, 'u1');
      await mockRedisInstance.set('photo:u1', 'data:image/jpeg;base64,AAAA');

      const res = createMockRes();
      await handler(createMockReq({ method: 'DELETE', query: { id: 'u1' }, token: token2 }), res);

      expect(res.statusCode).toBe(403);
      expect(await mockRedisInstance.get('photo:u1')).not.toBeNull();
    });

    it('deletes photo and clears photoUrl for own team member', async () => {
      await mockRedisInstance.sadd(`team:${TEAM_1}:users`, 'u1');
      await mockRedisInstance.set('photo:u1', 'data:image/jpeg;base64,AAAA');
      await mockRedisInstance.set(
        'user:u1',
        JSON.stringify({ id: 'u1', name: 'Alice', photoUrl: '/api/photos?id=u1&v=1' })
      );

      const res = createMockRes();
      await handler(createMockReq({ method: 'DELETE', query: { id: 'u1' }, token: token1 }), res);

      expect(res.statusCode).toBe(200);
      expect(await mockRedisInstance.get('photo:u1')).toBeNull();
      const updatedUser = JSON.parse(await mockRedisInstance.get('user:u1'));
      expect(updatedUser.photoUrl).toBeUndefined();
    });
  });
});
