import type { ReactNode } from 'react';
import { House, UserRound, Users, type LucideIcon } from 'lucide-react';
import type { MediaId, TileId } from '../lib/types';
import { Photo } from './Photo';

export interface Tile {
  /** Also its colour, in person.css. */
  id: TileId | 'memories' | 'music' | 'play' | 'chat';
  label: string;
  /** One of the family's photos… */
  photo?: { id: MediaId } | null;
  /** …or something drawn for it. */
  art: ReactNode;
}

/** A friendly clock face, My day's picture. */
function DayClock() {
  return (
    <svg width="76" height="76" viewBox="0 0 100 100">
      <circle cx="50" cy="50" r="44" fill="#fff" stroke="#2c7a4b" strokeWidth="7" />
      <path d="M50 50 L28 38" stroke="#23242b" strokeWidth="7" strokeLinecap="round" />
      <path d="M50 50 L78 60" stroke="#b84f16" strokeWidth="6" strokeLinecap="round" />
      <circle cx="50" cy="50" r="5" fill="#23242b" />
    </svg>
  );
}

const drawn = (Icon: LucideIcon) => <Icon size={76} strokeWidth={2} />;

export type TilePhotos = Partial<Record<Exclude<TileId, 'routine'>, { id: MediaId } | null>>;

/**
 * Home, Family, You and My day: the same four in the same places, locked or
 * not. Photos come from the caller, so a locked screen passes only approved ones.
 */
export function supportTiles(photos: TilePhotos): Array<Tile & { id: TileId }> {
  return [
    { id: 'home', label: 'Home', photo: photos.home, art: drawn(House) },
    { id: 'family', label: 'Family', photo: photos.family, art: drawn(Users) },
    { id: 'you', label: 'You', photo: photos.you, art: drawn(UserRound) },
    { id: 'routine', label: 'My day', art: <DayClock /> },
  ];
}

/** Big picture buttons, two across, filling the room there is. Where it's short they turn sideways. */
export function Tiles<T extends Tile>({ label, tiles, onOpen }: { label: string; tiles: T[]; onOpen: (id: T['id']) => void }) {
  return (
    <nav className="tiles" aria-label={label}>
      {tiles.map((t) => (
        <button key={t.id} type="button" className={`tile tile-${t.id}`} onClick={() => onOpen(t.id)}>
          <span className="tile-in">
            <span className="tile-art" aria-hidden>
              {t.photo ? <Photo photo={{ id: t.photo.id, alt: '' }} /> : t.art}
            </span>
            <span className="tile-label">{t.label}</span>
          </span>
        </button>
      ))}
    </nav>
  );
}
