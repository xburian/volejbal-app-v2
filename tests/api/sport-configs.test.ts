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

  it('ignores null/non-object entries and aligns maxPlayers clamp with types.ts', async () => {
    const { req, res } = createReqRes(
      'PUT',
      [
        null,
        'bad-string',
        { type: 'tenis', label: 'Tenis', maxPlayers: 1, minPlayers: 1, defaultCost: 400, defaultLocation: 'Kurt', teamSize: 1 },
      ],
      token
    );
    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.jsonData).toHaveLength(1);
    expect(res.jsonData[0]).toMatchObject({ type: 'tenis', maxPlayers: 1, minPlayers: 1 });
  });
});
