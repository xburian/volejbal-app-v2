import type { IncomingMessage, ServerResponse } from 'node:http';
import { getAuthTeam } from './_utils/auth.js';
import { redis } from './_utils/redis.js';

interface ApiRequest extends IncomingMessage {
  body: any;
  query: Record<string, string | string[]>;
}

interface ApiResponse extends ServerResponse {
  status(code: number): ApiResponse;
  json(data: any): void;
}

function parseJson(val: any): any {
  if (typeof val === 'string') {
    try { return JSON.parse(val); } catch { return val; }
  }
  return val;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  try {
    const authTeam = getAuthTeam(req);
    if (!authTeam) {
      return res.status(401).json({ error: 'Neautorizováno. Přihlaste se prosím k týmu.' });
    }

    const teamId = authTeam.teamId;

    switch (req.method) {
      case 'GET':
        return await handleGet(res, teamId);
      case 'POST':
        return await handlePost(req, res, teamId);
      case 'PUT':
        return await handlePut(req, res, teamId);
      case 'DELETE':
        return await handleDelete(req, res, teamId);
      default:
        return res.status(405).json({ error: 'Method not allowed' });
    }
  } catch (error: any) {
    console.error('API /api/issues error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}

// GET /api/issues — list issues scoped to authenticated team
async function handleGet(res: ApiResponse, teamId: string) {
  let issueIds = await redis.smembers(`team:${teamId}:issues`);
  let isLegacyFallback = false;

  if (!issueIds || issueIds.length === 0) {
    issueIds = await redis.smembers('issues:all');
    isLegacyFallback = true;
  }

  if (!issueIds || issueIds.length === 0) {
    return res.status(200).json([]);
  }

  const pipeline = redis.pipeline();
  for (const id of issueIds) {
    pipeline.get(`issue:${id}`);
  }
  const results = await pipeline.exec();

  const issues = results
    .map((r: any) => (r ? parseJson(r) : null))
    .filter((issue: any) => {
      if (!issue) return false;
      // On legacy fallback, only surface unowned legacy issues or issues belonging to this team
      if (isLegacyFallback) {
        return !issue.teamId || issue.teamId === teamId;
      }
      return true;
    });

  // Sort by createdAt descending (newest first)
  issues.sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return res.status(200).json(issues);
}

// POST /api/issues — create a new issue for the team
async function handlePost(req: ApiRequest, res: ApiResponse, teamId: string) {
  const body = req.body || {};
  const { id, title, description, tag, authorId, authorName } = body;

  if (!id || !title || !tag || !authorId || !authorName) {
    return res.status(400).json({ error: 'Missing required fields: id, title, tag, authorId, authorName' });
  }

  if (typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ error: 'Invalid title' });
  }

  if (!['bug', 'feature'].includes(tag)) {
    return res.status(400).json({ error: 'Invalid tag. Must be "bug" or "feature".' });
  }

  const existing: any = await redis.get(`issue:${id}`);
  if (existing) {
    const parsed = parseJson(existing);
    if (parsed?.teamId && parsed.teamId !== teamId) {
      return res.status(409).json({ error: 'Námět s tímto ID již existuje v jiném týmu.' });
    }
  }

  const now = new Date().toISOString();
  const issue = {
    id,
    teamId,
    title: title.trim(),
    description: typeof description === 'string' ? description.trim() : '',
    tag,
    status: 'todo',
    authorId,
    authorName,
    createdAt: now,
    updatedAt: now,
  };

  await redis.set(`issue:${id}`, JSON.stringify(issue));
  await redis.sadd(`team:${teamId}:issues`, id);

  return res.status(201).json(issue);
}

// PUT /api/issues — update an issue (status, title, description)
async function handlePut(req: ApiRequest, res: ApiResponse, teamId: string) {
  const body = req.body || {};
  const { id, teamId: _teamId, ...updates } = body;

  if (!id) {
    return res.status(400).json({ error: 'Missing required field: id' });
  }

  const existing: any = await redis.get(`issue:${id}`);
  if (!existing) {
    return res.status(404).json({ error: 'Issue not found' });
  }

  const parsed = parseJson(existing);
  const isTeamIssue = await redis.sismember(`team:${teamId}:issues`, id);
  const isLegacyUnowned = !parsed.teamId && (await redis.sismember('issues:all', id));

  if (!isTeamIssue && !isLegacyUnowned) {
    return res.status(403).json({ error: 'Tento námět nepatří do vašeho týmu.' });
  }
  if (parsed.teamId && parsed.teamId !== teamId) {
    return res.status(403).json({ error: 'Tento námět nepatří do vašeho týmu.' });
  }

  if (updates.status && !['todo', 'in_progress', 'done'].includes(updates.status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  const updated = {
    ...parsed,
    ...updates,
    id, // prevent id override
    teamId,
    updatedAt: new Date().toISOString(),
  };

  await redis.set(`issue:${id}`, JSON.stringify(updated));
  if (isLegacyUnowned) {
    await redis.sadd(`team:${teamId}:issues`, id);
    await redis.srem('issues:all', id);
  }

  return res.status(200).json(updated);
}

// DELETE /api/issues?id=xxx — delete an issue
async function handleDelete(req: ApiRequest, res: ApiResponse, teamId: string) {
  const id = req.query.id as string;

  if (!id) {
    return res.status(400).json({ error: 'Missing required query param: id' });
  }

  const isTeamIssue = await redis.sismember(`team:${teamId}:issues`, id);
  const existing: any = await redis.get(`issue:${id}`);

  if (!isTeamIssue) {
    if (!existing) {
      return res.status(404).json({ error: 'Issue not found' });
    }
    const parsed = parseJson(existing);
    const isLegacyUnowned = !parsed.teamId && (await redis.sismember('issues:all', id));
    if (!isLegacyUnowned) {
      return res.status(403).json({ error: 'Tento námět nepatří do vašeho týmu.' });
    }
  }

  await redis.del(`issue:${id}`);
  await redis.srem(`team:${teamId}:issues`, id);
  await redis.srem('issues:all', id);

  return res.status(200).json({ success: true });
}
