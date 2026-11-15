import { CalendarClock, House, UserRound, Users } from 'lucide-react';
import type { MediaId, TileId } from '../lib/types';
import { Photo } from './Photo';

export const TILES: ReadonlyArray<{
  id: TileId;
  label: string;
  hint: string;
  Icon: typeof House;
}> = [
  { id: 'home', label: 'Home', hint: 'Where I live', Icon: House },
  { id: 'family', label: 'Family', hint: 'People I trust', Icon: Users },
  { id: 'you', label: 'You', hint: 'About me', Icon: UserRound },
  { id: 'routine', label: 'Routine', hint: "What's next", Icon: CalendarClock },
];

export type TilePhotos = Partial<Record<Exclude<TileId, 'routine'>, { id: MediaId } | null>>;

/** A friendly clock face, the Routine button's picture. */
export function RoutineClock({ size = 96 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
      <circle cx="50" cy="50" r="44" fill="#FFFFFF" stroke="#2C7A4B" strokeWidth="6" />
      <circle cx="50" cy="12" r="3" fill="#2C7A4B" />
      <circle cx="88" cy="50" r="3" fill="#2C7A4B" />
      <circle cx="50" cy="88" r="3" fill="#2C7A4B" />
      <circle cx="12" cy="50" r="3" fill="#2C7A4B" />
      <path d="M50 50 L50 24" stroke="#23242B" strokeWidth="6" strokeLinecap="round" />
      <path d="M50 50 L68 58" stroke="#F2B84B" strokeWidth="6" strokeLinecap="round" />
      <circle cx="50" cy="50" r="5" fill="#23242B" />
    </svg>
  );
}

/**
 * The four support buttons, each with a big picture. Positions and labels
 * never change between the locked and unlocked experiences. Photos are passed
 * in by the caller, so the locked screen can give only approved ones.
 */
export function TileGrid({
  onOpen,
  label = 'Four ways to get help',
  photos = {},
}: {
  onOpen: (tile: TileId) => void;
  label?: string;
  photos?: TilePhotos;
}) {
  return (
    <nav className="tile-grid" aria-label={label}>
      {TILES.map(({ id, label: tileLabel, Icon }) => {
        const photo = id === 'routine' ? null : photos[id];
        return (
          <button key={id} type="button" className={`tile tile-${id}`} onClick={() => onOpen(id)}>
            <span className="tile-media" aria-hidden>
              {id === 'routine' ? (
                <RoutineClock />
              ) : photo ? (
                <Photo photo={{ id: photo.id, alt: '' }} className="tile-photo" />
              ) : (
                <span className="tile-icon">
                  <Icon size={56} strokeWidth={2.25} />
                </span>
              )}
            </span>
            <span className="tile-label">{tileLabel}</span>
          </button>
        );
      })}
    </nav>
  );
}
