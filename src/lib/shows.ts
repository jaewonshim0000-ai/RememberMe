import { emptyApprovals } from './defaults';
import { DEFAULT_HELP_MESSAGE, helpCardContact } from './preview';
import type { AppData, Approvals } from './types';

/**
 * What can show without the person's numbers, in the groups a Helper chooses
 * between. Each covers one or more of the switches in Approvals; the locked
 * screens themselves still read only those (preview.ts).
 */
export type ShowId = 'you' | 'home' | 'contact' | 'voice' | 'own' | 'day' | 'note' | 'address';

export const SHOWS: readonly ShowId[] = ['you', 'home', 'contact', 'voice', 'own', 'day', 'note', 'address'];
/** "The basics": who they are, where they live, and someone to call. */
export const BASICS: readonly ShowId[] = ['you', 'home', 'contact'];

type Source = Pick<AppData, 'profile' | 'home' | 'contacts' | 'schedule' | 'approvals'>;
type Part = { words: string; saved: boolean; on: boolean };

function parts(d: Source, id: ShowId): Part[] {
  const a = d.approvals;
  const c = helpCardContact(d);
  const theirs = a.contact.id !== null && a.contact.id === c?.id;
  const part = (words: string, value: unknown, on: boolean): Part => ({ words, saved: typeof value === 'string' ? !!value.trim() : !!value, on });
  switch (id) {
    case 'you':
      return [part('name', d.profile.preferredName, a.youName || a.helpCard.name), part('photo', d.profile.photo, a.youPhoto)];
    case 'home':
      return [part('photo', d.home.photo, a.homePhoto), part('door clue', d.home.cue, a.homeCue)];
    case 'contact': {
      const all = [
        part('photo', c?.photo, theirs && a.contact.photo),
        part('Call button', c?.phone, (theirs && a.contact.call) || a.helpCard.contact),
        part('name', c?.name, (theirs && a.contact.name) || a.helpCard.contact),
        part('who they are', c?.relationship, theirs && a.contact.relationship),
      ];
      return all;
    }
    case 'voice':
      return [part('recorded voice', c?.voice, theirs && a.contact.voice)];
    case 'own':
      return [part('recorded voice', d.profile.voice, a.youVoice)];
    case 'day':
      return [part('reminder', d.schedule.lockedCue, a.routineCue)];
    case 'note':
      return [part('note', d.schedule.note?.text, a.note)];
    case 'address':
      return [part('address', d.home.address, a.helpCard.address)];
  }
}

/** Whether anything in a group shows, and which parts: the ones that do, or all it could show while it's off. */
export function showing(d: Source, id: ShowId): { saved: boolean; on: boolean; words: string[] } {
  const saved = parts(d, id).filter((p) => p.saved);
  const shown = saved.filter((p) => p.on);
  return { saved: saved.length > 0, on: shown.length > 0, words: (shown.length ? shown : saved).map((p) => p.words) };
}

/** Turns a whole group on or off. */
export function setShowing(d: Source, id: ShowId, on: boolean): Approvals {
  const a = d.approvals;
  const card = (patch: Partial<Approvals['helpCard']>) => ({ helpCard: { ...a.helpCard, ...patch } });
  const contact = (patch: Partial<Approvals['contact']>) => {
    const c = helpCardContact(d);
    return { contact: { ...(a.contact.id === c?.id ? a.contact : emptyApprovals().contact), id: c?.id ?? null, ...patch } };
  };
  const change: Record<ShowId, () => Partial<Approvals>> = {
    you: () => ({ youName: on, youPhoto: on, ...card({ name: on }) }),
    home: () => ({ homePhoto: on, homeCue: on }),
    contact: () => ({ ...contact({ name: on, relationship: on, photo: on, call: on }), ...card({ contact: on }) }),
    voice: () => contact({ voice: on }),
    own: () => ({ youVoice: on }),
    day: () => ({ routineCue: on }),
    note: () => ({ note: on }),
    address: () => card({ address: on }),
  };
  return tidyApprovals({ ...d, approvals: { ...a, ...change[id]() } });
}

/**
 * Turns off everything with nothing saved to show, so a value added later is
 * never shared by surprise. Every page that changes a value saves this with it.
 */
export function tidyApprovals(d: Source): Approvals {
  const a = d.approvals;
  const c = d.contacts.find((x) => x.id === a.contact.id);
  const text = (value: string | undefined) => !!value?.trim();
  const contact = {
    id: a.contact.id,
    name: a.contact.name && text(c?.name),
    relationship: a.contact.relationship && text(c?.relationship),
    photo: a.contact.photo && !!c?.photo,
    call: a.contact.call && text(c?.phone),
    voice: a.contact.voice && !!c?.voice,
  };
  const anyone = contact.name || contact.relationship || contact.photo || contact.call || contact.voice;
  return {
    youName: a.youName && text(d.profile.preferredName),
    youPhoto: a.youPhoto && !!d.profile.photo,
    youVoice: a.youVoice && !!d.profile.voice,
    homePhoto: a.homePhoto && !!d.home.photo,
    homeCue: a.homeCue && text(d.home.cue),
    contact: anyone ? contact : emptyApprovals().contact,
    routineCue: a.routineCue && text(d.schedule.lockedCue),
    note: a.note && text(d.schedule.note?.text),
    helpCard: {
      message: a.helpCard.message.trim(),
      name: a.helpCard.name && text(d.profile.preferredName),
      contact: a.helpCard.contact && text(helpCardContact(d)?.name),
      address: a.helpCard.address && text(d.home.address),
    },
  };
}

/** The helper's own words on the help message, which show to anyone. Null for the app's own. */
export function ownHelpMessage(a: Approvals): string | null {
  const message = a.helpCard.message.trim();
  return message && message !== DEFAULT_HELP_MESSAGE ? message : null;
}
