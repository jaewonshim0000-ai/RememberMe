import type { Backend, CollectionName, KvKey, SliceWrite } from './db';
import {
  defaultAssistant,
  defaultPrefs,
  emptyAppData,
  emptyApprovals,
  emptyPlace,
  emptyProfile,
  emptySchedule,
  emptySecurity,
  emptyWellbeing,
  newSetup,
} from './defaults';
import type { BackupContents } from './backup';
import type { AppData, Approvals, AudioRef, MediaId, MediaRecord, PhotoRef, Security, SetupState } from './types';

interface Meta {
  seeded: boolean;
  version: number;
}

const META_VERSION = 2;

/** Every media id referenced by the data. */
export function mediaRefs(data: AppData): MediaId[] {
  const ids: MediaId[] = [];
  const add = (ref: PhotoRef | AudioRef | null) => {
    if (ref) ids.push(ref.id);
  };
  add(data.profile.photo);
  add(data.profile.voice);
  data.profile.chapters?.forEach((c) => (add(c.photo), c.stories?.forEach((s) => add(s.audio))));
  add(data.home.photo);
  data.home.spaces.forEach((s) => add(s.photo));
  data.contacts.forEach((c) => (add(c.photo), add(c.voice)));
  data.routines.forEach((r) => r.steps.forEach((s) => (add(s.photo), add(s.audio))));
  data.memories.forEach((m) => (add(m.photo), add(m.audio), m.stories?.forEach((s) => add(s.audio))));
  data.songs.forEach((s) => (add(s.photo), add(s.audio)));
  return Array.from(new Set(ids));
}

export type Slice = keyof AppData;
const COLLECTION_SLICES: ReadonlySet<Slice> = new Set<Slice>(['contacts', 'routines', 'memories', 'songs']);
export const ALL_SLICES: Slice[] = [
  'profile', 'home', 'contacts', 'schedule', 'routines', 'memories', 'songs', 'approvals', 'prefs', 'security', 'setup',
  'wellbeing', 'assistant',
];

export function writesFor(data: AppData, slices: Slice[]): SliceWrite {
  const writes: Required<SliceWrite> = { kv: {}, collections: {} };
  for (const slice of slices) {
    if (COLLECTION_SLICES.has(slice)) {
      writes.collections[slice as CollectionName] = data[slice as CollectionName];
    } else {
      writes.kv[slice as KvKey] = data[slice];
    }
  }
  return writes;
}

function normaliseApprovals(stored: Partial<Approvals> | undefined): Approvals {
  const base = emptyApprovals();
  return {
    ...base,
    ...stored,
    contact: { ...base.contact, ...(stored?.contact ?? {}) },
    helpCard: { ...base.helpCard, ...(stored?.helpCard ?? {}) },
  };
}

const byOrder = <T extends { order: number }>(a: T, b: T) => a.order - b.order;

export async function writeAll(backend: Backend, data: AppData): Promise<void> {
  const writes = writesFor(data, ALL_SLICES);
  writes.kv = { ...writes.kv, meta: { seeded: true, version: META_VERSION } satisfies Meta };
  await backend.write(writes);
}

export async function loadAppData(backend: Backend): Promise<AppData> {
  const meta = await backend.getKV<Meta>('meta');
  const setup = await backend.getKV<SetupState>('setup');
  // A new install, or one still holding the made-up family that early versions came with.
  // (Saved before there was a set-up at all: kept, and set-up starts from it.)
  if (!meta?.seeded || (setup?.mode as string) === 'sample') return eraseEverything(backend);

  const [profile, home, schedule, approvals, prefs, security, contacts, routines, memories, songs, wellbeing, assistant] = await Promise.all([
    backend.getKV<AppData['profile']>('profile'),
    backend.getKV<AppData['home']>('home'),
    backend.getKV<AppData['schedule']>('schedule'),
    backend.getKV<Approvals>('approvals'),
    backend.getKV<AppData['prefs']>('prefs'),
    backend.getKV<Security>('security'),
    backend.getAll<AppData['contacts'][number]>('contacts'),
    backend.getAll<AppData['routines'][number]>('routines'),
    backend.getAll<AppData['memories'][number]>('memories'),
    backend.getAll<AppData['songs'][number]>('songs'),
    backend.getKV<AppData['wellbeing']>('wellbeing'),
    backend.getKV<AppData['assistant']>('assistant'),
  ]);

  return {
    profile: { ...emptyProfile(), ...profile },
    home: { ...emptyPlace(), ...home },
    schedule: { ...emptySchedule(), ...schedule },
    approvals: normaliseApprovals(approvals),
    prefs: { ...defaultPrefs(), ...prefs },
    security: { ...emptySecurity(), ...security },
    setup: { ...newSetup(), ...setup },
    // Contacts saved before voice messages existed have no voice field.
    contacts: contacts.map((c) => ({ ...c, voice: c.voice ?? null })).sort(byOrder),
    routines: [...routines].sort(byOrder),
    memories: [...memories].sort(byOrder),
    songs: [...songs].sort(byOrder),
    // Saved before "What helps" and Have a chat existed: start them empty and off.
    wellbeing: { ...emptyWellbeing(), ...wellbeing },
    assistant: { ...defaultAssistant(), ...assistant },
  };
}

/** Deletes everything and starts with a blank profile and an empty locked preview. */
export async function eraseEverything(backend: Backend): Promise<AppData> {
  await backend.clearAll();
  const data = emptyAppData();
  await writeAll(backend, data);
  return data;
}

/**
 * Removes stored media that no record references any more. Ids in `protect`
 * (for example, a photo chosen in a form that has not been saved yet) are kept.
 */
export async function collectGarbage(
  backend: Backend,
  data: AppData,
  protect: ReadonlySet<MediaId> = new Set(),
): Promise<MediaId[]> {
  const referenced = new Set(mediaRefs(data));
  const stale = (await backend.listMediaIds()).filter((id) => !referenced.has(id) && !protect.has(id));
  await backend.deleteMedia(stale);
  return stale;
}

/** Everything a backup needs: all data, plus each stored media record the data refers to. */
export async function collectBackup(backend: Backend, data: AppData): Promise<BackupContents> {
  const media: MediaRecord[] = [];
  for (const id of mediaRefs(data)) {
    const record = await backend.getMedia(id);
    if (record) media.push(record);
  }
  return { data, media };
}

export async function estimateBackupBytes(backend: Backend, data: AppData): Promise<number> {
  const { media } = await collectBackup(backend, data);
  return JSON.stringify(data).length + media.reduce((n, m) => n + m.blob.size, 0);
}

/**
 * Replaces everything with a backup. Media goes first and the data plus meta
 * last, so an interrupted restore looks like a new install and can be retried.
 */
export async function restoreBackupContents(backend: Backend, { data, media }: BackupContents): Promise<AppData> {
  await backend.clearAll();
  for (const m of media) await backend.putMedia(m);
  // Backups made before "What helps" and Have a chat have neither slice.
  await writeAll(backend, {
    ...data,
    wellbeing: { ...emptyWellbeing(), ...data.wellbeing },
    assistant: { ...defaultAssistant(), ...data.assistant },
    setup: { ...data.setup, mode: 'real', wizardStep: null },
  });
  return loadAppData(backend);
}
