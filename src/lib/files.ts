import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { blobBytes } from './backup';
import type { Backend, CollectionName, KvKey, SliceWrite } from './db';
import { fromBase64, toBase64 } from './pin';
import type { MediaId, MediaRecord } from './types';

/**
 * Storage for the iPhone app, as the app's own private files. iOS may clear a
 * web view's IndexedDB when the phone runs low on space, and its connection can
 * be lost after hours in the background (WebKit bug 277615). It never clears
 * files here, and this directory stays out of iCloud backups.
 */
const directory = Directory.LibraryNoCloud;
const ROOT = 'rememberme';
const DATA = 'data.json';
/** Written in full first, then takes DATA's place, so a crash can't leave half a file. */
const NEXT = 'data.next.json';

interface Doc {
  kv: Partial<Record<KvKey, unknown>>;
  collections: Partial<Record<CollectionName, Array<{ id: string }>>>;
}

const mediaPath = (id: MediaId) => `${ROOT}/media/${encodeURIComponent(id)}`;

/** The plugin's code for "no such file or folder". */
const isMissing = (e: unknown) => (e as { code?: string } | null)?.code === 'OS-PLUG-FILE-0008';

async function unlessMissing<T>(work: Promise<T>, otherwise: T): Promise<T> {
  try {
    return await work;
  } catch (e) {
    if (isMissing(e)) return otherwise;
    throw e;
  }
}

async function names(path: string): Promise<string[]> {
  return (await unlessMissing(Filesystem.readdir({ path, directory }), { files: [] })).files.map((f) => f.name);
}

async function read(path: string): Promise<string> {
  return (await Filesystem.readFile({ path, directory, encoding: Encoding.UTF8 })).data as string;
}

async function write(path: string, data: string): Promise<void> {
  await Filesystem.writeFile({ path, data, directory, encoding: Encoding.UTF8, recursive: true });
}

async function load(): Promise<Doc> {
  const found = await names(ROOT);
  if (found.includes(DATA)) return JSON.parse(await read(`${ROOT}/${DATA}`)) as Doc;
  if (found.includes(NEXT)) {
    // Interrupted just before NEXT took DATA's place, or partway through the very first save.
    try {
      return JSON.parse(await read(`${ROOT}/${NEXT}`)) as Doc;
    } catch (e) {
      if (!(e instanceof SyntaxError)) throw e;
    }
  }
  return { kv: {}, collections: {} };
}

/** The store saves one thing at a time, so writes here never overlap. */
export class FileBackend implements Backend {
  readonly persistent = true;
  private doc: Promise<Doc> | null = null;

  /** Read from the file once. A failed read is tried again next time. */
  private current(): Promise<Doc> {
    if (!this.doc) {
      const loading = load();
      this.doc = loading;
      loading.catch(() => {
        if (this.doc === loading) this.doc = null;
      });
    }
    return this.doc;
  }

  // Copies, as IndexedDB gives.
  async getKV<T>(key: KvKey): Promise<T | undefined> {
    return structuredClone((await this.current()).kv[key]) as T | undefined;
  }

  async getAll<T>(name: CollectionName): Promise<T[]> {
    return structuredClone((await this.current()).collections[name] ?? []) as T[];
  }

  async write(writes: SliceWrite): Promise<void> {
    const old = await this.current();
    const json = JSON.stringify({ kv: { ...old.kv, ...writes.kv }, collections: { ...old.collections, ...writes.collections } });
    await write(`${ROOT}/${NEXT}`, json);
    await Filesystem.rename({ from: `${ROOT}/${NEXT}`, to: `${ROOT}/${DATA}`, directory, toDirectory: directory });
    this.doc = Promise.resolve(JSON.parse(json) as Doc);
  }

  // A crash partway through leaves a file nothing refers to, which the next cleanup removes.
  async putMedia({ id, blob, mime, createdAt }: MediaRecord): Promise<void> {
    await write(mediaPath(id), JSON.stringify({ mime, createdAt, data: toBase64(await blobBytes(blob)) }));
  }

  async getMedia(id: MediaId): Promise<MediaRecord | undefined> {
    const text = await unlessMissing<string | null>(read(mediaPath(id)), null);
    if (text === null) return undefined;
    const { mime, createdAt, data } = JSON.parse(text) as { mime: string; createdAt: number; data: string };
    return { id, mime, createdAt, blob: new Blob([fromBase64(data)], { type: mime }) };
  }

  async listMediaIds(): Promise<MediaId[]> {
    return (await names(`${ROOT}/media`)).map(decodeURIComponent);
  }

  async deleteMedia(ids: MediaId[]): Promise<void> {
    for (const id of ids) await unlessMissing(Filesystem.deleteFile({ path: mediaPath(id), directory }), undefined);
  }

  async clearAll(): Promise<void> {
    await unlessMissing(Filesystem.rmdir({ path: ROOT, directory, recursive: true }), undefined);
    this.doc = null;
  }
}
