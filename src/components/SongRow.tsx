import { Music } from 'lucide-react';
import type { Song } from '../lib/types';
import { Photo } from './Photo';

export function SongRow({ song, title, onClick }: { song: Song; title: string; onClick: () => void }) {
  return (
    <button type="button" className="row" onClick={onClick}>
      <span className="row-art" aria-hidden>
        {song.photo ? <Photo photo={{ id: song.photo.id, alt: '' }} /> : <Music size={40} strokeWidth={2} />}
      </span>
      <span className="row-text">
        <b>{title}</b>
        {song.artist.trim() ? <span>{song.artist}</span> : null}
      </span>
    </button>
  );
}
