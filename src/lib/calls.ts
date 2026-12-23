import { registerPlugin } from '@capacitor/core';
import { isAndroid } from './native';

/**
 * Calling with one tap, Android only (android/…/CallsPlugin.java). Without the
 * phone's permission, calls go through the number pad, which Android never
 * shows while the phone is locked. On an iPhone and in a browser, calls are plain "tel:" links.
 */
interface CallsPlugin {
  status(): Promise<{ allowed: boolean }>;
  allow(): Promise<{ allowed: boolean }>;
  call(options: { phone: string }): Promise<void>;
}

const Calls = registerPlugin<CallsPlugin>('Calls');

export function oneTapAvailable(): boolean {
  return isAndroid();
}

/** Null where there are no one-tap calls, or if the phone couldn't say. */
export async function oneTapCalls(): Promise<boolean | null> {
  if (!isAndroid()) return null;
  try {
    return (await Calls.status()).allowed;
  } catch {
    return null;
  }
}

/** Shows Android's own question. Resolves to the answer. */
export async function allowOneTapCalls(): Promise<boolean> {
  if (!isAndroid()) return false;
  try {
    return (await Calls.allow()).allowed;
  } catch {
    return false;
  }
}

/** False when the link should do the calling, as in a browser. */
export function placeCall(phone: string): boolean {
  if (!isAndroid()) return false;
  void Calls.call({ phone: phone.replace(/[^\d+]/g, '') }).catch(() => undefined);
  return true;
}
