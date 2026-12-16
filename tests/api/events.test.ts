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
      smembers: (key: string) => { operations.push(() => this.smembers(key)); return pipe; },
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

describe('API /api/events handler', () => {
  let handler: any;
  const team1Token = createAccessToken({ teamId: 'team-1', teamName: 'Team 1' });
  const team2Token = createAccessToken({ teamId: 'team-2', teamName: 'Team 2' });

  beforeEach(async () => {
    vi.clearAllMocks();
    mockRedisInstance.data.clear();
    mockRedisInstance.sets.clear();

    const mod = await import('../../api/events.js');
    handler = mod.default;
  });

  it('rejects unauthenticated requests with 401', async () => {
    const { req, res } = createReqRes({ method: 'GET' });
    await handler(req, res);
    expect(res.getStatus()).toBe(401);
    expect(res.getJson().error).toMatch(/Neautorizováno/);
  });

  it('creates event with teamId and retrieves only for that team', async () => {
    const eventData = {
      title: 'Pondělní volejbal',
      date: '2026-04-06',
      time: '18:00',
      location: 'Hala 1',
      totalCost: 1000,
    };

    // Team 1 creates event
    const { req: createReq, res: createRes } = createReqRes({
      method: 'POST',
      body: eventData,
      token: team1Token,
    });
    await handler(createReq, createRes);
    expect(createRes.getStatus()).toBe(201);
    const createdRes = createRes.getJson();
    expect(createdRes.success).toBe(true);
    expect(createdRes.id).toBeDefined();

    // Team 1 lists events -> should see the event
    const { req: listReq1, res: listRes1 } = createReqRes({ method: 'GET', token: team1Token });
    await handler(listReq1, listRes1);
    expect(listRes1.getStatus()).toBe(200);
    expect(listRes1.getJson()).toHaveLength(1);
    expect(listRes1.getJson()[0].title).toBe('Pondělní volejbal');
    expect(listRes1.getJson()[0].teamId).toBe('team-1');

    // Team 2 lists events -> should see 0 events (isolation)
    const { req: listReq2, res: listRes2 } = createReqRes({ method: 'GET', token: team2Token });
    await handler(listReq2, listRes2);
    expect(listRes2.getStatus()).toBe(200);
    expect(listRes2.getJson()).toHaveLength(0);
  });

  it('updates an event within the team', async () => {
    const { req: createReq, res: createRes } = createReqRes({
      method: 'POST',
      body: { title: 'Původní název', date: '2026-04-06', time: '18:00', location: 'Hala', totalCost: 500 },
      token: team1Token,
    });
    await handler(createReq, createRes);
    const createdId = createRes.getJson().id;

    const { req: updateReq, res: updateRes } = createReqRes({
      method: 'PUT',
      body: { id: createdId, title: 'Aktualizovaný název', date: '2026-04-06', time: '18:00', location: 'Hala', totalCost: 500 },
      token: team1Token,
    });
    await handler(updateReq, updateRes);
    expect(updateRes.getStatus()).toBe(200);
    expect(updateRes.getJson()).toEqual({ success: true });

    // Verify via GET
    const { req: getReq, res: getRes } = createReqRes({ method: 'GET', token: team1Token });
    await handler(getReq, getRes);
    expect(getRes.getJson()[0].title).toBe('Aktualizovaný název');
  });

  it('deletes an event and removes from team events set', async () => {
    const { req: createReq, res: createRes } = createReqRes({
      method: 'POST',
      body: { title: 'Na smazání', date: '2026-04-06', time: '18:00', location: 'Hala', totalCost: 500 },
      token: team1Token,
    });
    await handler(createReq, createRes);
    const createdId = createRes.getJson().id;

    const { req: delReq, res: delRes } = createReqRes({
      method: 'DELETE',
      query: { id: createdId },
      token: team1Token,
    });
    await handler(delReq, delRes);
    expect(delRes.getStatus()).toBe(200);

    const teamEvents = await mockRedisInstance.smembers('team:team-1:events');
    expect(teamEvents).not.toContain(createdId);
  });

  describe('Batch Event Creation', () => {
    it('rejects empty events array with 400', async () => {
      const { req, res } = createReqRes({
        method: 'POST',
        body: { events: [] },
        token: team1Token,
      });
      await handler(req, res);
      expect(res.getStatus()).toBe(400);
      expect(res.getJson().error).toMatch(/must not be empty/);
    });

    it('rejects batch size exceeding 26 events with 400', async () => {
      const events = Array.from({ length: 27 }, (_, i) => ({
        title: `Hra ${i}`,
        date: '2026-05-01',
        time: '18:00',
        location: 'Hala',
      }));
      const { req, res } = createReqRes({
        method: 'POST',
        body: { events },
        token: team1Token,
      });
      await handler(req, res);
      expect(res.getStatus()).toBe(400);
      expect(res.getJson().error).toMatch(/exceeds maximum of 26/);
    });

    it('creates batch of events successfully and assigns teamId', async () => {
      const events = [
        { title: 'Trénink 1', date: '2026-05-01', time: '18:00', location: 'Hala', sportType: 'volejbal' },
        { title: 'Trénink 2', date: '2026-05-08', time: '18:00', location: 'Hala', sportType: 'tenis' },
      ];
      const { req, res } = createReqRes({
        method: 'POST',
        body: { events },
        token: team1Token,
      });
      await handler(req, res);
      expect(res.getStatus()).toBe(201);
      const data = res.getJson();
      expect(data.success).toBe(true);
      expect(data.count).toBe(2);
      expect(data.ids).toHaveLength(2);

      // Verify events in team
      const teamEvents = await mockRedisInstance.smembers('team:team-1:events');
      expect(teamEvents).toContain(data.ids[0]);
      expect(teamEvents).toContain(data.ids[1]);
    });
  });

  describe('Multi-Tenancy Isolation', () => {
    it('strictly isolates events per team on GET', async () => {
      // Create event in team 1
      const { req: req1, res: res1 } = createReqRes({
        method: 'POST',
        body: { title: 'Team 1 Event', date: '2026-05-01', time: '18:00', sportType: 'volejbal' },
        token: team1Token,
      });
      await handler(req1, res1);

      // Create event in team 2
      const { req: req2, res: res2 } = createReqRes({
        method: 'POST',
        body: { title: 'Team 2 Event', date: '2026-05-02', time: '19:00', sportType: 'volejbal' },
        token: team2Token,
      });
      await handler(req2, res2);

      // GET for team 1 should only return team 1's event
      const { req: getReq1, res: getRes1 } = createReqRes({ method: 'GET', token: team1Token });
      await handler(getReq1, getRes1);
      expect(getRes1.getStatus()).toBe(200);
      const events1 = getRes1.getJson();
      expect(events1.length).toBe(1);
      expect(events1[0].title).toBe('Team 1 Event');

      // GET for team 2 should only return team 2's event
      const { req: getReq2, res: getRes2 } = createReqRes({ method: 'GET', token: team2Token });
      await handler(getReq2, getRes2);
      expect(getRes2.getStatus()).toBe(200);
      const events2 = getRes2.getJson();
      expect(events2.length).toBe(1);
      expect(events2[0].title).toBe('Team 2 Event');
    });

    it('rejects updating an event belonging to another team with 403', async () => {
      // Create event in team 1
      const { req: createReq, res: createRes } = createReqRes({
        method: 'POST',
        body: { title: 'Team 1 Event', date: '2026-05-01', time: '18:00', sportType: 'volejbal' },
        token: team1Token,
      });
      await handler(createReq, createRes);
      const eventId = createRes.getJson().id;

      // Try to update with team 2's token
      const { req: updateReq, res: updateRes } = createReqRes({
        method: 'PUT',
        body: { id: eventId, title: 'Hacked Title' },
        token: team2Token,
      });
      await handler(updateReq, updateRes);
      expect(updateRes.getStatus()).toBe(403);
      expect(updateRes.getJson().error).toBe('Tato událost nepatří do vašeho týmu.');
    });

    it('correctly returns compacted event with embedded participants', async () => {
      // User in team 1
      await mockRedisInstance.set('user:u-comp', JSON.stringify({ id: 'u-comp', name: 'Compacted User' }));
      await mockRedisInstance.sadd('team:team-1:users', 'u-comp');

      // Compacted event with embedded participants and 0 live attendance keys
      const compactedEvent = {
        id: 'e-compacted',
        title: 'Compacted Event',
        date: '2026-01-01',
        time: '18:00',
        sportType: 'volejbal',
        teamId: 'team-1',
        isCompacted: true,
        participants: [{ userId: 'u-comp', name: 'Compacted User', status: 'joined', hasPaid: true }],
      };
      await mockRedisInstance.set('event:e-compacted', JSON.stringify(compactedEvent));
      await mockRedisInstance.sadd('team:team-1:events', 'e-compacted');

      const { req, res } = createReqRes({ method: 'GET', token: team1Token });
      await handler(req, res);

      expect(res.getStatus()).toBe(200);
      const events = res.getJson();
      const target = events.find((e: any) => e.id === 'e-compacted');
      expect(target).toBeDefined();
      expect(target.participants).toHaveLength(1);
      expect(target.participants[0].userId).toBe('u-comp');
      expect(target.participants[0].hasPaid).toBe(true);
    });

    it('merges live attendance records over embedded participants and invalidates stats on put', async () => {
      // Seed cached stats snapshot
      await mockRedisInstance.set('team:team-1:stats', JSON.stringify({ version: 1, cached: true }));

      // User in team 1
      await mockRedisInstance.set('user:u-delta', JSON.stringify({ id: 'u-delta', name: 'Delta User' }));
      await mockRedisInstance.sadd('team:team-1:users', 'u-delta');

      const event = {
        id: 'e-delta',
        title: 'Delta Event',
        date: '2026-01-01',
        time: '18:00',
        sportType: 'volejbal',
        teamId: 'team-1',
        participants: [{ userId: 'u-delta', name: 'Delta User', status: 'joined', hasPaid: false }],
      };
      await mockRedisInstance.set('event:e-delta', JSON.stringify(event));
      await mockRedisInstance.sadd('team:team-1:events', 'e-delta');

      // Live attendance key setting hasPaid to true
      await mockRedisInstance.set('attendance:e-delta_u-delta', JSON.stringify({
        eventId: 'e-delta',
        userId: 'u-delta',
        status: 'joined',
        hasPaid: true,
      }));
      await mockRedisInstance.sadd('attendance:event:e-delta', 'e-delta_u-delta');

      const { req: getReq, res: getRes } = createReqRes({ method: 'GET', token: team1Token });
      await handler(getReq, getRes);

      const events = getRes.getJson();
      const target = events.find((e: any) => e.id === 'e-delta');
      expect(target.participants[0].hasPaid).toBe(true); // Live record merged over false!

      // PUT should invalidate team stats
      const { req: putReq, res: putRes } = createReqRes({
        method: 'PUT',
        body: { id: 'e-delta', title: 'New Delta Title' },
        token: team1Token,
      });
      await handler(putReq, putRes);
      expect(putRes.getStatus()).toBe(200);

      // Verify cached stats was deleted
      expect(await mockRedisInstance.get('team:team-1:stats')).toBeNull();
    });

    it('rejects unsupported HTTP methods with 405 and missing DELETE id with 400', async () => {
      const r405 = createReqRes({ method: 'PATCH', token: team1Token });
      await handler(r405.req, r405.res);
      expect(r405.res.getStatus()).toBe(405);
      expect(r405.res.getJson().error).toContain('Method not allowed');

      const r400 = createReqRes({ method: 'DELETE', token: team1Token });
      await handler(r400.req, r400.res);
      expect(r400.res.getStatus()).toBe(400);
      expect(r400.res.getJson().error).toBe('Event ID is required');
    });

    it('normalizes invalid sportType, clears null keys on PUT, cascades attendance on DELETE, and handles 400/403/404/500', async () => {
      // Invalid sportType normalized to volejbal and participants stripped on single POST
      const rPost = createReqRes({
        method: 'POST',
        body: { id: 'e-norm', title: 'X', date: '2026-01-01', time: '18:00', location: 'H', totalCost: 100, sportType: 'curling', participants: [{ userId: 'u1' }] },
        token: team1Token,
      });
      await handler(rPost.req, rPost.res);
      expect(rPost.res.getStatus()).toBe(201);
      const savedSingle = JSON.parse(await mockRedisInstance.get('event:e-norm'));
      expect(savedSingle.sportType).toBe('volejbal');
      expect(savedSingle.participants).toBeUndefined();

      // Batch POST via array body & invalid sportType
      const rBatch = createReqRes({
        method: 'POST',
        body: [{ title: 'B1', sportType: 'golf' }],
        token: team1Token,
      });
      await handler(rBatch.req, rBatch.res);
      expect(rBatch.res.getStatus()).toBe(201);
      expect(rBatch.res.getJson().count).toBe(1);
      const batchId = rBatch.res.getJson().ids[0];
      expect(JSON.parse(await mockRedisInstance.get(`event:${batchId}`)).sportType).toBe('volejbal');

      // PUT validations: 400 missing id, 404 not found, 403 wrong team
      const rPut400 = createReqRes({ method: 'PUT', body: { title: 'NoId' }, token: team1Token });
      await handler(rPut400.req, rPut400.res);
      expect(rPut400.res.getStatus()).toBe(400);
      expect(rPut400.res.getJson().error).toBe('Event ID is required');

      const rPut404 = createReqRes({ method: 'PUT', body: { id: 'missing' }, token: team1Token });
      await handler(rPut404.req, rPut404.res);
      expect(rPut404.res.getStatus()).toBe(404);
      expect(rPut404.res.getJson().error).toBe('Event not found');

      const rPut403 = createReqRes({ method: 'PUT', body: { id: 'e-norm', winningTeam: 'A' }, token: team2Token });
      await handler(rPut403.req, rPut403.res);
      expect(rPut403.res.getStatus()).toBe(403);

      // PUT with winningTeam: null removes winningTeam key
      await handler(createReqRes({ method: 'PUT', body: { id: 'e-norm', winningTeam: 'A' }, token: team1Token }).req, createReqRes({ method: 'PUT', body: { id: 'e-norm', winningTeam: 'A' }, token: team1Token }).res);
      const rPutNull = createReqRes({ method: 'PUT', body: { id: 'e-norm', winningTeam: null }, token: team1Token });
      await handler(rPutNull.req, rPutNull.res);
      expect(JSON.parse(await mockRedisInstance.get('event:e-norm')).winningTeam).toBeUndefined();

      // GET with unknown user in live attendance -> 'Neznámý' and invalid stored sportType
      await mockRedisInstance.set('event:e-norm', JSON.stringify({ id: 'e-norm', sportType: 'bogus', participants: [{ userId: 'ghost', name: 'OldName', status: 'joined' }] }));
      await mockRedisInstance.set('attendance:e-norm_ghost', JSON.stringify({ eventId: 'e-norm', userId: 'ghost', status: 'joined', hasPaid: true }));
      await mockRedisInstance.sadd('attendance:event:e-norm', 'e-norm_ghost');
      await mockRedisInstance.sadd('attendance:user:ghost', 'e-norm_ghost');

      const rGet = createReqRes({ method: 'GET', token: team1Token });
      await handler(rGet.req, rGet.res);
      const normEvt = rGet.res.getJson().find((e: any) => e.id === 'e-norm');
      expect(normEvt.sportType).toBe('volejbal');
      expect(normEvt.teamId).toBe('team-1');
      expect(normEvt.participants.find((p: any) => p.userId === 'ghost')?.name).toBe('Neznámý');

      // DELETE cascades attendance:user:* and attendance:*
      const rDel = createReqRes({ method: 'DELETE', query: { id: 'e-norm' }, token: team1Token });
      await handler(rDel.req, rDel.res);
      expect(rDel.res.getStatus()).toBe(200);
      expect(await mockRedisInstance.get('attendance:e-norm_ghost')).toBeNull();
      expect(await mockRedisInstance.smembers('attendance:user:ghost')).toEqual([]);
      expect(await mockRedisInstance.smembers('attendance:event:e-norm')).toEqual([]);

      // 500 error catch path
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const smSpy = vi.spyOn(mockRedisInstance, 'smembers').mockRejectedValueOnce(new Error('Redis down'));
      const r500 = createReqRes({ method: 'GET', token: team1Token });
      await handler(r500.req, r500.res);
      expect(r500.res.getStatus()).toBe(500);
      expect(r500.res.getJson().error).toBe('Redis down');
      smSpy.mockRestore();
      errSpy.mockRestore();
    });
  });
});

