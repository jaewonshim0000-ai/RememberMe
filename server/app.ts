import { createHash, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import Anthropic from '@anthropic-ai/sdk';
import { BadRequest, chatReply, moodNote, trendSummary, type ClaudeClient } from './claude.ts';

/**
 * The Have a chat server: holds the Claude API key so the app never does.
 * It stores and logs no conversation content.
 */

export const DEFAULT_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:4173',
  // The same app opened at 127.0.0.1 is a different origin to the browser.
  'http://127.0.0.1:5173',
  'http://127.0.0.1:4173',
  'https://localhost', // the Android app (Capacitor)
  'capacitor://localhost',
];

export const MAX_BODY_BYTES = 64 * 1024;

export interface ServerOptions {
  /** Null when no ANTHROPIC_API_KEY is set: /api/health then reports ready: false. */
  client: ClaudeClient | null;
  /** Required on every request when set. Empty means no code (the server then listens on this computer only). */
  accessCode: string;
  allowedOrigins: string[];
  rateLimitPerMinute?: number;
  now?: () => number;
  log?: (line: string) => void;
}

class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function digest(s: string): Buffer {
  return createHash('sha256').update(s).digest();
}

function codeMatches(given: string | string[] | undefined, expected: string): boolean {
  if (!expected) return true;
  if (typeof given !== 'string') return false;
  return timingSafeEqual(digest(given), digest(expected));
}

function readBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    let failed = false;
    req.on('data', (chunk: Buffer) => {
      if (failed) return;
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        failed = true;
        reject(new HttpError(413, 'Too large'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (failed) return;
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || 'null'));
      } catch {
        reject(new HttpError(400, 'Not JSON'));
      }
    });
    req.on('error', reject);
  });
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

export function createHandler(opts: ServerOptions) {
  const now = opts.now ?? Date.now;
  const log = opts.log ?? ((line: string) => console.log(line));
  const limit = opts.rateLimitPerMinute ?? 30;
  const hits = new Map<string, number[]>();
  const anyOrigin = opts.allowedOrigins.includes('*');

  const limited = (ip: string): boolean => {
    const t = now();
    const recent = (hits.get(ip) ?? []).filter((h) => t - h < 60_000);
    recent.push(t);
    hits.set(ip, recent);
    if (hits.size > 10_000) hits.clear();
    return recent.length > limit;
  };

  return async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const origin = req.headers.origin;
    if (origin) {
      if (!anyOrigin && !opts.allowedOrigins.includes(origin)) {
        send(res, 403, { error: 'origin' });
        return;
      }
      res.setHeader('access-control-allow-origin', origin);
      res.setHeader('vary', 'Origin');
      res.setHeader('access-control-allow-headers', 'content-type, x-access-code');
      res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
      res.setHeader('access-control-max-age', '600');
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const path = (req.url ?? '').split('?')[0];
    const route = `${req.method} ${path}`;
    const known = ['GET /api/health', 'POST /api/chat', 'POST /api/mood-note', 'POST /api/summary'];
    if (!known.includes(route)) {
      send(res, 404, { error: 'not-found' });
      return;
    }
    if (limited(req.socket.remoteAddress ?? 'unknown')) {
      send(res, 429, { error: 'busy' });
      return;
    }
    if (!codeMatches(req.headers['x-access-code'], opts.accessCode)) {
      send(res, 401, { error: 'access-code' });
      return;
    }
    if (route === 'GET /api/health') {
      send(res, 200, { ok: true, ready: opts.client !== null });
      return;
    }
    if (!opts.client) {
      send(res, 503, { error: 'not-ready' });
      return;
    }

    try {
      const body = await readBody(req);
      const result =
        route === 'POST /api/chat'
          ? await chatReply(opts.client, body)
          : route === 'POST /api/mood-note'
            ? await moodNote(opts.client, body)
            : await trendSummary(opts.client, body);
      send(res, 200, result);
    } catch (e) {
      if (e instanceof HttpError) {
        send(res, e.status, { error: e.message });
      } else if (e instanceof BadRequest) {
        send(res, 400, { error: 'bad-request', field: e.message });
      } else if (e instanceof Anthropic.AuthenticationError) {
        log(`${route}: Claude rejected the API key. Check ANTHROPIC_API_KEY.`);
        send(res, 503, { error: 'not-ready' });
      } else if (e instanceof Anthropic.RateLimitError) {
        log(`${route}: Claude rate limit reached.`);
        send(res, 429, { error: 'busy' });
      } else if (e instanceof Anthropic.APIError) {
        // Status only: never log what the person said.
        log(`${route}: Claude API error ${e.status ?? 'connection'}.`);
        send(res, 502, { error: 'claude' });
      } else {
        log(`${route}: unexpected error ${(e as Error)?.name ?? 'unknown'}.`);
        send(res, 500, { error: 'server' });
      }
    }
  };
}
