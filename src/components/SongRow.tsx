import type { Song } from '../lib/types';
import { SongArt } from './YouTube';

export function SongRow({ song, title, onClick }: { song: Song; title: string; onClick: () => void }) {
  return (
    <button type="button" className="row" onClick={onClick}>
      <span className="row-art" aria-hidden>
        <SongArt song={song} size={40} strokeWidth={2} />
      </span>
      <span className="row-text">
        <b>{title}</b>
        {song.artist.trim() ? <span>{song.artist}</span> : null}
      </span>
    </button>
  );
}
