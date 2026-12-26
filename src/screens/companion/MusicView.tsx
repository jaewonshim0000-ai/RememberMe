import { useEffect, useState } from 'react';
import { Mic, Music, Pause, Play, Square } from 'lucide-react';
import { songTitle, useMusic } from '../../app/music';
import { useNav } from '../../app/nav';
import { Big, Empty, Foot, Page, Title } from '../../components/Page';
import { PeopleRow } from '../../components/PeopleRow';
import { SongRow } from '../../components/SongRow';
import { SongArt, YouTubePlayer } from '../../components/YouTube';
import { noteUse } from '../../lib/activity';
import { useStore } from '../../lib/store';
import type { Mood } from '../../lib/types';

const MOOD_WORDS: Record<Mood, string> = { calm: 'Calm', cheerful: 'Cheerful' };

/**
 * One song at a time, with its picture and the memory it brings back: the song
 * that is playing, or one that was asked for. Songs play one after another and
 * keep going on other pages until they're stopped.
 */
export function MusicView() {
  const { data } = useStore();
  const { route, navigate } = useNav();
  const music = useMusic();
  const [singing, setSinging] = useState(false);
  /** A YouTube song, playing here in YouTube's own player. */
  const [video, setVideo] = useState<'off' | 'on' | 'failed'>(route.play ? 'on' : 'off');
  const back = { label: 'Back to Enjoy', onClick: () => navigate('/enjoy') };
  const song = data.songs.find((s) => s.id === route.id) ?? music.current ?? data.songs[0];
  const youtube = song?.audio ? undefined : song?.youtube;
  const watching = !!youtube && !route.more && video === 'on';
  useEffect(() => {
    if (!watching) return;
    // Nothing carries on underneath, or starts again when this ends.
    music.pause();
    noteUse('music');
  }, [watching]);

  if (!song) {
    return (
      <Page tint="music" bar="enjoy" back={back}>
        <Title>Music</Title>
        <Empty icon={Music} title="No songs yet">
          The songs you love will be here, ready to play. A helper can add them in Helper setup.
        </Empty>
      </Page>
    );
  }

  if (route.more) {
    return (
      <Page tint="music" bar="enjoy" back={{ label: 'Back to Music', onClick: () => navigate('/music') }}>
        <Title>All my songs</Title>
        {data.songs.map((s) => (
          <SongRow
            key={s.id}
            song={s}
            title={songTitle(s)}
            onClick={() => {
              if (s.audio) music.play(s.id);
              navigate(s.audio ? '/music' : `/music/${s.id}${s.youtube ? '?play=all' : ''}`);
            }}
          />
        ))}
      </Page>
    );
  }

  const isCurrent = music.current?.id === song.id;
  const active = music.state === 'playing' || music.state === 'waiting';
  const on = isCurrent && active;
  const words = song.words?.trim();

  const play = () => {
    if (watching) return setVideo('off');
    if (youtube) return setVideo('on');
    if (on) return music.pause();
    music.play(song.id);
    // From here on the page follows the music, from one song to the next.
    if (route.id) navigate('/music', { replace: true });
  };
  /** On to the next one from YouTube, as the other songs do. */
  const nextVideo = () => {
    const wanted = route.play ?? 'all';
    const others = data.songs.filter((s) => s.youtube && !s.audio && (wanted === 'all' || s.moods?.includes(wanted)));
    const after = others[(others.findIndex((s) => s.id === song.id) + 1) % others.length];
    if (!after || after.id === song.id) setVideo('off');
    else navigate(`/music/${after.id}?play=${wanted}`, { replace: true });
  };
  return (
    <Page
      tint="music"
      bar="enjoy"
      label="Music"
      back={back}
      more={data.songs.length > 1 ? { label: 'More songs', onClick: () => navigate('/music?more=1') } : undefined}
    >
      {watching ? (
        <YouTubePlayer id={youtube} title={songTitle(song)} onEnd={nextVideo} onStop={() => setVideo('off')} onFail={() => setVideo('failed')} />
      ) : null}
      {singing && words ? <p className="song-words">{words}</p> : watching ? null : <SongArt song={song} className="page-photo" size={96} strokeWidth={1.8} />}
      <div className="told" aria-live="polite">
        <Title>{songTitle(song)}</Title>
        {song.note.trim() && !singing ? <p>{song.note}</p> : null}
      </div>
      <PeopleRow ids={song.people} />
      {song.audio || youtube ? (
        <button type="button" className="play-song" onClick={play}>
          {on || watching ? <Pause size={40} strokeWidth={2.4} aria-hidden /> : <Play size={40} strokeWidth={2.4} aria-hidden />}
          <span>{on || watching ? 'Stop the music' : 'Play'}</span>
        </button>
      ) : (
        <p className="aside">The music for this song hasn't been added yet.</p>
      )}
      {video === 'failed' ? (
        <p className="aside" role="alert">
          This song comes from the internet, and it can't be reached just now.
        </p>
      ) : null}
      {isCurrent && music.state === 'failed' ? (
        <p className="aside" role="alert">
          This music couldn't be played. A helper can check it in Helper setup.
        </p>
      ) : null}
      <Foot>
        {!isCurrent && active ? (
          <Big look="line" icon={Square} onClick={music.pause}>
            Stop the other music
          </Big>
        ) : null}
        {words ? (
          <Big look="line" icon={singing ? undefined : Mic} className="snug" onClick={() => setSinging(!singing)}>
            {singing ? 'Hide the words' : 'Sing along'}
          </Big>
        ) : null}
        {music.moods.length ? (
          <div className="moods">
            <p id="moods">Or play me something…</p>
            <div className="pair" role="group" aria-labelledby="moods">
              {music.moods.map((m) => (
                <Big
                  key={m}
                  look="line"
                  aria-pressed={(music.mood === m && active) || (watching && route.play === m)}
                  onClick={() => {
                    if (!music.playMood(m)) setVideo('on');
                    else if (route.id) navigate('/music', { replace: true });
                  }}
                >
                  {MOOD_WORDS[m]}
                </Big>
              ))}
            </div>
          </div>
        ) : null}
      </Foot>
    </Page>
  );
}
