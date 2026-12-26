import { useEffect, useState } from 'react';
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { isNative } from './native';
import { useStore } from './store';
import type { AppData } from './types';

/**
 * The big button on the phone's Home Screen: "You're Peggy. Tap for help".
 * A widget runs outside the app and can't read what's saved in it, so it is
 * handed the only two things it may ever show, and nothing at all when a
 * helper keeps them private (android/…/HelpWidget.java, ios/App/Widget).
 */
interface HelpWidgetPlugin {
  /** Blank keeps it private. `photo` is a small JPEG in base64. */
  show(options: { name: string; photo: string }): Promise<void>;
  status(): Promise<{ added: boolean }>;
  /** Android only: asks the phone to put it on the Home Screen. */
  add(): Promise<{ asked: boolean }>;
  addListener(event: 'help', fn: () => void): Promise<PluginListenerHandle>;
}

const HelpWidget = registerPlugin<HelpWidgetPlugin>('HelpWidget');

/** Whether it says who they are. Until a helper chooses, only if their name already shows without their numbers. */
export const widgetShowsWho = ({ prefs, approvals }: Pick<AppData, 'prefs' | 'approvals'>) => prefs.widgetWho ?? approvals.youName;

const SIDE = 360;

/** A small square of the photo, from the top where faces are. Blank if there isn't one. */
async function smallPhoto(url: string | null): Promise<string> {
  if (!url) return '';
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
  } catch {
    return '';
  }
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIDE;
  const { naturalWidth: w, naturalHeight: h } = img;
  const side = Math.min(w, h);
  canvas.getContext('2d')?.drawImage(img, (w - side) / 2, (h - side) * 0.3, side, side, 0, 0, SIDE, SIDE);
  return canvas.toDataURL('image/jpeg', 0.85).split(',')[1] ?? '';
}

/** Keeps the Home Screen button in step with what's saved. */
export function useWidgetSync() {
  const { ready, data, mediaUrl } = useStore();
  const who = data.setup.mode === 'real' && widgetShowsWho(data);
  const name = who ? data.profile.preferredName.trim() : '';
  const photo = who ? (data.profile.photo?.id ?? '') : '';
  useEffect(() => {
    if (!ready || !isNative()) return;
    let live = true;
    void (photo ? mediaUrl(photo).then(smallPhoto) : Promise.resolve(''))
      .then((small) => (live ? HelpWidget.show({ name, photo: small }) : undefined))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [ready, name, photo, mediaUrl]);
}

/** Whether it's on the Home Screen, checked again each time the app comes back. Null in a browser. */
export function useWidgetAdded(): boolean | null {
  const [added, setAdded] = useState<boolean | null>(isNative() ? false : null);
  useEffect(() => {
    if (!isNative()) return;
    const check = () => void HelpWidget.status().then((s) => setAdded(s.added), () => undefined);
    check();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, []);
  return added;
}

/** False if the phone can't put it there by itself, so it has to be done by hand. */
export async function addWidget(): Promise<boolean> {
  return HelpWidget.add().then((r) => r.asked, () => false);
}

/** Runs `open` when the button is tapped, including the tap that opened the app. */
export function onWidgetTap(open: () => void): void {
  if (!isNative()) return;
  void HelpWidget.addListener('help', () => {
    // After a long time away the app locks as it comes back. Help opens after that, not under it.
    if (document.visibilityState === 'visible') setTimeout(open);
    else document.addEventListener('visibilitychange', () => setTimeout(open), { once: true });
  }).catch(() => undefined);
}
