import type Anthropic from '@anthropic-ai/sdk';
import { CHAT_SYSTEM, FALLBACK_CHAT_REPLY, MOOD_NOTE_SYSTEM, SUMMARY_SYSTEM, TOOL_NAMES } from './prompts.ts';

type CreateParams = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
type Message = Anthropic.Beta.Messages.BetaMessage;
type MessageParam = Anthropic.Beta.Messages.BetaMessageParam;

/** The part of the Anthropic client the server uses, so tests can pass a stand-in. */
export interface ClaudeClient {
  beta: { messages: { create(body: CreateParams): PromiseLike<Message> } };
}

export const MODEL = 'claude-opus-5-5';

export class BadRequest extends Error {}

const LIMITS = { turns: 40, text: 2000, context: 4000, wins: 3000, notes: 200, note: 600 };
const TOOL_IDS = new Set(Object.keys(TOOL_NAMES));

export interface Turn {
  role: 'user' | 'assistant';
  text: string;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function parseTurns(value: unknown): Turn[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > LIMITS.turns) throw new BadRequest('messages');
  const turns = value.map((t) => {
    if (!isRecord(t) || (t.role !== 'user' && t.role !== 'assistant') || typeof t.text !== 'string') throw new BadRequest('message');
    const text = t.text.trim();
    if (!text || text.length > LIMITS.text) throw new BadRequest('message text');
    return { role: t.role, text } as Turn;
  });
  if (turns[0].role !== 'user') throw new BadRequest('first message');
  return turns;
}

/**
 * Settings shared by every request: Claude Opus 5.5, server-side fallback so a
 * safety decline is retried on another model instead of failing, and caching
 * of the stable instructions.
 */
function request(system: string, extra: string | null, messages: MessageParam[], effort: 'low' | 'medium', schema?: object): CreateParams {
  return {
    model: MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    cache_control: { type: 'ephemeral' },
    output_config: schema ? { effort, format: { type: 'json_schema', schema: schema as Record<string, unknown> } } : { effort },
    system: [{ type: 'text', text: system }, ...(extra ? [{ type: 'text' as const, text: extra }] : [])],
    messages,
  };
}

function textOf(message: Message): string {
  return message.content
    .flatMap((b) => (b.type === 'text' ? [b.text] : []))
    .join('')
    .trim();
}

function parseJson(text: string): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(text);
    return isRecord(v) ? v : null;
  } catch {
    return null;
  }
}

const CHAT_SCHEMA = {
  type: 'object',
  properties: { reply: { type: 'string' }, call_suggested: { type: 'boolean' } },
  required: ['reply', 'call_suggested'],
  additionalProperties: false,
};

export async function chatReply(client: ClaudeClient, body: unknown): Promise<{ reply: string; callSuggested: boolean }> {
  if (!isRecord(body)) throw new BadRequest('body');
  const turns = parseTurns(body.messages);
  if (turns[turns.length - 1].role !== 'user') throw new BadRequest('last message');
  const context = typeof body.context === 'string' ? body.context.slice(0, LIMITS.context) : '';
  const message = await client.beta.messages.create(
    request(
      CHAT_SYSTEM,
      context ? `What you know about the person, from their family:\n${context}` : null,
      turns.map((t) => ({ role: t.role, content: t.text })),
      'low',
      CHAT_SCHEMA,
    ),
  );
  // No usable answer, or even the fallback model declined: answer kindly instead of
  // failing. Those words offer a call, and what was said may have been serious, so show the button.
  const fallback = { reply: FALLBACK_CHAT_REPLY, callSuggested: true };
  if (message.stop_reason === 'refusal') return fallback;
  const json = parseJson(textOf(message));
  const reply = typeof json?.reply === 'string' ? json.reply.trim() : '';
  if (!reply) return fallback;
  return { reply, callSuggested: json?.call_suggested === true };
}

const NOTE_SCHEMA = {
  type: 'object',
  properties: { note: { type: 'string' }, check_in: { type: 'boolean' } },
  required: ['note', 'check_in'],
  additionalProperties: false,
};

function transcript(turns: Turn[]): string {
  return turns.map((t) => `${t.role === 'user' ? 'Person' : 'Companion'}: ${t.text}`).join('\n');
}

export async function moodNote(client: ClaudeClient, body: unknown): Promise<{ note: string; checkIn: boolean }> {
  if (!isRecord(body)) throw new BadRequest('body');
  const turns = parseTurns(body.messages);
  const message = await client.beta.messages.create(
    request(MOOD_NOTE_SYSTEM, null, [{ role: 'user', content: `The chat:\n${transcript(turns)}` }], 'low', NOTE_SCHEMA),
  );
  // Claude declines the most troubling chats, so the Helper should look in.
  if (message.stop_reason === 'refusal') return { note: 'Had a chat. No note could be written for this one.', checkIn: true };
  const json = parseJson(textOf(message));
  const note = typeof json?.note === 'string' ? json.note.trim().slice(0, LIMITS.note) : '';
  if (!note) return { note: 'Had a chat. No note could be written for this one.', checkIn: false };
  return { note, checkIn: json?.check_in === true };
}

function finite(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/** "Tue 10 Nov, 16:32" in the person's local time. */
function localTime(at: number, offsetMinutes: number): string {
  const d = new Date(at - offsetMinutes * 60_000);
  const day = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
  return `${day}, ${time}`;
}

export function summaryLog(body: unknown): string {
  if (!isRecord(body) || !finite(body.now)) throw new BadRequest('body');
  const offset = finite(body.timezoneOffsetMinutes) ? body.timezoneOffsetMinutes : 0;
  const wins = Array.isArray(body.wins) ? body.wins.slice(-LIMITS.wins) : [];
  const notes = Array.isArray(body.moodNotes) ? body.moodNotes.slice(-LIMITS.notes) : [];
  const useCounts = isRecord(body.useCounts) ? body.useCounts : {};

  const lines: string[] = [`Now: ${localTime(body.now, offset)}`, '', '"I feel better now" taps (time: tools used in the 30 minutes before):'];
  for (const w of wins) {
    if (!isRecord(w) || !finite(w.at)) continue;
    const tools = Array.isArray(w.tools) ? w.tools.filter((t): t is string => typeof t === 'string' && TOOL_IDS.has(t)) : [];
    lines.push(`- ${localTime(w.at, offset)}: ${tools.length ? tools.map((t) => TOOL_NAMES[t]).join(', ') : 'on their own'}`);
  }
  if (!wins.length) lines.push('- none');
  lines.push('', 'How often each tool was opened:');
  const counts = Object.entries(useCounts).filter(([t, n]) => TOOL_IDS.has(t) && finite(n));
  for (const [t, n] of counts) lines.push(`- ${TOOL_NAMES[t]}: ${n}`);
  if (!counts.length) lines.push('- none');
  lines.push('', 'Mood notes after voice chats:');
  let anyNote = false;
  for (const n of notes) {
    if (!isRecord(n) || !finite(n.at) || typeof n.note !== 'string') continue;
    anyNote = true;
    lines.push(`- ${localTime(n.at, offset)}${n.checkIn === true ? ' [flagged for a check-in]' : ''}: ${n.note.slice(0, LIMITS.note)}`);
  }
  if (!anyNote) lines.push('- none');
  return lines.join('\n');
}

export async function trendSummary(client: ClaudeClient, body: unknown): Promise<{ summary: string }> {
  const log = summaryLog(body);
  const message = await client.beta.messages.create(request(SUMMARY_SYSTEM, null, [{ role: 'user', content: log }], 'medium'));
  if (message.stop_reason === 'refusal') return { summary: "A summary couldn't be written this time. Please try again later." };
  const summary = textOf(message);
  if (!summary) return { summary: "A summary couldn't be written this time. Please try again later." };
  return { summary };
}
