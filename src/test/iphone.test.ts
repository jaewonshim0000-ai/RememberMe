import { beforeEach, describe, expect, it, vi } from 'vitest';

/** The plugin's files, by path. Like the real one, renaming replaces and missing files have a code. */
const phone = vi.hoisted(() => ({
  files: new Map<string, string>(),
  crashBefore: null as null | 'rename',
  allowed: true,
  scheduled: [] as unknown[],
  cancelled: 0,
}));
vi.mock('../lib/native', () => ({ isNative: () => true, isAndroid: () => false, isIos: () => true }));
vi.mock('@capacitor/filesystem', () => {
  const missing = () => Object.assign(new Error('does not exist'), { code: 'OS-PLUG-FILE-0008' });
  const { files } = phone;
  const under = (path: string) => [...files.keys()].filter((f) => f.startsWith(`${path}/`));
  return {
    Directory: { Cache: 'CACHE', LibraryNoCloud: 'LIBRARY_NO_CLOUD' },
    Encoding: { UTF8: 'utf8' },
    Filesystem: {
      readdir: async ({ path }: { path: string }) => {
        if (!under(path).length) throw missing();
        return { files: [...new Set(under(path).map((f) => f.slice(path.length + 1).split('/')[0]))].map((name) => ({ name })) };
      },
      readFile: async ({ path }: { path: string }) => {
        if (!files.has(path)) throw missing();
        return { data: files.get(path)! };
      },
      writeFile: async ({ path, data, directory }: { path: string; data: string; directory: string }) => {
        expect(directory).toBe('LIBRARY_NO_CLOUD'); // never iCloud
        files.set(path, data);
      },
      rename: async ({ from, to }: { from: string; to: string }) => {
        if (phone.crashBefore === 'rename') throw new Error('The phone ran out of battery');
        files.set(to, files.get(from)!);
        files.delete(from);
      },
      deleteFile: async ({ path }: { path: string }) => {
        if (!files.delete(path)) throw missing();
      },
      rmdir: async ({ path }: { path: string }) => {
        if (!under(path).length) throw missing();
        for (const f of under(path)) files.delete(f);
      },
    },
  };
});
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    cancelAll: async () => void phone.cancelled++,
    removeAllDeliveredNotifications: async () => undefined,
    requestPermissions: async () => ({ display: phone.allowed ? 'granted' : 'denied' }),
    checkPermissions: async () => ({ display: phone.allowed ? 'granted' : 'denied' }),
    schedule: async ({ notifications }: { notifications: unknown[] }) => void (phone.scheduled = notifications),
  },
}));

import { blobBytes } from '../lib/backup';
import { oneTapCalls, placeCall } from '../lib/calls';
import { openBackend } from '../lib/db';
import { FileBackend } from '../lib/files';
import { getVoiceInput } from '../lib/listen';
import { lockHelpAvailable } from '../lib/lockHelp';
import { iosNotifications, reminderStatus, setReminders } from '../lib/reminders';
import { eraseEverything, fetchDemoMedia, loadAppData, seedSample, writesFor } from '../lib/repo';

const DATA = 'rememberme/data.json';
const NEXT = 'rememberme/data.next.json';

beforeEach(() => {
  phone.files.clear();
  Object.assign(phone, { crashBefore: null, allowed: true, scheduled: [], cancelled: 0 });
});

describe('saving on an iPhone', () => {
  const photo = { id: 'media-1', blob: new Blob([new Uint8Array([0, 255, 7])], { type: 'image/jpeg' }), mime: 'image/jpeg', createdAt: 5 };

  it('starts empty, and keeps everything for the next time the app opens', async () => {
    const backend = await openBackend();
    expect(backend).toBeInstanceOf(FileBackend);
    expect((await loadAppData(backend)).setup.mode).toBe('new');
    const saved = await seedSample(backend, async (b) => {
      await b.putMedia({ ...photo, id: 'demo-maya' });
      return new Set(['demo-maya']);
    });
    const reopened = await openBackend();
    expect(await loadAppData(reopened)).toEqual(saved);
    const back = await reopened.getMedia('demo-maya');
    expect(back).toMatchObject({ id: 'demo-maya', mime: 'image/jpeg', createdAt: 5 });
    expect([...(await blobBytes(back!.blob))]).toEqual([0, 255, 7]);
    expect(back!.blob.type).toBe('image/jpeg');
  });

  it("keeps the sample family's recordings, which arrive there without a status", async () => {
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.includes('sam-message')) throw new TypeError('Load failed'); // how a missing file looks there
      const sound = url.endsWith('.wav');
      return { ok: !sound, status: sound ? 0 : 200, arrayBuffer: async () => new Uint8Array([1, 2]).buffer };
    });
    const { contacts, songs } = await seedSample(new FileBackend(), fetchDemoMedia).finally(() => vi.unstubAllGlobals());
    expect(contacts.map((c) => c.voice?.id)).toEqual(['demo-maya-message', undefined, undefined]);
    expect(songs.some((s) => s.audio)).toBe(true);
  });

  it('keeps the last good copy if a save is cut short', async () => {
    const backend = new FileBackend();
    await backend.write({ kv: { profile: { name: 'Peggy' } } });
    phone.crashBefore = 'rename';
    await expect(backend.write({ kv: { profile: { name: 'Half sav' } } })).rejects.toThrow();
    // What the app shows next is what's really saved.
    expect(await backend.getKV('profile')).toEqual({ name: 'Peggy' });
    phone.files.set(NEXT, '{"kv":{"prof');
    expect(await new FileBackend().getKV('profile')).toEqual({ name: 'Peggy' });
  });

  it('recovers the new copy if it was cut short halfway through the swap', async () => {
    await new FileBackend().write({ kv: { profile: { name: 'Peggy' } } });
    phone.files.set(NEXT, phone.files.get(DATA)!);
    phone.files.delete(DATA);
    expect(await new FileBackend().getKV('profile')).toEqual({ name: 'Peggy' });
    // Only the very first save can leave part of a file and nothing else.
    phone.files.set(NEXT, '{"kv":');
    expect(await new FileBackend().getKV('profile')).toBeUndefined();
  });

  it('never hands out its own copy to be changed by accident', async () => {
    const backend = new FileBackend();
    await backend.write({ collections: { contacts: [{ id: 'a' }] } });
    (await backend.getAll<{ id: string }>('contacts'))[0].id = 'changed';
    expect(await backend.getAll('contacts')).toEqual([{ id: 'a' }]);
  });

  it('deletes photos and recordings, and erases everything', async () => {
    const backend = new FileBackend();
    await backend.putMedia(photo);
    await backend.putMedia({ ...photo, id: 'media-2' });
    await backend.deleteMedia(['media-1', 'already-gone']);
    expect(await backend.listMediaIds()).toEqual(['media-2']);
    expect(await backend.getMedia('media-1')).toBeUndefined();
    const data = await loadAppData(backend);
    await backend.write(writesFor(data, ['profile', 'contacts']));
    await eraseEverything(backend);
    expect(await backend.listMediaIds()).toEqual([]);
    expect((await loadAppData(new FileBackend())).setup.mode).toBe('new');
  });
});

describe('reminders on an iPhone', () => {
  const monday = new Date(2026, 10, 16, 9, 0);
  const lunch = { minutes: 12 * 60 + 30, days: [0, 1, 2, 3, 4, 5, 6], text: 'Lunch', notBefore: 0 };
  it('rings once, today, for something on one day only', () => {
    const until = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 1).getTime();
    const visit = { ...lunch, days: [monday.getDay()], until };
    const at = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate(), Math.floor(lunch.minutes / 60), lunch.minutes % 60);
    const morning = new Date(at.getTime() - 60_000);
    expect(iosNotifications([visit], morning).map((n) => n.schedule)).toEqual([{ at }]);
    // Once it has started, or is done, there's nothing left to ring for.
    expect(iosNotifications([visit], at)).toEqual([]);
    expect(iosNotifications([{ ...visit, notBefore: until }], morning)).toEqual([]);
  });

  const times = (rule: typeof lunch) => iosNotifications([rule], monday).map((n) => n.schedule!.on);

  it('repeats daily, or on its days', () => {
    expect(times(lunch)).toEqual([{ hour: 12, minute: 30 }]);
    // An iPhone counts Sunday as 1.
    expect(times({ ...lunch, days: [0, 3] })).toEqual([{ hour: 12, minute: 30, weekday: 1 }, { hour: 12, minute: 30, weekday: 4 }]);
  });

  it('skips today for something already ticked off', () => {
    const done = times({ ...lunch, notBefore: new Date(2026, 10, 17).getTime() });
    expect(done).toHaveLength(7);
    expect(done).toContainEqual({ hour: 12, minute: 30, month: 11, day: 23 });
    expect(done).not.toContainEqual(expect.objectContaining({ weekday: 2 }));
    expect(times({ ...lunch, days: [3], notBefore: new Date(2026, 10, 17).getTime() })).toEqual([{ hour: 12, minute: 30, weekday: 4 }]);
  });

  it('replaces the old ones, makes a sound, and stays off if refused', async () => {
    expect(await setReminders(true, [lunch, { ...lunch, days: [1] }])).toBe(true);
    expect(phone.cancelled).toBe(1);
    expect(phone.scheduled).toMatchObject([{ id: 1, title: 'Lunch', sound: 'default' }, { id: 2 }]);
    expect(await reminderStatus()).toEqual({ notifications: true, exact: true });
    phone.allowed = false;
    phone.scheduled = [];
    expect(await setReminders(true, [lunch])).toBe(false);
    expect(await setReminders(false, [])).toBe(false);
    expect(phone.scheduled).toEqual([]);
    expect(phone.cancelled).toBe(3);
  });
});

it('offers nothing an iPhone does not allow', async () => {
  expect(lockHelpAvailable()).toBe(false);
  expect(await oneTapCalls()).toBeNull();
  expect(placeCall('07700 900123')).toBe(false); // the tel: link calls instead
  expect(await getVoiceInput()).toBeNull();
});
