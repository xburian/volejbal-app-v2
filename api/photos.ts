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

export default async function handler(req: ApiRequest, res: ApiResponse) {
  try {
    switch (req.method) {
      case 'GET':
        // GET remains public so that <img> tags without custom auth headers can display photos
        return await handleGet(req, res);
      case 'POST':
        return await handlePost(req, res);
      case 'DELETE':
        return await handleDelete(req, res);
      default:
        return res.status(405).json({ error: 'Method not allowed' });
    }
  } catch (error: any) {
    console.error('API /api/photos error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}

const ALLOWED_PHOTO_MIME_RE = /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/;

// GET /api/photos?id=userId — serve photo as raw image (public for <img>)
async function handleGet(req: ApiRequest, res: ApiResponse) {
  const id = req.query.id as string;
  if (!id) {
    return res.status(400).json({ error: 'User ID is required' });
  }

  const photoData: string | null = await redis.get(`photo:${id}`);
  if (!photoData || typeof photoData !== 'string') {
    return res.status(404).json({ error: 'Photo not found' });
  }

  // photoData is a base64 data URL like "data:image/jpeg;base64,/9j/4AAQ..."
  const match = photoData.match(ALLOWED_PHOTO_MIME_RE);
  if (!match) {
    return res.status(500).json({ error: 'Invalid photo data format' });
  }

  const contentType = match[1];
  const base64Data = match[2];
  const buffer = Buffer.from(base64Data, 'base64');

  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': buffer.length,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  });
  res.end(buffer);
}

// POST /api/photos — store photo { userId, photoBase64 } (protected)
async function handlePost(req: ApiRequest, res: ApiResponse) {
  const authTeam = getAuthTeam(req);
  if (!authTeam) {
    return res.status(401).json({ error: 'Neautorizováno. Přihlaste se prosím k týmu.' });
  }

  const body = req.body || {};
  const { userId, photoBase64 } = body;

  if (!userId || typeof userId !== 'string' || !photoBase64 || typeof photoBase64 !== 'string') {
    return res.status(400).json({ error: 'userId and string photoBase64 are required' });
  }

  if (!ALLOWED_PHOTO_MIME_RE.test(photoBase64)) {
    return res.status(400).json({
      error: 'Nepodporovaný formát obrázku. Povoleny jsou pouze JPEG, PNG, WebP a GIF.',
    });
  }

  // Guardrail: reject oversized base64 payloads (>150 KB)
  if (photoBase64.length > 150 * 1024) {
    return res.status(400).json({
      error: 'Fotografie je příliš velká (> 150 KB). Obrázek musí být před odesláním optimalizován.',
    });
  }

  const isMember = await redis.sismember(`team:${authTeam.teamId}:users`, userId);
  if (!isMember) {
    return res.status(403).json({ error: 'Tento uživatel nepatří do vašeho týmu.' });
  }

  // Store photo in its own Redis key
  await redis.set(`photo:${userId}`, photoBase64);

  // Build a cache-busted URL
  const photoUrl = `/api/photos?id=${userId}&v=${Date.now()}`;

  // Also update the user's photoUrl field to the lightweight URL
  const existing: any = await redis.get(`user:${userId}`);
  if (existing) {
    const parsed = typeof existing === 'string' ? JSON.parse(existing) : existing;
    parsed.photoUrl = photoUrl;
    await redis.set(`user:${userId}`, JSON.stringify(parsed));
  }

  return res.status(200).json({ photoUrl });
}

// DELETE /api/photos?id=userId — remove photo (protected)
async function handleDelete(req: ApiRequest, res: ApiResponse) {
  const authTeam = getAuthTeam(req);
  if (!authTeam) {
    return res.status(401).json({ error: 'Neautorizováno. Přihlaste se prosím k týmu.' });
  }

  const id = req.query.id as string;
  if (!id) {
    return res.status(400).json({ error: 'User ID is required' });
  }

  const isMember = await redis.sismember(`team:${authTeam.teamId}:users`, id);
  if (!isMember) {
    return res.status(403).json({ error: 'Tento uživatel nepatří do vašeho týmu.' });
  }

  await redis.del(`photo:${id}`);

  // Also clear photoUrl from user object
  const existing: any = await redis.get(`user:${id}`);
  if (existing) {
    const parsed = typeof existing === 'string' ? JSON.parse(existing) : existing;
    delete parsed.photoUrl;
    await redis.set(`user:${id}`, JSON.stringify(parsed));
  }

  return res.status(200).json({ success: true });
}
