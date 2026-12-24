import type { Contact, Days, PhotoRef, Routine, Schedule } from './types';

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
  /** Steps to follow to get ready for it, or null when there are none left to do. */
  prepId: string | null;
  /** When it was done today, or null. */
  doneAt: number | null;
  /** How long it counts as happening now. */
  minutes: number;
}

/** For anything the Helper hasn't given a length. */
export const USUAL_MINUTES = 30;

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

/** "Every day", "Saturdays", or "Mon, Thu". */
export function daysLabel(days: Days | undefined): string {
  if (!days?.length) return 'Every day';
  if (days.length === 1) return `${dayName(days[0], 'long')}s`;
  return WEEK.filter((d) => days.includes(d))
    .map((d) => dayName(d, 'short'))
    .join(', ');
}

/** The local day as "YYYY-MM-DD". */
export function dayKey(now: Date): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function isOnDay(days: Days | undefined, now: Date): boolean {
  return !days?.length || days.includes(now.getDay());
}

/** Today's schedule: plain items plus routines that have a scheduled time, on the days they're for. */
export function todayEntries(schedule: Schedule, routines: Routine[], now: Date): TodayEntry[] {
  const toPrepare = (id: string | undefined) => routines.find((r) => r.id === id && r.steps.length && !finishedToday(r, now))?.id ?? null;
  const entries: TodayEntry[] = [
    ...schedule.items
      .filter((i) => isValidTime(i.time) && i.label.trim() && (i.date ? i.date === dayKey(now) : isOnDay(i.days, now)))
      .map((i) => ({ key: `item-${i.id}`, time: i.time, label: i.label.trim(), routineId: null, prepId: toPrepare(i.routineId), doneAt: i.doneAt && isToday(i.doneAt, now) ? i.doneAt : null, minutes: i.minutes ?? USUAL_MINUTES })),
    ...routines
      .filter((r) => r.scheduleTime && isValidTime(r.scheduleTime) && r.title.trim() && isOnDay(r.days, now))
      .map((r) => ({
        key: `routine-${r.id}`,
        time: r.scheduleTime as string,
        label: r.title.trim(),
        routineId: r.id,
        prepId: null,
        doneAt: finishedToday(r, now) ? (r.progress?.updatedAt ?? null) : null,
        minutes: USUAL_MINUTES,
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

/** Everyone whose name is in the words of a plan item, e.g. Maya for "Tea with Maya". */
export function peopleIn<T extends Pick<Contact, 'name'>>(label: string, contacts: readonly T[]): T[] {
  return contacts.filter((c) => c.name.trim() && wordsOf(label).includes(wordsOf(c.name)));
}

/** A picture for something in the plan: the routine's own, or else who it's with. */
export function entryPhoto(entry: TodayEntry | null, routines: Routine[], contacts: Contact[]): PhotoRef | null {
  if (!entry) return null;
  const steps = routines.find((r) => r.id === entry.routineId)?.steps ?? [];
  return (steps.find((s) => s.photo) ?? peopleIn(entry.label, contacts).find((c) => c.photo))?.photo ?? null;
}

/** The next thing in the coming week whose words include this person's name, e.g. "Tea with Maya". */
// ponytail: matches names in the plan's words, so "Tea with my daughter" isn't found. Link items to people if that's not enough.
export function nextWith(name: string, schedule: Schedule, routines: Routine[], now: Date): { entry: TodayEntry; day: Date } | null {
  if (!name.trim()) return null;
  const mine = (e: TodayEntry) => peopleIn(e.label, [{ name }]).length > 0;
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

/** What to point the person to: the latest entry still going on, or else the next one. */
export function upNext(entries: TodayEntry[], now: Date): { entry: TodayEntry | null; isNow: boolean } {
  const left = stillToDo(entries);
  const current = now.getHours() * 60 + now.getMinutes();
  const started = left
    .filter((e) => {
      const ago = current - minutesOf(e.time);
      return ago >= 0 && ago < e.minutes;
    })
    .pop();
  return started ? { entry: started, isNow: true } : { entry: nextUp(left, now), isNow: false };
}

/** "3:00", as a clock on the wall shows it, with nothing after it to puzzle over. For the person's own screens. */
export function plainTime(time: string | Date): string {
  const mins = typeof time === 'string' ? minutesOf(time) : time.getHours() * 60 + time.getMinutes();
  if (Number.isNaN(mins)) return String(time);
  return `${Math.floor(mins / 60) % 12 || 12}:${String(mins % 60).padStart(2, '0')}`;
}

/** Formats "HH:MM" in the reader's locale, e.g. "12:00 pm" or "12:00". */
export function formatTime(time: string): string {
  const mins = minutesOf(time);
  if (Number.isNaN(mins)) return time;
  return formatClock(new Date(2000, 0, 1, Math.floor(mins / 60), mins % 60));
}

export function formatClock(now: Date): string {
  // A space that never breaks, so "10:00 AM" stays on one line.
  return now.toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' }).replace(/\s/g, '\u00a0');
}

/** "18 November". */
export function formatMonthDay(now: Date): string {
  return now.toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' });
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

/**
 * The time a note mentions ("Maya is coming at 3:00") as the next "HH:MM" it
 * could mean today, or "" when there's none still to come.
 */
export function timeInNote(text: string, now: Date): string {
  const current = now.getHours() * 60 + now.getMinutes();
  for (const m of text.matchAll(/(\b(?:at|by|until|till)\s+)?\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?\b/gi)) {
    const [, before, hour, minutes, half] = m;
    // A number on its own could be anything: "take 2 tablets".
    if (!before && !minutes && !half) continue;
    const h = Number(hour);
    if (h > 23 || Number(minutes ?? 0) > 59) continue;
    // "3:00" is the afternoon unless it says so; nobody means 3 in the morning.
    const hours = half ? [(h % 12) + (half.toLowerCase() === 'pm' ? 12 : 0)] : h > 12 || h === 0 ? [h] : [h % 12, (h % 12) + 12].filter((x) => x >= 7 && x < 22);
    const found = hours.map((x) => x * 60 + Number(minutes ?? 0)).find((x) => x > current);
    if (found !== undefined) return `${String(Math.floor(found / 60)).padStart(2, '0')}:${String(found % 60).padStart(2, '0')}`;
  }
  return '';
}

/** The "HH:MM" a note's end time was set to, or "" when it runs to the end of the day. */
export function noteTimeOf(until: number): string {
  const d = new Date(until);
  if (d.getHours() === 23 && d.getMinutes() === 59 && d.getSeconds() === 59) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
