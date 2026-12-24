import { registerPlugin } from '@capacitor/core';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import { isAndroid, isIos, isNative } from './native';
import { dayKey, isValidTime, minutesOf, todayEntries, WEEK } from './schedule';
import type { Routine, Schedule } from './types';

/**
 * Plan reminders in the Android and iPhone apps: a notification when something
 * in the plan starts. The phone keeps the weekly times itself, so reminders
 * carry on when RememberMe isn't open: Android through android/…/Reminders.java,
 * an iPhone through its own repeating notifications. In a browser, every call is
 * a no-op.
 */
export interface ReminderRule {
  /** Minutes after midnight, local time. */
  minutes: number;
  /** 0 (Sunday) to 6 (Saturday). */
  days: number[];
  /** What the notification says. Anyone can read it on the lock screen. */
  text: string;
  /** Nothing before this (ms since epoch): it's already done today. */
  notBefore: number;
  /** Nothing from here on (ms since epoch), for something on one day only. */
  until?: number;
}

export interface ReminderStatus {
  /** Notifications are allowed. */
  notifications: boolean;
  /** The phone will be on time. Without this, Android may hold a reminder back for up to an hour. */
  exact: boolean;
}

interface RemindersPlugin {
  set(options: { enabled: boolean; rules: ReminderRule[] }): Promise<{ enabled: boolean }>;
  status(): Promise<ReminderStatus>;
  openExactSettings(): Promise<void>;
}

const Reminders = registerPlugin<RemindersPlugin>('Reminders');

export const GENERIC_REMINDER = 'Something is starting now';

/** One rule for each timed thing in the plan. `sayWhat` puts its name in the notification. */
export function reminderRules(schedule: Schedule, routines: Routine[], now: Date, sayWhat: boolean): ReminderRule[] {
  const doneToday = new Set(todayEntries(schedule, routines, now).filter((e) => e.doneAt !== null).map((e) => e.key));
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  return [
    // Something for one day only is made on that day, so another day's is over.
    ...schedule.items
      .filter((i) => !i.date || i.date === dayKey(now))
      .map((i) => ({ key: `item-${i.id}`, time: i.time, days: i.date ? [now.getDay()] : i.days, once: !!i.date, label: i.label.trim() })),
    ...routines.map((r) => ({ key: `routine-${r.id}`, time: r.scheduleTime ?? '', days: r.days, once: false, label: r.title.trim() })),
  ]
    .filter((e) => e.label && isValidTime(e.time))
    .map((e) => ({
      minutes: minutesOf(e.time),
      days: e.days?.length ? e.days : WEEK,
      text: sayWhat ? e.label : GENERIC_REMINDER,
      notBefore: doneToday.has(e.key) ? tomorrow : 0,
      ...(e.once ? { until: tomorrow } : {}),
    }));
}

/**
 * The same rules as iPhone notifications. Each repeats by itself, daily or
 * weekly. A repeating one can't start later, so for something already done
 * today, today's weekday is a single notification next week instead.
 * ponytail: that weekday then needs RememberMe opened within the week to carry on repeating.
 */
export function iosNotifications(rules: ReminderRule[], now: Date): LocalNotificationSchema[] {
  const today = now.getDay();
  const nextWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7);
  const all = rules.flatMap(({ minutes, days, text, notBefore, until }): Array<{ title: string; schedule: LocalNotificationSchema['schedule'] }> => {
    const at = { hour: Math.floor(minutes / 60), minute: minutes % 60 };
    const doneToday = notBefore > now.getTime();
    if (until) {
      const once = new Date(now.getFullYear(), now.getMonth(), now.getDate(), at.hour, at.minute);
      return doneToday || once <= now ? [] : [{ title: text, schedule: { at: once } }];
    }
    const times =
      days.length === 7 && !doneToday
        ? [at]
        : days.map((d) =>
            d === today && doneToday ? { ...at, month: nextWeek.getMonth() + 1, day: nextWeek.getDate() } : { ...at, weekday: d + 1 },
          );
    return times.map((on) => ({ title: text, schedule: { on } }));
  });
  // Without a sound named, an iPhone stays silent; an unknown name plays the usual one.
  return all.map(({ title, schedule }, id) => ({ id: id + 1, title, body: "Tap to see today's plan.", sound: 'default', schedule }));
}

async function setOnIphone(enabled: boolean, rules: ReminderRule[]): Promise<boolean> {
  await LocalNotifications.cancelAll();
  // Ones from earlier in the day would only confuse.
  await LocalNotifications.removeAllDeliveredNotifications();
  if (!enabled) return false;
  if ((await LocalNotifications.requestPermissions()).display !== 'granted') return false;
  const notifications = iosNotifications(rules, new Date());
  if (notifications.length) await LocalNotifications.schedule({ notifications });
  return true;
}

export function remindersAvailable(): boolean {
  return isNative();
}

/** Resolves false if reminders can't show (e.g. notifications refused). */
export async function setReminders(enabled: boolean, rules: ReminderRule[]): Promise<boolean> {
  if (!isNative()) return false;
  try {
    return isIos() ? await setOnIphone(enabled, rules) : (await Reminders.set({ enabled, rules })).enabled;
  } catch {
    return false;
  }
}

/** Null in a browser, or if the phone couldn't say. */
export async function reminderStatus(): Promise<ReminderStatus | null> {
  if (!isNative()) return null;
  try {
    // An iPhone is always on time.
    if (isIos()) return { notifications: (await LocalNotifications.checkPermissions()).display === 'granted', exact: true };
    return await Reminders.status();
  } catch {
    return null;
  }
}

/** Opens Android's own "Alarms & reminders" page for RememberMe. */
export async function openExactSettings(): Promise<void> {
  if (!isAndroid()) return;
  await Reminders.openExactSettings().catch(() => undefined);
}
