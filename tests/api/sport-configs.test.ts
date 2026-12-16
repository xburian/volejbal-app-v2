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
}

const mockRedisInstance = new MockRedis();

vi.mock('@upstash/redis', () => ({
  Redis: class {
    get(key: string) {
      return mockRedisInstance.get(key);
    }
    set(key: string, value: any) {
      return mockRedisInstance.set(key, value);
    }
  },
}));

import handler from '../../api/sport-configs.js';

function createReqRes(method: string, body?: any, token?: string) {
  const req: any = {
    method,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body,
    query: {},
  };
  const res: any = {
    statusCode: 200,
    jsonData: null,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(data: any) {
      this.jsonData = data;
      return this;
    },
  };
  return { req, res };
}

describe('API /api/sport-configs handler', () => {
  const token = createAccessToken({ teamId: 'team-1', teamName: 'Team 1' });

  beforeEach(() => {
    mockRedisInstance.data.clear();
  });

  it('returns DEFAULT_SPORT_CONFIGS including minPlayers when nothing is stored', async () => {
    const { req, res } = createReqRes('GET', undefined, token);
    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.jsonData).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'volejbal', maxPlayers: 12, minPlayers: 6 }),
        expect.objectContaining({ type: 'tenis', maxPlayers: 4, minPlayers: 2 }),
        expect.objectContaining({ type: 'badminton', maxPlayers: 4, minPlayers: 2 }),
      ])
    );
  });

  it('normalizes legacy stored configs missing minPlayers on GET', async () => {
    await mockRedisInstance.set(
      'team:team-1:sportconfigs',
      JSON.stringify([
        { type: 'volejbal', label: 'Volejbal', maxPlayers: 10, defaultCost: 1000, defaultLocation: 'Hala', teamSize: null },
        { type: 'invalid', label: 'Invalid', maxPlayers: 10, defaultCost: 0, defaultLocation: '', teamSize: null },
      ])
    );

    const { req, res } = createReqRes('GET', undefined, token);
    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.jsonData).toHaveLength(1);
    expect(res.jsonData[0]).toMatchObject({ type: 'volejbal', maxPlayers: 10, minPlayers: 6 });
  });

  it('persists and clamps minPlayers within [1, maxPlayers] on PUT', async () => {
    const { req, res } = createReqRes(
      'PUT',
      [
        { type: 'volejbal', label: 'Volejbal', maxPlayers: 10, minPlayers: 15, defaultCost: 1000, defaultLocation: 'Hala', teamSize: null },
      ],
      token
    );
    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.jsonData[0]).toMatchObject({ type: 'volejbal', maxPlayers: 10, minPlayers: 10 });
  });

  it('rejects unauthenticated (401), unsupported method (405), and non-array PUT body (400)', async () => {
    const rUnauth = createReqRes('GET');
    await handler(rUnauth.req, rUnauth.res);
    expect(rUnauth.res.statusCode).toBe(401);
    expect(rUnauth.res.jsonData.error).toBe('Neautorizováno. Přihlaste se prosím k týmu.');

    const rMethod = createReqRes('DELETE', undefined, token);
    await handler(rMethod.req, rMethod.res);
    expect(rMethod.res.statusCode).toBe(405);
    expect(rMethod.res.jsonData.error).toBe('Method not allowed');

    const rBadPut = createReqRes('PUT', { notAnArray: true }, token);
    await handler(rBadPut.req, rBadPut.res);
    expect(rBadPut.res.statusCode).toBe(400);
    expect(rBadPut.res.jsonData.error).toBe('Body must be an array of sport configs');
  });

  it('falls back to legacy global sportconfigs key and clamps non-positive minPlayers', async () => {
    await mockRedisInstance.set(
      'sportconfigs',
      JSON.stringify([{ type: 'tenis', label: 'Tenis', maxPlayers: 4, minPlayers: 0, defaultCost: 500, defaultLocation: 'Kurt', teamSize: 2 }])
    );

    const { req, res } = createReqRes('GET', undefined, token);
    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.jsonData[0]).toMatchObject({ type: 'tenis', maxPlayers: 4, minPlayers: 2 });

    // 500 error catch path
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const getSpy = vi.spyOn(mockRedisInstance, 'get').mockRejectedValueOnce(new Error('KV down'));
    const r500 = createReqRes('GET', undefined, token);
    await handler(r500.req, r500.res);
    expect(r500.res.statusCode).toBe(500);
    expect(r500.res.jsonData.error).toBe('KV down');
    getSpy.mockRestore();
    errSpy.mockRestore();
  });
});
