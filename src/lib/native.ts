import { Capacitor } from '@capacitor/core';

/** True inside the Android or iPhone app, false in a browser. */
export function isNative(): boolean {
  return Capacitor.isNativePlatform();
}

/** Lock-screen help and one-tap calls exist only here: iPhones don't let apps do either. */
export function isAndroid(): boolean {
  return Capacitor.getPlatform() === 'android';
}

export function isIos(): boolean {
  return Capacitor.getPlatform() === 'ios';
}
