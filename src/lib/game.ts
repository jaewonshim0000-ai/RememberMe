import type { AppData, GameCards, PhotoRef } from './types';

/**
 * Photo match: a gentle pairs game. No timer, no score and no way to lose.
 * Pure functions, so the rules are easy to test.
 */

export interface GamePicture {
  key: string;
  label: string;
  /** One of the person's own stored photos… */
  photo?: PhotoRef;
  /** …or a picture bundled with the app. */
  src?: string;
  /** Where to see more of it. Bundled pictures have nowhere to go. */
  path?: string;
}

/** Everyday pictures bundled in public/pictures/, used when there aren't enough personal photos. Never people. */
export const FALLBACK_PICTURES: ReadonlyArray<{ file: string; label: string }> = [
  { file: 'cat.svg', label: 'A cat' },
  { file: 'piano.svg', label: 'A piano' },
  { file: 'garden.svg', label: 'A garden' },
  { file: 'beach.svg', label: 'The beach' },
  { file: 'keys.svg', label: 'Keys' },
  { file: 'record-player.svg', label: 'A record player' },
  { file: 'kitchen.svg', label: 'A kitchen' },
  { file: 'jacket.svg', label: 'A jacket' },
  { file: 'bag.svg', label: 'A bag' },
  { file: 'front-door.svg', label: 'A front door' },
];

export const GAME_SIZES: readonly GameCards[] = [4, 6, 8];

/** The person's own photos, each with its name or caption. */
export function personalPictures(data: AppData): GamePicture[] {
  const out: GamePicture[] = [];
  const seen = new Set<string>();
  const add = (photo: PhotoRef | null, label: string, path: string) => {
    const text = label.trim();
    if (!photo || !text || seen.has(photo.id)) return;
    seen.add(photo.id);
    out.push({ key: `photo:${photo.id}`, label: text, photo, path });
  };
  add(data.profile.photo, data.profile.preferredName, '/you');
  data.contacts.forEach((c) => add(c.photo, c.name, `/family/${c.id}?from=today`));
  data.memories.forEach((m) => add(m.photo, m.title, `/memories/${m.id}`));
  add(data.home.photo, data.home.label, '/home');
  data.home.spaces.forEach((s) => add(s.photo, s.label, `/home/places/${s.id}`));
  data.songs.forEach((s) => add(s.photo, s.title, `/music/${s.id}`));
  return out;
}

export function fallbackPictures(base: string): GamePicture[] {
  return FALLBACK_PICTURES.map((p) => ({ key: `picture:${p.file}`, label: p.label, src: `${base}pictures/${p.file}` }));
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export interface GameCard {
  /** Position-independent id for React keys. */
  id: string;
  picture: GamePicture;
}

/** Picks as many personal photos as it can (at random), fills up with bundled pictures, then deals each twice. */
export function buildDeck(
  personal: GamePicture[],
  fallback: GamePicture[],
  cards: GameCards,
  random: () => number = Math.random,
): GameCard[] {
  const pairs = cards / 2;
  const chosen = shuffle(personal, random).slice(0, pairs);
  for (const f of shuffle(fallback, random)) {
    if (chosen.length >= pairs) break;
    chosen.push(f);
  }
  const deck = chosen.flatMap((picture) => [
    { id: `${picture.key}#a`, picture },
    { id: `${picture.key}#b`, picture },
  ]);
  return shuffle(deck, random);
}

export interface GameState {
  cards: GameCard[];
  /** Face-up cards that aren't matched yet (at most two). */
  open: number[];
  matched: number[];
}

export function newGame(cards: GameCard[]): GameState {
  return { cards, open: [], matched: [] };
}

export interface FlipResult {
  state: GameState;
  /** The picture just matched, to announce and read aloud. */
  matched: GamePicture | null;
}

/**
 * Turns a card over. A matching pair stays face up. Two different cards stay
 * face up until the next tap, which turns them back and turns over the new one.
 */
export function flipCard(state: GameState, index: number): FlipResult {
  if (index < 0 || index >= state.cards.length) return { state, matched: null };
  if (state.matched.includes(index) || state.open.includes(index)) return { state, matched: null };
  const open = state.open.length >= 2 ? [index] : [...state.open, index];
  if (open.length === 2) {
    const [a, b] = open;
    if (state.cards[a].picture.key === state.cards[b].picture.key) {
      return { state: { ...state, open: [], matched: [...state.matched, a, b] }, matched: state.cards[a].picture };
    }
  }
  return { state: { ...state, open }, matched: null };
}

export function isFinished(state: GameState): boolean {
  return state.cards.length > 0 && state.matched.length === state.cards.length;
}

export function isFaceUp(state: GameState, index: number): boolean {
  return state.open.includes(index) || state.matched.includes(index);
}
