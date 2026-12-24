import type { Route } from './router';
import { partOfDay } from './schedule';
import type { FeelBetter, ToolId, ToolUse, Wellbeing } from './types';

/**
 * "What helps": which tools were in use shortly before the person tapped
 * "I feel better now". Pure functions, so the rules are easy to test.
 */

export const MINUTE = 60 * 1000;
export const DAY = 24 * 60 * MINUTE;
export const WEEK = 7 * DAY;

/** Tools used this long before a tap get the credit. */
export const CREDIT_WINDOW_MS = 30 * MINUTE;
/** The same tool opened again within this time is not logged twice. */
export const REPEAT_USE_MS = MINUTE;
/** A second tap this soon after the last one shows the thanks but isn't recorded. */
export const REPEAT_WIN_MS = 2 * MINUTE;
/** Older entries are dropped. */
export const KEEP_MS = 180 * DAY;
export const MAX_MOOD_NOTES = 200;

export const TOOL_LABELS: Record<ToolId, string> = {
  home: 'Home',
  family: 'Family',
  voice: 'Family voice message',
  call: 'Calling someone',
  you: 'You',
  routine: 'My day',
  memories: 'Memories',
  music: 'Music',
  needs: 'I need…',
  card: 'Message to show someone',
  game: 'Photo match',
  sayings: 'Old sayings',
  breathe: 'Breathe with me',
  chat: 'Have a chat',
};

export const ON_THEIR_OWN = 'self';
export type HelpKey = ToolId | typeof ON_THEIR_OWN;

export function helpLabel(key: HelpKey): string {
  return key === ON_THEIR_OWN ? 'On their own' : TOOL_LABELS[key];
}

/** The tool a screen belongs to, or null for screens that aren't a tool (Today, setup…). */
export function toolForRoute(route: Pick<Route, 'name' | 'tile'>): ToolId | null {
  switch (route.name) {
    case 'home':
    case 'places':
      return 'home';
    case 'family':
    case 'contact':
      return 'family';
    case 'you':
    case 'story':
      return 'you';
    case 'routine':
    case 'routine-play':
      return 'routine';
    case 'memories':
    case 'show':
      return 'memories';
    case 'music':
    case 'song':
      return 'music';
    case 'needs':
      return 'needs';
    case 'card':
      return 'card';
    case 'game':
    case 'sayings':
    case 'breathe':
      return route.name;
    case 'chat':
      return 'chat';
    case 'call':
    case 'locked-call':
      return 'call';
    case 'locked-tile':
      return route.tile ?? null;
    default:
      return null;
  }
}

/** Drops entries older than 180 days and caps the number of mood notes. */
export function prune(w: Wellbeing, now: number): Wellbeing {
  const since = now - KEEP_MS;
  return {
    ...w,
    uses: w.uses.filter((u) => u.at >= since),
    wins: w.wins.filter((x) => x.at >= since),
    moodNotes: w.moodNotes.filter((m) => m.at >= since).slice(-MAX_MOOD_NOTES),
  };
}

export function addUse(w: Wellbeing, tool: ToolId, now: number): Wellbeing {
  const last = [...w.uses].reverse().find((u) => u.tool === tool);
  if (last && now - last.at < REPEAT_USE_MS) return w;
  return prune({ ...w, uses: [...w.uses, { at: now, tool }] }, now);
}

/** Tools used in the 30 minutes before `now`, counting only since the previous success. */
export function creditedTools(w: Wellbeing, now: number): ToolId[] {
  const lastWin = w.wins.reduce((max, x) => Math.max(max, x.at), -Infinity);
  const since = Math.max(lastWin, now - CREDIT_WINDOW_MS);
  const tools = new Set<ToolId>();
  for (const u of w.uses) if (u.at > since && u.at <= now) tools.add(u.tool);
  return Array.from(tools);
}

export function addWin(w: Wellbeing, now: number, id: string): { wellbeing: Wellbeing; win: FeelBetter | null } {
  const lastWin = w.wins.reduce((max, x) => Math.max(max, x.at), -Infinity);
  if (now - lastWin < REPEAT_WIN_MS) return { wellbeing: w, win: null };
  const win: FeelBetter = { id, at: now, tools: creditedTools(w, now) };
  return { wellbeing: prune({ ...w, wins: [...w.wins, win] }, now), win };
}

export interface HelpCount {
  key: HelpKey;
  count: number;
}

/** How often each tool (and "on their own") was credited in the last `days` days, most first. */
export function helpedMost(w: Wellbeing, now: number, days = 30): { total: number; counts: HelpCount[] } {
  const since = now - days * DAY;
  const wins = w.wins.filter((x) => x.at > since && x.at <= now);
  const counts = new Map<HelpKey, number>();
  for (const win of wins) {
    const keys: HelpKey[] = win.tools.length ? win.tools : [ON_THEIR_OWN];
    for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const list = Array.from(counts, ([key, count]) => ({ key, count }));
  list.sort((a, b) => b.count - a.count || helpLabel(a.key).localeCompare(helpLabel(b.key)));
  return { total: wins.length, counts: list };
}

/** Where each tool opens. The board and the card are for telling someone, so they're never suggested. */
const TOOL_PATHS: Partial<Record<ToolId, string>> = {
  home: '/home',
  family: '/family',
  // Every family message is on You's "More" page.
  voice: '/you?more=1',
  call: '/family',
  you: '/you',
  routine: '/routine',
  memories: '/memories',
  music: '/music',
  game: '/game',
  sayings: '/sayings',
  breathe: '/breathe',
  chat: '/chat',
};
/** Fewer times than this could be chance. */
const ENOUGH_TIMES = 3;

/** What has helped them most in the last 30 days, to offer again, or null if it's too soon to say. */
export function helpedBefore(w: Wellbeing, now: number, chat: boolean): { tool: ToolId; path: string } | null {
  for (const { key, count } of helpedMost(w, now, 30).counts) {
    if (count < ENOUGH_TIMES) return null;
    if (key === ON_THEIR_OWN || (key === 'chat' && !chat)) continue;
    const path = TOOL_PATHS[key];
    if (path) return { tool: key, path };
  }
  return null;
}

export const DAY_PARTS = ['morning', 'afternoon', 'evening', 'night'] as const;

/** How many "I feel better now" taps fell in each part of the day, in the last `days` days. */
export function byPartOfDay(w: Wellbeing, now: number, days = 30): Array<{ part: (typeof DAY_PARTS)[number]; count: number }> {
  const parts = w.wins.filter((x) => x.at > now - days * DAY && x.at <= now).map((x) => partOfDay(new Date(x.at)));
  return DAY_PARTS.map((part) => ({ part, count: parts.filter((p) => p === part).length }));
}

/** Fewer taps than this could be chance. */
const ENOUGH_TAPS = 5;

/**
 * When most "I feel better now" taps come, in the last `days` days: after an
 * hour in the afternoon or evening, or in the morning or night. Null when no
 * time stands out.
 */
export function mostTapsCome(
  w: Wellbeing,
  now: number,
  days = 30,
): { after: number | null; part: (typeof DAY_PARTS)[number]; count: number; total: number } | null {
  const at = w.wins.filter((x) => x.at > now - days * DAY && x.at <= now).map((x) => new Date(x.at));
  const total = at.length;
  if (total < ENOUGH_TAPS) return null;
  // The latest hour that still has more than half of them after it.
  for (let hour = 21; hour >= 12; hour--) {
    const count = at.filter((d) => d.getHours() >= hour).length;
    if (count * 2 > total) return { after: hour, part: partOfDay(new Date(2000, 0, 1, hour)), count, total };
  }
  const part = byPartOfDay(w, now, days).find((p) => p.count * 2 > total);
  return part ? { after: null, ...part, total } : null;
}

export interface WeekBucket {
  /** Start of the week (ms), the oldest first. */
  start: number;
  total: number;
  byTool: Partial<Record<ToolId, number>>;
}

/** Midnight at the start of the local day. */
function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/**
 * Successes per week for the last `weeks` weeks (the newest week ends today),
 * plus the tools credited most over that time.
 */
export function weekly(w: Wellbeing, now: number, weeks = 8, topN = 3): { buckets: WeekBucket[]; top: ToolId[] } {
  const end = startOfDay(now) + DAY;
  const buckets: WeekBucket[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    buckets.push({ start: end - (i + 1) * WEEK, total: 0, byTool: {} });
  }
  const first = buckets[0].start;
  const totals = new Map<ToolId, number>();
  for (const win of w.wins) {
    if (win.at < first || win.at >= end) continue;
    const bucket = buckets[Math.min(weeks - 1, Math.floor((win.at - first) / WEEK))];
    bucket.total++;
    for (const t of win.tools) {
      bucket.byTool[t] = (bucket.byTool[t] ?? 0) + 1;
      totals.set(t, (totals.get(t) ?? 0) + 1);
    }
  }
  const top = Array.from(totals)
    .sort((a, b) => b[1] - a[1] || TOOL_LABELS[a[0]].localeCompare(TOOL_LABELS[b[0]]))
    .slice(0, topN)
    .map(([t]) => t);
  return { buckets, top };
}

/** What the trend summary needs: timestamps and tool ids only, no names or other personal details. */
export function summaryPayload(w: Wellbeing, now: number, weeks = 8) {
  const since = now - weeks * WEEK;
  const useCounts: Partial<Record<ToolId, number>> = {};
  for (const u of w.uses) if (u.at >= since) useCounts[u.tool] = (useCounts[u.tool] ?? 0) + 1;
  return {
    now,
    timezoneOffsetMinutes: new Date(now).getTimezoneOffset(),
    wins: w.wins.filter((x) => x.at >= since).map((x) => ({ at: x.at, tools: x.tools })),
    useCounts,
    moodNotes: w.moodNotes.filter((m) => m.at >= since).map((m) => ({ at: m.at, note: m.note, checkIn: m.checkIn })),
  };
}

export type SummaryPayload = ReturnType<typeof summaryPayload>;

/** True when there's anything to chart. */
export function hasHistory(w: Wellbeing): boolean {
  return w.wins.length > 0;
}

export type { ToolUse };
