import { useEffect, useState } from 'react';
import { Image, Music, Pause, Play } from 'lucide-react';
import { useMusic } from '../../app/music';
import { useNav } from '../../app/nav';
import { Photo } from '../../components/Photo';
import { Big, Empty, Foot, Page, Title } from '../../components/Page';
import { useStore } from '../../lib/store';

/** Long enough to look properly, and to talk about it. */
const PHOTO_MS = 12_000;

/** Their photos, one after another, to sit and watch. Nothing to tap unless they want to. */
export function PhotoShow() {
  const { data } = useStore();
  const { navigate } = useNav();
  const music = useMusic();
  const photos = data.memories.filter((m) => m.photo);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const memory = photos[index % Math.max(1, photos.length)];

  useEffect(() => {
    if (paused || photos.length < 2) return;
    const id = window.setTimeout(() => setIndex((i) => (i + 1) % photos.length), PHOTO_MS);
    return () => window.clearTimeout(id);
  }, [index, paused, photos.length]);

  // Keep the screen on while they watch, where the phone allows it.
  useEffect(() => {
    if (paused || !('wakeLock' in navigator)) return;
    let live = true;
    let lock: WakeLockSentinel | null = null;
    navigator.wakeLock.request('screen').then(
      (l) => {
        if (live) lock = l;
        else void l.release();
      },
      () => undefined,
    );
    return () => {
      live = false;
      void lock?.release();
    };
  }, [paused]);

  return (
    <Page tint="night" className="show" label="Sit and watch" back={{ label: 'Stop', onClick: () => navigate('/memories') }}>
      <Title className="sr-only">Sit and watch</Title>
      {memory ? (
        <figure key={memory.id}>
          <Photo photo={memory.photo} />
          <figcaption>
            <b>{memory.title}</b>
            {memory.caption ? <span>{memory.caption}</span> : null}
          </figcaption>
        </figure>
      ) : (
        <Empty icon={Image} title="No photos yet">
          Your favourite photos will be here. A helper can add them in Helper setup.
        </Empty>
      )}
      <Foot>
        {memory && music.playlist.length && music.state === 'paused' ? (
          <Big look="plain" icon={Music} onClick={() => music.play()}>
            Play music too
          </Big>
        ) : null}
        {photos.length > 1 ? (
          <Big look="plain" icon={paused ? Play : Pause} onClick={() => setPaused(!paused)}>
            {paused ? 'Carry on' : 'Stay on this photo'}
          </Big>
        ) : null}
      </Foot>
    </Page>
  );
}
