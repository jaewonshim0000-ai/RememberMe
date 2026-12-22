import type { Days, Routine, Schedule } from './types';

/**
 * The interface is written in English, so dates and times use the reader's
 * English locale when they have one, and British English otherwise. This
 * avoids mixing languages on one screen.
 */
export const LOCALE: string =
  typeof navigator !== 'undefined' && /^en(-|$)/i.test(navigator.language ?? '') ? navigator.language : 'en-GB';

export interface TodayEntry {
  key: string;
  time: string;
  label: string;
  routineId: string | null;
  /** When it was done today, or null. */
  doneAt: number | null;
}

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidTime(time: string): boolean {
  return TIME_RE.test(time);
}

export function minutesOf(time: string): number {
  const m = TIME_RE.exec(time);
  if (!m) return Number.NaN;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** The days in the order they're shown, from Monday. */
export const WEEK: Days = [1, 2, 3, 4, 5, 6, 0];

export function dayName(day: number, style: 'long' | 'short'): string {
  return new Date(2000, 0, 2 + day).toLocaleDateString(LOCALE, { weekday: style }); // 2 January 2000 was a Sunday
}

/** "Every day", or "Mon, Thu". */
export function daysLabel(days: Days | undefined): string {
  if (!days?.length) return 'Every day';
  return WEEK.filter((d) => days.includes(d))
    .map((d) => dayName(d, 'short'))
    .join(', ');
}

export function isOnDay(days: Days | undefined, now: Date): boolean {
  return !days?.length || days.includes(now.getDay());
}

/** Today's schedule: plain items plus routines that have a scheduled time, on the days they're for. */
export function todayEntries(schedule: Schedule, routines: Routine[], now: Date): TodayEntry[] {
  const entries: TodayEntry[] = [
    ...schedule.items
      .filter((i) => isValidTime(i.time) && i.label.trim() && isOnDay(i.days, now))
      .map((i) => ({ key: `item-${i.id}`, time: i.time, label: i.label.trim(), routineId: null, doneAt: i.doneAt && isToday(i.doneAt, now) ? i.doneAt : null })),
    ...routines
      .filter((r) => r.scheduleTime && isValidTime(r.scheduleTime) && r.title.trim() && isOnDay(r.days, now))
      .map((r) => ({
        key: `routine-${r.id}`,
        time: r.scheduleTime as string,
        label: r.title.trim(),
        routineId: r.id,
        doneAt: finishedToday(r, now) ? (r.progress?.updatedAt ?? null) : null,
      })),
  ];
  return entries.sort((x, y) => minutesOf(x.time) - minutesOf(y.time) || x.label.localeCompare(y.label));
}

/**
 * The next entry at or after the current minute. Returns null when the day's
 * entries have all passed.
 */
export function nextUp(entries: TodayEntry[], now: Date): TodayEntry | null {
  const current = now.getHours() * 60 + now.getMinutes();
  return entries.find((e) => minutesOf(e.time) >= current) ?? null;
}

const isToday = (at: number, now: Date) => new Date(at).toDateString() === now.toDateString();

/**
 * The step a routine was paused at earlier today, or null. A pause from another
 * day doesn't count: carrying on from it would skip steps that still need doing.
 */
export function pausedStep({ progress, steps }: Routine, now: Date): number | null {
  return progress && progress.stepIndex > 0 && progress.stepIndex < steps.length && isToday(progress.updatedAt, now)
    ? progress.stepIndex
    : null;
}

export function finishedToday({ progress, steps }: Routine, now: Date): boolean {
  return !!progress && progress.stepIndex >= steps.length && isToday(progress.updatedAt, now);
}

/** Entries not done yet, so nobody is asked to do one twice. */
export function stillToDo(entries: TodayEntry[]): TodayEntry[] {
  return entries.filter((e) => e.doneAt === null);
}

/** Ticks a plan item off, or takes the tick away if it was already done today. */
export function toggleDone(schedule: Schedule, entry: TodayEntry, now: Date): Schedule {
  const doneAt = entry.doneAt === null ? now.getTime() : undefined;
  return { ...schedule, items: schedule.items.map((i) => (`item-${i.id}` === entry.key ? { ...i, doneAt } : i)) };
}

const wordsOf = (text: string) => ` ${text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(' ')} `;

/** The next thing in the coming week whose words include this person's name, e.g. "Tea with Maya". */
// ponytail: matches names in the plan's words, so "Tea with my daughter" isn't found. Link items to people if that's not enough.
export function nextWith(name: string, schedule: Schedule, routines: Routine[], now: Date): { entry: TodayEntry; day: Date } | null {
  if (!name.trim()) return null;
  const mine = (e: TodayEntry) => wordsOf(e.label).includes(wordsOf(name));
  for (let i = 0; i < 7; i++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const entries = todayEntries(schedule, routines, i ? day : now).filter(mine);
    const entry = i ? entries[0] : upNext(entries, now).entry;
    if (entry) return { entry, day };
  }
  return null;
}

/** "today", "tomorrow", or "on Thursday". */
export function dayWords(day: Date, now: Date): string {
  if (day.toDateString() === now.toDateString()) return 'today';
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return day.toDateString() === tomorrow.toDateString() ? 'tomorrow' : `on ${dayName(day.getDay(), 'long')}`;
}

/** The month and day of a saved "YYYY-MM-DD", or null. */
function monthDay(date: string | undefined): [number, number] | null {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(date ?? '');
  return m ? [Number(m[1]) - 1, Number(m[2])] : null;
}

/** "14 March". */
export function formatBirthday(date: string | undefined): string {
  const md = monthDay(date);
  // 2000 was a leap year, so 29 February survives.
  return md ? new Date(2000, md[0], md[1]).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' }) : '';
}

/** 29 February is kept on 1 March in other years. */
export function isBirthday(date: string | undefined, now: Date): boolean {
  const md = monthDay(date);
  return !!md && new Date(now.getFullYear(), md[0], md[1]).toDateString() === now.toDateString();
}

/** One of `items`, the same all day and a different one tomorrow. */
export function pickForDay<T>(items: readonly T[], now: Date): T | undefined {
  const day = Math.round(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000);
  return items[day % items.length];
}

/** How long an entry counts as happening now. */
// ponytail: entries have no end time, so all get 30 minutes. Add a length to entries if that's wrong for some.
const NOW_MINUTES = 30;

/** What to point the person to: the latest entry that has just started, or else the next one. */
export function upNext(entries: TodayEntry[], now: Date): { entry: TodayEntry | null; isNow: boolean } {
  const left = stillToDo(entries);
  const current = now.getHours() * 60 + now.getMinutes();
  const started = left
    .filter((e) => {
      const ago = current - minutesOf(e.time);
      return ago >= 0 && ago < NOW_MINUTES;
    })
    .pop();
  return started ? { entry: started, isNow: true } : { entry: nextUp(left, now), isNow: false };
}

/** Formats "HH:MM" in the reader's locale, e.g. "12:00 pm" or "12:00". */
export function formatTime(time: string): string {
  const mins = minutesOf(time);
  if (Number.isNaN(mins)) return time;
  const d = new Date(2000, 0, 1, Math.floor(mins / 60), mins % 60);
  return d.toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' });
}

export function formatClock(now: Date): string {
  return now.toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' });
}

export function formatDate(now: Date): string {
  return now.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
}

/** 10 pm to 5 am is night: "Good morning" at 2 am could have someone up and dressed. */
export function partOfDay(now: Date): 'morning' | 'afternoon' | 'evening' | 'night' {
  const h = now.getHours();
  if (h < 5 || h >= 22) return 'night';
  if (h < 12) return 'morning';
  if (h < 18) return 'afternoon';
  return 'evening';
}

/**
 * When a note set to show until `time` ("HH:MM") should stop. An empty time
 * means the end of today; a time already past today means that time tomorrow.
 */
export function noteUntil(time: string, now: Date): number {
  const end = new Date(now);
  if (!isValidTime(time)) {
    end.setHours(23, 59, 59, 999);
    return end.getTime();
  }
  const mins = minutesOf(time);
  end.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
  if (end.getTime() <= now.getTime()) end.setDate(end.getDate() + 1);
  return end.getTime();
}

/** The "HH:MM" a note's end time was set to, or "" when it runs to the end of the day. */
export function noteTimeOf(until: number): string {
  const d = new Date(until);
  if (d.getHours() === 23 && d.getMinutes() === 59 && d.getSeconds() === 59) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
