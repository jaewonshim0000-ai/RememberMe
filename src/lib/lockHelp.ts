import { registerPlugin } from '@capacitor/core';
import { isAndroid } from './native';

/**
 * Lock-screen help, Android only: a quiet "Tap for help" notification on the
 * phone's lock screen opens the help screen over the lock screen, in a
 * separate activity (see android/…/LockHelpActivity.java). Anywhere else,
 * every call is a no-op.
 */
interface LockHelpPlugin {
  setEnabled(options: { enabled: boolean }): Promise<{ enabled: boolean }>;
  isOverLock(): Promise<{ overLock: boolean }>;
  requestUnlock(): Promise<void>;
  watchStatus(): Promise<PhoneLockWatch>;
  startWatch(): Promise<void>;
  stopWatch(): Promise<void>;
  openFullScreenSettings(): Promise<void>;
}

/**
 * Help after wrong PINs on the phone's own lock screen (android/…/LockWatchAdmin.java).
 * Android keeps this setting, not RememberMe: only the person holding the phone
 * can turn it on, on Android's own "Activate device admin app?" screen.
 */
export interface PhoneLockWatch {
  /** Android is passing wrong and right unlock attempts to RememberMe. */
  active: boolean;
  /** Notifications are allowed (help opens through one). */
  notifications: boolean;
  /** Full-screen notifications are allowed (Android 14 and later can turn these off). */
  fullScreen: boolean;
}

const LockHelp = registerPlugin<LockHelpPlugin>('LockHelp');

export function lockHelpAvailable(): boolean {
  return isAndroid();
}

/** Shows or removes the notification. Resolves false if it isn't showing (e.g. notifications refused). */
export async function setLockHelp(enabled: boolean): Promise<boolean> {
  if (!isAndroid()) return false;
  try {
    return (await LockHelp.setEnabled({ enabled })).enabled;
  } catch {
    return false;
  }
}

/** True when this copy of the app was opened over the phone's lock screen. */
export async function isOverLock(): Promise<boolean> {
  if (!isAndroid()) return false;
  try {
    return (await LockHelp.isOverLock()).overLock;
  } catch {
    return false;
  }
}

/** Asks the phone to unlock; once it does, the app opens normally. */
export async function requestUnlock(): Promise<void> {
  if (!isAndroid()) return;
  await LockHelp.requestUnlock().catch(() => undefined);
}

/** Null in a browser, or if the phone couldn't say. */
export async function phoneLockWatch(): Promise<PhoneLockWatch | null> {
  if (!isAndroid()) return null;
  try {
    return await LockHelp.watchStatus();
  } catch {
    return null;
  }
}

/** Opens Android's own screen to turn the watch on. Check phoneLockWatch() when the app is back in front. */
export async function startPhoneLockWatch(): Promise<void> {
  if (!isAndroid()) return;
  await LockHelp.startWatch().catch(() => undefined);
}

export async function stopPhoneLockWatch(): Promise<void> {
  if (!isAndroid()) return;
  await LockHelp.stopWatch().catch(() => undefined);
}

export async function openFullScreenSettings(): Promise<void> {
  if (!isAndroid()) return;
  await LockHelp.openFullScreenSettings().catch(() => undefined);
}
