import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createAccessToken } from '../../api/_utils/auth.js';

class MockRedis {
  data = new Map<string, any>();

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
    }
    return count;
  }
}

const mockRedisInstance = new MockRedis();

vi.mock('@upstash/redis', () => ({
  Redis: class {
    get = mockRedisInstance.get.bind(mockRedisInstance);
    set = mockRedisInstance.set.bind(mockRedisInstance);
    del = mockRedisInstance.del.bind(mockRedisInstance);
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
  let headStatus = 0;
  let headHeaders: Record<string, any> = {};
  let endedBuffer: Buffer | null = null;

  const res: any = {
    status: vi.fn((code: number) => {
      statusCode = code;
      return res;
    }),
    json: vi.fn((data: any) => {
      jsonBody = data;
    }),
    writeHead: vi.fn((code: number, headers: Record<string, any>) => {
      headStatus = code;
      headHeaders = headers;
    }),
    end: vi.fn((buf: Buffer) => {
      endedBuffer = buf;
    }),
    getStatus: () => statusCode,
    getJson: () => jsonBody,
    getHeadStatus: () => headStatus,
    getHeadHeaders: () => headHeaders,
    getEndedBuffer: () => endedBuffer,
  };

  return { req, res };
}

describe('API /api/photos handler', () => {
  let handler: any;
  const team1Token = createAccessToken({ teamId: 'team-1', teamName: 'Team 1' });

  beforeEach(async () => {
    mockRedisInstance.data.clear();
    const mod = await import('../../api/photos.js');
    handler = mod.default;
  });

  it('returns 405 for unsupported HTTP methods', async () => {
    const { req, res } = createReqRes({ method: 'PUT', token: team1Token });
    await handler(req, res);
    expect(res.getStatus()).toBe(405);
  });

  describe('GET /api/photos', () => {
    it('returns 400 when id query param is missing', async () => {
      const { req, res } = createReqRes({ method: 'GET' });
      await handler(req, res);
      expect(res.getStatus()).toBe(400);
    });

    it('returns 404 when photo is not found', async () => {
      const { req, res } = createReqRes({ method: 'GET', query: { id: 'missing' } });
      await handler(req, res);
      expect(res.getStatus()).toBe(404);
    });

    it('returns 500 for malformed base64 data URL', async () => {
      await mockRedisInstance.set('photo:u1', 'not-a-data-url');
      const { req, res } = createReqRes({ method: 'GET', query: { id: 'u1' } });
      await handler(req, res);
      expect(res.getStatus()).toBe(500);
    });

    it('serves decoded image buffer with immutable cache headers', async () => {
      const base64 = Buffer.from('hello-image').toString('base64');
      await mockRedisInstance.set('photo:u1', `data:image/jpeg;base64,${base64}`);

      const { req, res } = createReqRes({ method: 'GET', query: { id: 'u1' } });
      await handler(req, res);

      expect(res.getHeadStatus()).toBe(200);
      expect(res.getHeadHeaders()).toMatchObject({
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'public, max-age=31536000, immutable',
      });
      expect(res.getEndedBuffer()?.toString()).toBe('hello-image');
    });
  });

  describe('POST /api/photos', () => {
    it('returns 401 when unauthenticated', async () => {
      const { req, res } = createReqRes({ method: 'POST', body: { userId: 'u1', photoBase64: 'data:image/png;base64,AA==' } });
      await handler(req, res);
      expect(res.getStatus()).toBe(401);
    });

    it('returns 400 when userId or photoBase64 is missing', async () => {
      const { req, res } = createReqRes({ method: 'POST', token: team1Token, body: { userId: 'u1' } });
      await handler(req, res);
      expect(res.getStatus()).toBe(400);
    });

    it('rejects oversized base64 payload (>150 KB)', async () => {
      const huge = 'data:image/jpeg;base64,' + 'A'.repeat(150 * 1024 + 1);
      const { req, res } = createReqRes({
        method: 'POST',
        token: team1Token,
        body: { userId: 'u1', photoBase64: huge },
      });
      await handler(req, res);
      expect(res.getStatus()).toBe(400);
      expect(res.getJson().error).toContain('150 KB');
    });

    it('stores photo and updates existing user photoUrl', async () => {
      await mockRedisInstance.set('user:u1', JSON.stringify({ id: 'u1', name: 'Jan' }));
      const dataUrl = 'data:image/png;base64,iVBORw0KGgo=';

      const { req, res } = createReqRes({
        method: 'POST',
        token: team1Token,
        body: { userId: 'u1', photoBase64: dataUrl },
      });
      await handler(req, res);

      expect(res.getStatus()).toBe(200);
      const { photoUrl } = res.getJson();
      expect(photoUrl).toMatch(/^\/api\/photos\?id=u1&v=\d+$/);
      expect(await mockRedisInstance.get('photo:u1')).toBe(dataUrl);

      const savedUser = JSON.parse(await mockRedisInstance.get('user:u1'));
      expect(savedUser.photoUrl).toBe(photoUrl);
    });
  });

  describe('DELETE /api/photos', () => {
    it('returns 401 when unauthenticated and 400 when id is missing', async () => {
      const unauth = createReqRes({ method: 'DELETE', query: { id: 'u1' } });
      await handler(unauth.req, unauth.res);
      expect(unauth.res.getStatus()).toBe(401);

      const missingId = createReqRes({ method: 'DELETE', token: team1Token });
      await handler(missingId.req, missingId.res);
      expect(missingId.res.getStatus()).toBe(400);
    });

    it('deletes photo and clears user photoUrl', async () => {
      await mockRedisInstance.set('photo:u1', 'data:image/png;base64,AA==');
      await mockRedisInstance.set('user:u1', JSON.stringify({ id: 'u1', name: 'Jan', photoUrl: '/api/photos?id=u1&v=1' }));

      const { req, res } = createReqRes({ method: 'DELETE', token: team1Token, query: { id: 'u1' } });
      await handler(req, res);

      expect(res.getStatus()).toBe(200);
      expect(res.getJson()).toEqual({ success: true });
      expect(await mockRedisInstance.get('photo:u1')).toBeNull();
      const savedUser = JSON.parse(await mockRedisInstance.get('user:u1'));
      expect(savedUser.photoUrl).toBeUndefined();
    });
  });
});
