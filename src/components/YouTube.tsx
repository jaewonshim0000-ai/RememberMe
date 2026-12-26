import { useEffect, useRef, useState } from 'react';
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { Music, type LucideProps } from 'lucide-react';
import { isIos } from '../lib/native';
import { claimPlayback, releasePlayback } from '../lib/playback';
import type { Song } from '../lib/types';
import { PLAYER_ASKS, playerNews, playerPage, playerUrl, thumbnail } from '../lib/youtube';
import { Photo } from './Photo';

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * iPhone only: YouTube refuses pages that don't say which app they're in, and
 * an iPhone app's own page can't. So the player there is a web view of its own,
 * laid over the space this component keeps for it (ios/App/App/SongPlayerPlugin.swift).
 */
interface SongPlayerPlugin {
  play(options: Box & { html: string }): Promise<void>;
  place(options: Box): Promise<void>;
  stop(): Promise<void>;
  addListener(event: 'message', fn: (e: { data: string }) => void): Promise<PluginListenerHandle>;
}
const SongPlayer = registerPlugin<SongPlayerPlugin>('SongPlayer');

/** How long the player has to show it's there. */
const PATIENCE_MS = 12_000;

/**
 * YouTube's own player, already playing. It has to stay in full view while it
 * plays, so scrolling it out of sight stops the song.
 */
export function YouTubePlayer({ id, title, onEnd, onStop, onFail }: {
  id: string;
  title: string;
  /** The song finished. */
  onEnd: () => void;
  /** Something else needs quiet, or the player went out of sight. */
  onStop: () => void;
  onFail: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const tell = useRef({ onEnd, onStop, onFail });
  tell.current = { onEnd, onStop, onFail };

  useEffect(() => {
    const token = claimPlayback(() => tell.current.onStop());
    const late = window.setTimeout(() => tell.current.onFail(), navigator.onLine === false ? 0 : PATIENCE_MS);
    const hear = (message: unknown) => {
      const news = playerNews(message);
      if (news) window.clearTimeout(late);
      if (news === 'ended') tell.current.onEnd();
      if (news === 'failed') tell.current.onFail();
    };

    const where = (): Box => {
      const { x, y, width, height } = box.current!.getBoundingClientRect();
      return { x, y, width, height };
    };
    const onMove = () => {
      const here = where();
      const page = box.current!.closest('.screen-scroll')?.getBoundingClientRect();
      if (page && (here.y < page.top - 1 || here.y + here.height > page.bottom + 1)) tell.current.onStop();
      else if (isIos()) void SongPlayer.place(here);
    };
    document.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);

    const onMessage = (e: MessageEvent) => {
      if (e.source && e.source === frame.current?.contentWindow) hear(e.data);
    };
    let listening: Promise<PluginListenerHandle> | null = null;
    if (isIos()) {
      listening = SongPlayer.addListener('message', (e) => hear(e.data));
      void SongPlayer.play({ html: playerPage(id), ...where() }).catch(() => tell.current.onFail());
    } else window.addEventListener('message', onMessage);

    return () => {
      window.clearTimeout(late);
      document.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onMove);
      window.removeEventListener('message', onMessage);
      void listening?.then((l) => l.remove());
      if (isIos()) void SongPlayer.stop().catch(() => undefined);
      releasePlayback(token);
    };
  }, [id]);

  return (
    <div className="page-photo song-video" ref={box}>
      {isIos() ? null : (
        <iframe
          ref={frame}
          src={playerUrl(id, window.location.origin)}
          title={title}
          allow="autoplay; encrypted-media"
          referrerPolicy="strict-origin-when-cross-origin"
          onLoad={() => PLAYER_ASKS.forEach((ask) => frame.current?.contentWindow?.postMessage(ask, '*'))}
        />
      )}
    </div>
  );
}

/** A song's picture: the family's own, the one from YouTube, or a note. */
export function SongArt({ song, className, ...icon }: { song: Pick<Song, 'photo' | 'youtube'>; className?: string } & LucideProps) {
  const [missing, setMissing] = useState<string | null>(null);
  const { photo, youtube } = song;
  if (photo) return <Photo photo={className ? photo : { id: photo.id, alt: '' }} className={className} />;
  if (youtube && missing !== youtube) return <img className={`photo ${className ?? ''}`} src={thumbnail(youtube)} alt="" onError={() => setMissing(youtube)} />;
  const note = <Music {...icon} aria-hidden />;
  return className ? <div className={`${className} page-drawing`} aria-hidden>{note}</div> : note;
}
