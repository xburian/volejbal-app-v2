import { describe, it, expect, vi, beforeEach } from 'vitest';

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
    del = mockRedisInstance.del.bind(mockRedisInstance);
    sadd = mockRedisInstance.sadd.bind(mockRedisInstance);
    srem = mockRedisInstance.srem.bind(mockRedisInstance);
    smembers = mockRedisInstance.smembers.bind(mockRedisInstance);
    pipeline = mockRedisInstance.pipeline.bind(mockRedisInstance);
  },
}));

function createReqRes(options: {
  method?: string;
  body?: any;
  query?: Record<string, string>;
}) {
  const req: any = {
    method: options.method || 'GET',
    body: options.body || {},
    headers: {},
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

describe('API /api/issues handler', () => {
  let handler: any;

  beforeEach(async () => {
    mockRedisInstance.data.clear();
    mockRedisInstance.sets.clear();
    const mod = await import('../../api/issues.js');
    handler = mod.default;
  });

  it('returns 405 for unsupported HTTP methods', async () => {
    const { req, res } = createReqRes({ method: 'PATCH' });
    await handler(req, res);
    expect(res.getStatus()).toBe(405);
  });

  describe('GET /api/issues', () => {
    it('returns empty array when no issues exist', async () => {
      const { req, res } = createReqRes({ method: 'GET' });
      await handler(req, res);
      expect(res.getStatus()).toBe(200);
      expect(res.getJson()).toEqual([]);
    });

    it('returns issues sorted newest first and skips null entries', async () => {
      await mockRedisInstance.sadd('issues:all', 'i1', 'i2', 'i-missing');
      await mockRedisInstance.set('issue:i1', JSON.stringify({ id: 'i1', title: 'Older', createdAt: '2026-01-01T10:00:00Z' }));
      await mockRedisInstance.set('issue:i2', JSON.stringify({ id: 'i2', title: 'Newer', createdAt: '2026-02-01T10:00:00Z' }));

      const { req, res } = createReqRes({ method: 'GET' });
      await handler(req, res);

      expect(res.getStatus()).toBe(200);
      const data = res.getJson();
      expect(data.map((i: any) => i.id)).toEqual(['i2', 'i1']);
    });
  });

  describe('POST /api/issues', () => {
    it('returns 400 when required fields are missing or tag is invalid', async () => {
      const r1 = createReqRes({ method: 'POST', body: { id: 'i1', title: 'Bug' } });
      await handler(r1.req, r1.res);
      expect(r1.res.getStatus()).toBe(400);

      const r2 = createReqRes({
        method: 'POST',
        body: { id: 'i1', title: 'Bug', tag: 'invalid', authorId: 'u1', authorName: 'Jan' },
      });
      await handler(r2.req, r2.res);
      expect(r2.res.getStatus()).toBe(400);
    });

    it('creates a new issue with status todo and trimmed title/description', async () => {
      const { req, res } = createReqRes({
        method: 'POST',
        body: {
          id: 'i1',
          title: '  Chyba při přihlášení  ',
          description: '  Detail chyby  ',
          tag: 'bug',
          authorId: 'u1',
          authorName: 'Jan',
        },
      });
      await handler(req, res);

      expect(res.getStatus()).toBe(201);
      const created = res.getJson();
      expect(created).toMatchObject({
        id: 'i1',
        title: 'Chyba při přihlášení',
        description: 'Detail chyby',
        tag: 'bug',
        status: 'todo',
        authorId: 'u1',
        authorName: 'Jan',
      });
      expect(created.createdAt).toBeDefined();
      expect(await mockRedisInstance.smembers('issues:all')).toEqual(['i1']);
    });
  });

  describe('PUT /api/issues', () => {
    it('returns 400 for missing id or invalid status and 404 for unknown issue', async () => {
      const r1 = createReqRes({ method: 'PUT', body: { status: 'done' } });
      await handler(r1.req, r1.res);
      expect(r1.res.getStatus()).toBe(400);

      const r2 = createReqRes({ method: 'PUT', body: { id: 'missing', status: 'done' } });
      await handler(r2.req, r2.res);
      expect(r2.res.getStatus()).toBe(404);

      await mockRedisInstance.set('issue:i1', JSON.stringify({ id: 'i1', title: 'X', status: 'todo' }));
      const r3 = createReqRes({ method: 'PUT', body: { id: 'i1', status: 'bogus' } });
      await handler(r3.req, r3.res);
      expect(r3.res.getStatus()).toBe(400);
    });

    it('updates issue status and fields while preserving id', async () => {
      await mockRedisInstance.set('issue:i1', JSON.stringify({ id: 'i1', title: 'Old', status: 'todo', createdAt: '2026-01-01T00:00:00Z' }));

      const { req, res } = createReqRes({
        method: 'PUT',
        body: { id: 'i1', status: 'in_progress', title: 'Updated' },
      });
      await handler(req, res);

      expect(res.getStatus()).toBe(200);
      expect(res.getJson()).toMatchObject({
        id: 'i1',
        status: 'in_progress',
        title: 'Updated',
      });
    });
  });

  describe('DELETE /api/issues', () => {
    it('returns 400 when id query param is missing', async () => {
      const { req, res } = createReqRes({ method: 'DELETE' });
      await handler(req, res);
      expect(res.getStatus()).toBe(400);
    });

    it('deletes issue and removes it from issues:all', async () => {
      await mockRedisInstance.set('issue:i1', JSON.stringify({ id: 'i1' }));
      await mockRedisInstance.sadd('issues:all', 'i1');

      const { req, res } = createReqRes({ method: 'DELETE', query: { id: 'i1' } });
      await handler(req, res);

      expect(res.getStatus()).toBe(200);
      expect(res.getJson()).toEqual({ success: true });
      expect(await mockRedisInstance.get('issue:i1')).toBeNull();
      expect(await mockRedisInstance.smembers('issues:all')).toEqual([]);
    });
  });
});
