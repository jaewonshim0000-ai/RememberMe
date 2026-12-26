import type { AppMode, Mood, TileId } from './types';

export type RouteName =
  | 'lock'
  | 'help'
  | 'locked-tile'
  | 'today'
  | 'enjoy'
  | 'better'
  | 'home'
  | 'places'
  | 'family'
  | 'contact'
  | 'you'
  | 'story'
  | 'routine'
  | 'routine-play'
  | 'memories'
  | 'show'
  | 'music'
  | 'song'
  | 'setup'
  | 'welcome'
  | 'needs'
  | 'card'
  | 'play'
  | 'game'
  | 'sayings'
  | 'breathe'
  | 'chat'
  | 'start'
  | 'not-found';

export const SETUP_SECTIONS = [
  'note',
  'insights',
  'pages',
  'routine',
  'plan',
  'family',
  'home',
  'memories',
  'music',
  'you',
  'card',
  'chat',
  'settings',
  'opening',
  'widget',
  'iphone',
  'privacy',
  'words',
  'reminders',
  'backup',
  'again',
  'done',
] as const;
export type SetupSection = (typeof SETUP_SECTIONS)[number];

export interface Route {
  name: RouteName;
  /** Normalised path including any query string. */
  path: string;
  tile?: TileId;
  id?: string;
  /** The highlight to point out in a familiar place. */
  item?: string;
  section?: SetupSection;
  /** Where a detail screen was opened from: the help screen, or Today. */
  from?: 'help' | 'today';
  /** The page behind a screen's "More" button: everything that doesn't fit on one calm page. */
  more?: true;
  /** Start this YouTube song straight away, then the others, or the others with the same mood. */
  play?: Mood | 'all';
  /** How far the helper's look round has got, from 1 (see screens/setup/Tour.tsx). */
  tour?: number;
}

const TILES: readonly TileId[] = ['home', 'family', 'you', 'routine'];

/** Routes that may render while RememberMe is locked. */
const LOCKED_ROUTES: ReadonlySet<RouteName> = new Set<RouteName>(['lock', 'help', 'locked-tile', 'needs', 'card']);

export function isLockedSafe(name: RouteName): boolean {
  return LOCKED_ROUTES.has(name);
}

export function parseRoute(rawPath: string): Route {
  const path = rawPath.startsWith('#') ? rawPath.slice(1) : rawPath;
  const [pathname, queryString = ''] = path.split('?');
  const query = new URLSearchParams(queryString);
  const fromParam = query.get('from');
  const from: Route['from'] = fromParam === 'help' || fromParam === 'today' ? fromParam : undefined;
  const parts = pathname.split('/').filter(Boolean).map((p) => decodeURIComponent(p));
  const normalised = '/' + parts.map(encodeURIComponent).join('/') + (queryString ? `?${queryString}` : '');
  const tour = Number(query.get('tour'));
  const play = query.get('play');
  const base: Pick<Route, 'path' | 'from' | 'more' | 'play' | 'tour'> = {
    path: normalised,
    from,
    ...(query.has('more') ? { more: true } : {}),
    ...(play === 'all' || play === 'calm' || play === 'cheerful' ? { play } : {}),
    ...(tour > 0 ? { tour } : {}),
  };
  const [a, b, c, d] = parts;

  switch (a) {
    case 'lock':
      return parts.length === 1 ? { ...base, name: 'lock' } : { ...base, name: 'not-found' };
    case 'card':
      return parts.length === 1 ? { ...base, name: 'card' } : { ...base, name: 'not-found' };
    case 'needs':
      return parts.length <= 2 ? { ...base, name: 'needs', id: b } : { ...base, name: 'not-found' };
    case 'welcome':
      return parts.length === 1 ? { ...base, name: 'welcome' } : { ...base, name: 'not-found' };
    case 'start':
      return parts.length === 1 ? { ...base, name: 'start' } : { ...base, name: 'not-found' };
    case 'help':
      if (parts.length === 1) return { ...base, name: 'help' };
      if (parts.length === 2 && (TILES as readonly string[]).includes(b)) {
        return { ...base, name: 'locked-tile', tile: b as TileId };
      }
      return { ...base, name: 'not-found' };
    case 'today':
    case 'enjoy':
    case 'better':
      return parts.length === 1 ? { ...base, name: a } : { ...base, name: 'not-found' };
    case 'home':
      if (parts.length === 1) return { ...base, name: 'home' };
      if (b === 'places' && parts.length <= 4) return { ...base, name: 'places', id: c, item: d };
      return { ...base, name: 'not-found' };
    case 'family':
      if (parts.length === 1) return { ...base, name: 'family' };
      if (parts.length === 2) return { ...base, name: 'contact', id: b };
      return { ...base, name: 'not-found' };
    case 'you':
      if (parts.length === 2 && b === 'story') return { ...base, name: 'story' };
      return parts.length === 1 ? { ...base, name: 'you' } : { ...base, name: 'not-found' };
    case 'routine':
      if (parts.length === 1) return { ...base, name: 'routine' };
      if (parts.length === 2) return { ...base, name: 'routine-play', id: b };
      return { ...base, name: 'not-found' };
    case 'memories':
      return parts.length <= 2 ? { ...base, name: 'memories', id: b } : { ...base, name: 'not-found' };
    case 'music':
      if (parts.length === 2) return { ...base, name: 'song', id: b };
      return parts.length === 1 ? { ...base, name: 'music' } : { ...base, name: 'not-found' };
    case 'show':
    case 'play':
    case 'game':
    case 'sayings':
    case 'breathe':
      return parts.length === 1 ? { ...base, name: a } : { ...base, name: 'not-found' };
    case 'chat':
      return parts.length === 1 ? { ...base, name: 'chat' } : { ...base, name: 'not-found' };
    case 'setup': {
      if (parts.length === 1) return { ...base, name: 'setup' };
      if (!(SETUP_SECTIONS as readonly string[]).includes(b) || parts.length > 3) {
        return { ...base, name: 'not-found' };
      }
      return { ...base, name: 'setup', section: b as SetupSection, id: c };
    }
    default:
      return { ...base, name: 'not-found' };
  }
}

export interface Resolution {
  route: Route;
  /** True when a private screen was requested while locked and help was shown instead. */
  blockedPrivate: boolean;
}

/**
 * Applies the first-run and lock guards. While locked, only the keypad and the limited help
 * views can render. Anything else returns to the help screen, so a private
 * route never mounts and never reads full records.
 */
export function resolveRoute(rawPath: string, unlocked: boolean, mode: AppMode = 'real'): Resolution {
  const route = parseRoute(rawPath);
  const firstRun = route.name === 'welcome' || route.name === 'start';
  if (mode === 'new') {
    return firstRun ? { route, blockedPrivate: false } : { route: parseRoute('/welcome'), blockedPrivate: false };
  }
  if (firstRun) return { route: parseRoute(unlocked ? '/today' : '/lock'), blockedPrivate: false };
  if (!unlocked) {
    if (isLockedSafe(route.name)) return { route, blockedPrivate: false };
    return { route: parseRoute('/help'), blockedPrivate: route.name !== 'not-found' };
  }
  switch (route.name) {
    case 'lock':
    case 'not-found':
      return { route: parseRoute('/today'), blockedPrivate: false };
    case 'locked-tile':
      return { route: parseRoute(`/${route.tile}?from=help`), blockedPrivate: false };
    default:
      return { route, blockedPrivate: false };
  }
}
