// @vitest-environment node
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import type Anthropic from '@anthropic-ai/sdk';
import { createHandler, DEFAULT_ORIGINS, MAX_BODY_BYTES, type ServerOptions } from '../../server/app.ts';
import { MODEL, summaryLog, type ClaudeClient } from '../../server/claude.ts';
import { FALLBACK_CHAT_REPLY } from '../../server/prompts.ts';

type Params = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;

/** A stand-in for the Anthropic client that records each request and returns a fixed message. */
function fakeClient(text: string, stop: string = 'end_turn') {
  const calls: Params[] = [];
  const client: ClaudeClient = {
    beta: {
      messages: {
        create: async (body: Params) => {
          calls.push(body);
          return { content: [{ type: 'text', text }], stop_reason: stop } as unknown as Anthropic.Beta.Messages.BetaMessage;
        },
      },
    },
  };
  return { client, calls };
}

let server: Server | null = null;

async function start(opts: Partial<ServerOptions> & { client: ClaudeClient | null }) {
  const handler = createHandler({ accessCode: 'secret', allowedOrigins: ['http://localhost:5173'], log: () => undefined, ...opts });
  server = createServer((req, res) => void handler(req, res));
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return `http://127.0.0.1:${port}`;
}

afterEach(async () => {
  await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
  server = null;
});

const post = (base: string, path: string, body: unknown, headers: Record<string, string> = { 'x-access-code': 'secret' }) =>
  fetch(`${base}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

const hello = { messages: [{ role: 'user', text: 'Where is Maya?' }], context: 'Their name: Peggy.' };

describe('chat server', () => {
  it('needs the access code', async () => {
    const base = await start({ client: fakeClient('{}').client });
    expect((await post(base, '/api/chat', hello, {})).status).toBe(401);
    expect((await post(base, '/api/chat', hello, { 'x-access-code': 'wrong' })).status).toBe(401);
    expect((await fetch(`${base}/api/health`, { headers: { 'x-access-code': 'secret' } })).status).toBe(200);
  });

  it('reports whether it has an API key', async () => {
    const base = await start({ client: null });
    const health = await fetch(`${base}/api/health`, { headers: { 'x-access-code': 'secret' } });
    expect(await health.json()).toEqual({ ok: true, ready: false });
    expect((await post(base, '/api/chat', hello)).status).toBe(503);
  });

  it('allows only listed web origins', async () => {
    const base = await start({ client: fakeClient('{}').client });
    const bad = await fetch(`${base}/api/health`, { headers: { 'x-access-code': 'secret', origin: 'https://evil.example' } });
    expect(bad.status).toBe(403);
    const good = await fetch(`${base}/api/health`, { headers: { 'x-access-code': 'secret', origin: 'http://localhost:5173' } });
    expect(good.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
    const preflight = await fetch(`${base}/api/chat`, { method: 'OPTIONS', headers: { origin: 'http://localhost:5173' } });
    expect(preflight.status).toBe(204);
  });

  it('by default allows the app on this computer at 127.0.0.1 as well as localhost', async () => {
    const base = await start({ client: fakeClient('{}').client, allowedOrigins: DEFAULT_ORIGINS });
    for (const origin of ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://127.0.0.1:4173']) {
      const res = await fetch(`${base}/api/health`, { headers: { 'x-access-code': 'secret', origin } });
      expect(res.status, origin).toBe(200);
      expect(res.headers.get('access-control-allow-origin')).toBe(origin);
    }
  });

  it('asks Claude Opus 5.5 with fallback, caching and a JSON reply, and returns the reply', async () => {
    const { client, calls } = fakeClient(JSON.stringify({ reply: 'Maya is coming on Sunday.', call_suggested: false }));
    const base = await start({ client });
    const res = await post(base, '/api/chat', hello);
    expect(await res.json()).toEqual({ reply: 'Maya is coming on Sunday.', callSuggested: false });
    const req = calls[0];
    expect(req.model).toBe(MODEL);
    expect(req.betas).toEqual(['server-side-fallback-2026-07-01']);
    expect(req.fallbacks).toBe('default');
    expect(req.cache_control).toEqual({ type: 'ephemeral' });
    expect(req.output_config).toMatchObject({ effort: 'low', format: { type: 'json_schema' } });
    expect(req.messages).toEqual([{ role: 'user', content: 'Where is Maya?' }]);
    expect(JSON.stringify(req.system)).toContain('Their name: Peggy.');
  });

  it('passes on a suggestion to call someone', async () => {
    const { client } = fakeClient(JSON.stringify({ reply: 'Shall we call Maya?', call_suggested: true }));
    const base = await start({ client });
    const res = await post(base, '/api/chat', { messages: [{ role: 'user', text: 'I fell over.' }] });
    expect(await res.json()).toEqual({ reply: 'Shall we call Maya?', callSuggested: true });
  });

  it('answers kindly when Claude declines, and offers a call', async () => {
    const base = await start({ client: fakeClient('', 'refusal').client });
    const res = await post(base, '/api/chat', hello);
    expect(await res.json()).toEqual({ reply: FALLBACK_CHAT_REPLY, callSuggested: true });
  });

  it('asks the Helper to check in when Claude declines to write a mood note', async () => {
    const base = await start({ client: fakeClient('', 'refusal').client });
    const res = await post(base, '/api/mood-note', hello);
    expect(await res.json()).toMatchObject({ checkIn: true });
  });

  it('rejects malformed or oversized requests', async () => {
    const base = await start({ client: fakeClient('{}').client });
    expect((await post(base, '/api/chat', { messages: [] })).status).toBe(400);
    expect((await post(base, '/api/chat', { messages: [{ role: 'assistant', text: 'Hi' }] })).status).toBe(400);
    expect((await post(base, '/api/chat', { messages: [{ role: 'user', text: 'x'.repeat(2001) }] })).status).toBe(400);
    expect((await post(base, '/api/chat', { messages: [{ role: 'user', text: 'x'.repeat(MAX_BODY_BYTES) }] })).status).toBe(413);
    expect((await post(base, '/api/nope', {})).status).toBe(404);
  });

  it('limits requests per minute', async () => {
    const base = await start({ client: fakeClient('{}').client, rateLimitPerMinute: 2 });
    const health = () => fetch(`${base}/api/health`, { headers: { 'x-access-code': 'secret' } });
    expect((await health()).status).toBe(200);
    expect((await health()).status).toBe(200);
    expect((await health()).status).toBe(429);
  });

  it('writes mood notes from the transcript', async () => {
    const { client, calls } = fakeClient(JSON.stringify({ note: 'Calm and chatty.', check_in: false }));
    const base = await start({ client });
    const res = await post(base, '/api/mood-note', {
      messages: [
        { role: 'user', text: 'Hello' },
        { role: 'assistant', text: 'Hello Peggy!' },
      ],
    });
    expect(await res.json()).toEqual({ note: 'Calm and chatty.', checkIn: false });
    expect(calls[0].messages[0].content).toContain('Person: Hello\nCompanion: Hello Peggy!');
  });

  it('summarises trends from times and tools, at medium effort', async () => {
    const { client, calls } = fakeClient('Music helps most, usually in the late afternoon.');
    const base = await start({ client });
    const at = Date.UTC(2026, 10, 10, 16, 30);
    const res = await post(base, '/api/summary', {
      now: at,
      timezoneOffsetMinutes: 0,
      wins: [{ at, tools: ['music', 'not-a-tool'] }],
      useCounts: { music: 3 },
      moodNotes: [{ at, note: 'Hip hurt.', checkIn: true }],
    });
    expect(await res.json()).toEqual({ summary: 'Music helps most, usually in the late afternoon.' });
    expect(calls[0].output_config).toEqual({ effort: 'medium' });
  });
});

describe('summary log', () => {
  it('lists times in local time with readable tool names and flags', () => {
    const at = Date.UTC(2026, 10, 10, 16, 30);
    const log = summaryLog({
      now: at,
      timezoneOffsetMinutes: 0,
      wins: [
        { at, tools: ['music', 'voice'] },
        { at, tools: [] },
      ],
      useCounts: { music: 3 },
      moodNotes: [{ at, note: 'Hip hurt.', checkIn: true }],
    });
    expect(log).toContain('Tue 10 Nov, 16:30: Music, A family voice message');
    expect(log).toContain('16:30: on their own');
    expect(log).toContain('[flagged for a check-in]: Hip hurt.');
  });
});
