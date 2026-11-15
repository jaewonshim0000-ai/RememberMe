import { Music, Pause, Play } from 'lucide-react';
import { songTitle, useMusic, type PlayableSong } from '../../app/music';
import { useNav } from '../../app/nav';
import { Photo } from '../../components/Photo';
import { Heading, Notice, Screen, TopBar } from '../../components/ui';
import { useStore } from '../../lib/store';

/** Play or pause one song in the background music player. */
function SongButton({ song }: { song: PlayableSong }) {
  const music = useMusic();
  const title = songTitle(song);
  const isCurrent = music.current?.id === song.id;
  const active = isCurrent && (music.state === 'playing' || music.state === 'waiting');
  return (
    <div className="sound">
      <button
        type="button"
        className="btn btn-song btn-lg btn-block"
        onClick={active ? music.pause : () => music.play(song.id)}
        aria-pressed={active}
        aria-label={`${active ? 'Pause' : 'Play'}: ${title}`}
      >
        {active ? (
          <Pause size={24} fill="currentColor" strokeWidth={2} aria-hidden />
        ) : (
          <Play size={24} fill="currentColor" strokeWidth={2} aria-hidden />
        )}
        <span>{active ? 'Pause' : 'Play'}</span>
      </button>
      {isCurrent && music.state === 'playing' ? (
        <p className="song-now">
          <span className="song-eq" aria-hidden>
            <span />
            <span />
            <span />
          </span>
          Playing now
        </p>
      ) : null}
      {song.audio.transcript ? (
        <p className="transcript">
          <span className="transcript-label">About this music: </span>“{song.audio.transcript}”
        </p>
      ) : null}
    </div>
  );
}

/**
 * Favourite music, each with the memory it brings back. Music plays in the
 * background after unlock, one song at a time; Play here picks the song.
 */
export function MusicView() {
  const { data } = useStore();
  const { route, navigate } = useNav();
  const music = useMusic();
  const back = route.from === 'you' ? { label: 'Back to You', path: '/you' } : { label: 'Back to Today', path: '/today' };
  const songs = data.songs;

  return (
    <Screen tone="music" top={<TopBar back={{ label: back.label, onClick: () => navigate(back.path) }} getHelp={() => navigate('/help')} />}>
      <Heading icon={Music} sub="Songs I love">
        Music
      </Heading>
      {songs.length === 0 ? (
        <Notice icon={Music}>No favourite music has been added yet. A helper can add songs in Helper setup.</Notice>
      ) : (
        <ul className="song-list">
          {songs.map((song) => {
            const title = songTitle(song);
            const current = music.current?.id === song.id && (music.state === 'playing' || music.state === 'waiting');
            return (
              <li key={song.id} className={`song-card${current ? ' is-current' : ''}`}>
                <div className="song-head">
                  {song.photo ? (
                    <Photo photo={song.photo} className="song-art" />
                  ) : (
                    <div className="song-art song-art-empty" aria-hidden>
                      <Music size={46} strokeWidth={2.25} />
                    </div>
                  )}
                  <div className="song-text">
                    <h2 className="song-title">{title}</h2>
                    {song.artist.trim() ? <p className="song-artist">{song.artist}</p> : null}
                  </div>
                </div>
                {song.note.trim() ? <p className="song-note">{song.note}</p> : null}
                {song.audio ? (
                  <SongButton song={{ ...song, audio: song.audio }} />
                ) : (
                  <p className="song-missing">The music for this song hasn’t been added yet.</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Screen>
  );
}
