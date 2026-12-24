import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { IdbBackend, MemoryBackend, openIdb, type Backend } from '../lib/db';
import { buildLockedPreview, isPreviewEmpty } from '../lib/preview';
import {
  collectGarbage,
  eraseEverything,
  loadAppData,
  mediaRefs,
  writesFor,
} from '../lib/repo';
import { familyData, seedFamily } from './family';

async function freshIdb(): Promise<Backend> {
  return new IdbBackend(await openIdb(new IDBFactory()));
}

describe('IndexedDB storage', () => {
  it('a new install starts empty, in new mode', async () => {
    const backend = await freshIdb();
    const first = await loadAppData(backend);
    expect(first.setup).toEqual({ mode: 'new', wizardStep: 1, lastBackupAt: null });
    expect(first.security).toEqual({ personPin: null, helperPin: null, lockEnabled: true, lockHelp: true });
    // Sudden sound can unsettle; a helper turns background music on in Helper setup.
    expect(first.prefs.backgroundMusic).toBe(false);
    expect(first.profile.preferredName).toBe('');
    expect(first.contacts).toEqual([]);
    expect(isPreviewEmpty(buildLockedPreview(first))).toBe(true);
    expect(await backend.listMediaIds()).toEqual([]);
    expect(await loadAppData(backend)).toEqual(first);
  });

  it('a set-up phone opens with everything it saved', async () => {
    const backend = await freshIdb();
    expect(await loadAppData(backend)).toMatchObject({ setup: { mode: 'new' } });
    const saved = await seedFamily(backend);
    expect(await loadAppData(backend)).toEqual(saved);
  });

  it('a phone that still has the made-up family from early versions starts empty', async () => {
    const backend = await freshIdb();
    const data = await seedFamily(backend);
    const writes = writesFor(data, ['setup']);
    writes.kv = { setup: { ...data.setup, mode: 'sample' } };
    await backend.write(writes);
    const loaded = await loadAppData(backend);
    expect(loaded.setup.mode).toBe('new');
    expect(loaded.contacts).toEqual([]);
    expect(await backend.listMediaIds()).toEqual([]);
  });

  it('persists a changed slice atomically', async () => {
    const backend = await freshIdb();
    const data = await seedFamily(backend, []);
    const next = { ...data, approvals: { ...data.approvals, homeCue: false }, contacts: data.contacts.slice(0, 1) };
    await backend.write(writesFor(next, ['approvals', 'contacts']));
    const loaded = await loadAppData(backend);
    expect(loaded.approvals.homeCue).toBe(false);
    expect(loaded.contacts).toHaveLength(1);
    expect(buildLockedPreview(loaded).home.cue).toBeNull();
  });

  it('erasing leaves an empty locked preview and no data', async () => {
    const backend = await freshIdb();
    await seedFamily(backend, []);
    const erased = await eraseEverything(backend);
    expect(isPreviewEmpty(buildLockedPreview(erased))).toBe(true);
    expect(erased.setup.mode).toBe('new');
    const loaded = await loadAppData(backend);
    expect(loaded.contacts).toEqual([]);
    expect(loaded.profile.preferredName).toBe('');
  });
});

describe('database upgrade', () => {
  it('opens a version 1 database, keeps its data, and adds the songs store', async () => {
    const factory = new IDBFactory();
    await new Promise<void>((resolve, reject) => {
      const req = factory.open('familiar-place', 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        db.createObjectStore('kv');
        for (const name of ['contacts', 'routines', 'memories', 'media']) db.createObjectStore(name, { keyPath: 'id' });
      };
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction(['kv', 'contacts'], 'readwrite');
        tx.objectStore('kv').put({ seeded: true, version: 1 }, 'meta');
        tx.objectStore('kv').put({ preferredName: 'Ada', photo: null, intro: '', details: [], voice: null }, 'profile');
        tx.objectStore('contacts').put({ id: 'c1', name: 'Lee', relationship: 'Friend', photo: null, phone: '1', primary: true, order: 0 });
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });

    const backend = new IdbBackend(await openIdb(factory));
    const data = await loadAppData(backend);
    expect(data.profile.preferredName).toBe('Ada');
    // Saved before there was a set-up: nothing is lost, and set-up starts from it.
    expect(data.setup).toMatchObject({ mode: 'new', wizardStep: 1 });
    // Saved before lock-screen help existed: it gets the default.
    expect(data.security.lockHelp).toBe(true);
    // Saved before the note and the help card existed: they get their defaults.
    expect(data.schedule.note).toBeNull();
    expect(data.approvals.note).toBe(false);
    expect(data.approvals.helpCard).toEqual({ message: '', name: false, contact: false, address: false });
    expect(data.contacts.map((c) => c.name)).toEqual(['Lee']);
    // Contacts saved before voice messages existed get an empty message.
    expect(data.contacts[0].voice).toBeNull();
    expect(data.songs).toEqual([]);
    const song = { id: 's1', title: 'Song', artist: '', note: '', photo: null, audio: null, order: 0 };
    await backend.write(writesFor({ ...data, songs: [song] }, ['songs']));
    expect((await loadAppData(backend)).songs.map((x) => x.title)).toEqual(['Song']);
  });
});

describe('media', () => {
  it('keeps references to media that was stored', async () => {
    const backend = new MemoryBackend();
    const data = await seedFamily(backend);
    expect(mediaRefs(data)).toContain('demo-maya');
    expect(mediaRefs(data)).toEqual(
      expect.arrayContaining(['demo-song-waltz', 'demo-song-lullaby', 'demo-record-player', 'demo-maya-message', 'demo-sam-message']),
    );
    expect(data.contacts[0].photo?.id).toBe('demo-maya');
  });

  it('cleans up unreferenced media but keeps protected ids', async () => {
    const backend = new MemoryBackend();
    const data = await seedFamily(backend);
    await backend.putMedia({ id: 'orphan', blob: new Blob(['o']), mime: 'image/png', createdAt: 0 });
    await backend.putMedia({ id: 'draft', blob: new Blob(['d']), mime: 'image/png', createdAt: 0 });
    const withoutMemories = { ...data, memories: [], songs: data.songs.filter((s) => s.id !== 'song-lullaby') };
    const removed = await collectGarbage(backend, withoutMemories, new Set(['draft']));
    expect(removed).toContain('orphan');
    expect(removed).toContain('demo-cat');
    // Peggy's life story still uses the beach photo.
    expect(removed).not.toContain('demo-beach');
    expect(removed).toContain('demo-song-lullaby');
    expect(removed).not.toContain('demo-song-waltz');
    expect(removed).not.toContain('draft');
    expect(removed).not.toContain('demo-maya');
    expect(await backend.getMedia('draft')).toBeDefined();
    expect(await backend.getMedia('orphan')).toBeUndefined();
  });

  it('erasing deletes all stored media', async () => {
    const backend = new MemoryBackend();
    await seedFamily(backend);
    await backend.putMedia({ id: 'mine', blob: new Blob(['m']), mime: 'image/png', createdAt: 0 });
    await eraseEverything(backend);
    expect(await backend.listMediaIds()).toEqual([]);
  });
});

describe('life story media', () => {
  it('counts chapter photos and stories as in use', () => {
    const data = familyData();
    const [first] = data.profile.chapters!;
    first.photo = { id: 'chapter-photo', alt: '' };
    first.stories = [
      { audio: { id: 'told-1', transcript: '' }, at: 1 },
      { audio: { id: 'told-2', transcript: '' }, at: 2 },
    ];
    expect(mediaRefs(data)).toEqual(expect.arrayContaining(['chapter-photo', 'told-1', 'told-2']));
  });
});
