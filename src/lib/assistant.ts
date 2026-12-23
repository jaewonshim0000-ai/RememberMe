import { helpCardContact } from './preview';
import { formatDate, minutesOf, partOfDay, todayEntries } from './schedule';
import type { AppData, AssistantSettings } from './types';
import type { SummaryPayload } from './wellbeing';

/**
 * Talks to the family's own server (server/), which holds the Claude API key.
 * Nothing here calls Anthropic directly.
 */

/**
 * Have a chat needs a server the family runs. Store builds (`vite build --mode release`)
 * leave it out: a store install has no server to reach, and an access code built into
 * the app would be readable by anyone who downloads it.
 */
export const CHAT_IN_BUILD = import.meta.env.MODE !== 'release';

/** Whether they can have a chat: it's in this build, and a Helper turned it on. */
export function chatOn(data: Pick<AppData, 'assistant'>): boolean {
  return CHAT_IN_BUILD && data.assistant.enabled;
}

export type AssistantErrorCode = 'offline' | 'auth' | 'not-ready' | 'busy' | 'server';

/** Words for the Helper (setup pages). The person's chat screen uses its own gentler words. */
export const ASSISTANT_ERRORS: Record<AssistantErrorCode, string> = {
  offline: "Can't reach the server. Check the address, and that the server is running.",
  auth: 'The access code is wrong.',
  'not-ready': "The server has no Claude API key yet. Add ANTHROPIC_API_KEY to the server's .env file.",
  busy: 'The server is busy. Please try again in a minute.',
  server: 'Something went wrong on the server. Please try again.',
};

export class AssistantError extends Error {
  constructor(readonly code: AssistantErrorCode) {
    super(ASSISTANT_ERRORS[code]);
    this.name = 'AssistantError';
  }
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface ChatReply {
  reply: string;
  callSuggested: boolean;
}

export interface MoodNoteReply {
  note: string;
  checkIn: boolean;
}

/** Only the most recent turns are sent with each message. */
export const MAX_TURNS = 20;

export function apiUrl(settings: Pick<AssistantSettings, 'serverUrl'>, path: string): string {
  const base = settings.serverUrl.trim().replace(/\/+$/, '');
  return `${base}/api/${path}`;
}

async function request<T>(
  settings: AssistantSettings,
  path: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(apiUrl(settings, path), {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', 'x-access-code': settings.accessCode },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new AssistantError('offline');
  }
  if (res.status === 401) throw new AssistantError('auth');
  if (res.status === 503) throw new AssistantError('not-ready');
  if (res.status === 429) throw new AssistantError('busy');
  if (!res.ok) throw new AssistantError('server');
  try {
    return (await res.json()) as T;
  } catch {
    throw new AssistantError('server');
  }
}

/** Keeps the latest turns, starting with something the person said. */
export function recentTurns(turns: ChatTurn[]): ChatTurn[] {
  const recent = turns.slice(-MAX_TURNS);
  const first = recent.findIndex((t) => t.role === 'user');
  return first < 0 ? [] : recent.slice(first);
}

export async function sendChat(
  settings: AssistantSettings,
  turns: ChatTurn[],
  context: string,
  signal?: AbortSignal,
): Promise<ChatReply> {
  const r = await request<Partial<ChatReply>>(settings, 'chat', { messages: recentTurns(turns), context }, signal);
  if (typeof r.reply !== 'string' || !r.reply.trim()) throw new AssistantError('server');
  return { reply: r.reply.trim(), callSuggested: r.callSuggested === true };
}

export async function requestMoodNote(settings: AssistantSettings, turns: ChatTurn[]): Promise<MoodNoteReply> {
  const r = await request<Partial<MoodNoteReply>>(settings, 'mood-note', { messages: recentTurns(turns) });
  if (typeof r.note !== 'string' || !r.note.trim()) throw new AssistantError('server');
  return { note: r.note.trim(), checkIn: r.checkIn === true };
}

export async function requestSummary(settings: AssistantSettings, payload: SummaryPayload): Promise<string> {
  const r = await request<{ summary?: unknown }>(settings, 'summary', payload);
  if (typeof r.summary !== 'string' || !r.summary.trim()) throw new AssistantError('server');
  return r.summary.trim();
}

/** "ok", or why the server can't be used. */
export async function checkConnection(settings: AssistantSettings): Promise<'ok' | AssistantErrorCode> {
  try {
    const r = await request<{ ok?: boolean; ready?: boolean }>(settings, 'health');
    return r.ready ? 'ok' : 'not-ready';
  } catch (e) {
    return e instanceof AssistantError ? e.code : 'offline';
  }
}

/**
 * "5:19 am", whatever the phone's locale. A 24-hour "5:19" reads like a
 * 12-hour time with the am/pm missing, and Claude then guesses the wrong part
 * of the day.
 */
function clockForClaude(minutes: number): string {
  const h = Math.floor(minutes / 60);
  return `${h % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/**
 * What Claude is told about the person. Only the date and time unless the
 * Helper turned on "Tell Claude about them". Never phone numbers, addresses,
 * PINs, photos, recordings or the "What helps" record.
 */
export function aboutThem(data: AppData, now: Date): string {
  const time = clockForClaude(now.getHours() * 60 + now.getMinutes());
  const lines = [`It is now ${formatDate(now)}, ${time}, in the ${partOfDay(now)}.`];
  if (!data.assistant.shareAbout) {
    lines.push("Their family hasn't shared any details about them. Don't guess names or facts about their life.");
    return lines.join('\n');
  }
  const p = data.profile;
  const name = p.preferredName.trim();
  if (name) lines.push(`Their name: ${name}.`);
  if (p.intro.trim()) lines.push(`In their own words: ${p.intro.trim()}`);

  const trusted = helpCardContact(data);
  const family = data.contacts
    .filter((c) => c.name.trim())
    .map((c) => {
      const rel = c.relationship.trim();
      const who = rel ? `${c.name.trim()} (${rel})` : c.name.trim();
      return c.id === trusted?.id ? `${who}, the person to call if they need help` : who;
    });
  if (family.length) lines.push(`Family and friends: ${family.join('; ')}.`);

  const home = data.home;
  const homeBits = [home.label, home.cue].map((b) => b.trim().replace(/[.!]+$/, '')).filter(Boolean);
  if (homeBits.length) lines.push(`Home: ${homeBits.join('. ')}.`);

  const note = data.schedule.note;
  if (note && note.text.trim() && now.getTime() < note.until) lines.push(`Today's note from their family: ${note.text.trim()}`);
  const plan = todayEntries(data.schedule, data.routines, now).map((e) => {
    const at = minutesOf(e.time);
    return `${Number.isNaN(at) ? e.time : clockForClaude(at)} ${e.label}`;
  });
  if (plan.length) lines.push(`Today's plan: ${plan.join('; ')}.`);

  const songs = data.songs.map((s) => s.title.trim()).filter(Boolean);
  if (songs.length) lines.push(`Favourite songs: ${songs.join('; ')}.`);
  const memories = data.memories.map((m) => m.title.trim()).filter(Boolean);
  if (memories.length) lines.push(`Memories they enjoy: ${memories.join('; ')}.`);
  return lines.join('\n');
}

/** The person to suggest calling: the before-unlock contact, else the primary one, else the first. */
export function trustedContact(data: Pick<AppData, 'contacts' | 'approvals'>) {
  return helpCardContact(data);
}
