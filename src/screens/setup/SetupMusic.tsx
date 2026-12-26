import { useState } from 'react';
import { ClipboardPaste, Music, Play, Plus, Trash2 } from 'lucide-react';
import { useNav } from '../../app/nav';
import { AudioField, ChoiceField, PhotoField, TextArea, TextField } from '../../components/fields';
import { Big } from '../../components/Page';
import { Button, Card, Notice } from '../../components/ui';
import { SongArt, YouTubePlayer } from '../../components/YouTube';
import { newId } from '../../lib/defaults';
import { useStore } from '../../lib/store';
import type { Mood, Song } from '../../lib/types';
import { sentence } from '../../lib/who';
import { lookUp, youTubeId } from '../../lib/youtube';
import { EditPage, HelperPage, Lead, More, moved, NothingYet, RemoveButton, ThingList, useDraft, useSaver, useWho, type Thing } from './common';

/** Songs are larger than voice notes, so allow bigger files and longer recordings. */
const MAX_SONG_BYTES = 15 * 1024 * 1024;
const MAX_SONG_RECORDING_SECONDS = 300;

const MUSIC = { words: 'Music', path: '/setup/music' };

/** "Calm. Words to sing along". */
function about(s: Song): Pick<Thing, 'sub' | 'warn'> {
  if (!s.audio && !s.youtube) return { sub: 'No music yet', warn: true };
  const parts = [s.youtube && 'From YouTube', s.moods?.length ? sentence([...s.moods].sort().join(' and ')) : s.artist.trim(), s.words?.trim() && 'Words to sing along'];
  return { sub: parts.filter(Boolean).join('. ') };
}

export function SetupMusic() {
  const { data } = useStore();
  const { navigate } = useNav();
  const { problem, run } = useSaver();
  const who = useWho();
  return (
    <HelperPage
      className="is-close"
      title="Music"
      sub={`Songs ${who.name} loves.`}
      back={{ words: `${who.Name}’s pages`, path: '/setup/pages' }}
      tab="pages"
      problem={problem}
    >
      <ThingList
        things={data.songs.map((s) => ({
          id: s.id,
          lead: <Lead photo={s.photo} icon={Music} shade="pink" />,
          name: s.title.trim() || 'No name yet',
          ...about(s),
          path: `/setup/music/${s.id}`,
        }))}
        onMove={(index, delta) => void run(({ songs }) => ({ songs: moved(songs, index, delta).map((s, order) => ({ ...s, order })) }))}
      />
      {data.songs.length ? null : (
        <NothingYet icon={Music} shade="pink">
          Songs from when {who.they} {who.verb('were', 'was')} young often help most. Paste a YouTube link, choose a file, or record someone singing.
        </NothingYet>
      )}
      <Big icon={Plus} className={data.songs.length ? 'is-last' : undefined} onClick={() => navigate('/setup/music/new')}>
        Add a song
      </Big>
    </HelperPage>
  );
}

/** Where the music comes from: a YouTube link, or a recording kept on the phone. */
function MusicSource({ draft, set }: { draft: Song; set: (patch: Partial<Song> | ((d: Song) => Partial<Song>)) => void }) {
  const [link, setLink] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [playing, setPlaying] = useState(false);
  const { youtube, audio } = draft;

  const use = async (text: string) => {
    // Someone typing isn't told it's wrong at every letter.
    const typing = Math.abs(text.length - link.length) === 1;
    setLink(text);
    const id = youTubeId(text);
    if (!id) return setNote(text.trim() && !typing ? 'That isn’t a link to a YouTube video. In YouTube, tap Share, then Copy link.' : null);
    setNote(null);
    setChecking(true);
    const found = await lookUp(id);
    setChecking(false);
    if (found === 'gone') return setNote('YouTube can’t find that video. It may be private, or taken down. Try another one.');
    if (found === 'blocked') return setNote('Whoever owns that video doesn’t let it play in other apps. Try another one, such as a lyrics video.');
    // Words already typed are kept.
    set((d) => ({ youtube: id, ...(found ? { title: d.title.trim() ? d.title : found.title, artist: d.artist.trim() ? d.artist : found.artist } : {}) }));
    setLink('');
    if (!found) setNote('The link is added. YouTube couldn’t be reached to check it, so play it here once before you save.');
  };
  const paste = async () => {
    try {
      await use(await navigator.clipboard.readText());
    } catch {
      setNote('The phone didn’t allow that. Press and hold in the box above, then tap Paste.');
    }
  };

  if (youtube)
    return (
      <section className="field">
        <h2 className="field-label">The music</h2>
        {playing ? (
          <YouTubePlayer
            id={youtube}
            title={draft.title.trim() || 'The song'}
            onEnd={() => setPlaying(false)}
            onStop={() => setPlaying(false)}
            onFail={() => {
              setPlaying(false);
              setNote('That didn’t play. Check the internet, or try another video of the same song.');
            }}
          />
        ) : (
          <SongArt song={{ photo: null, youtube }} className="page-photo song-video" size={72} />
        )}
        <Button icon={playing ? undefined : Play} onClick={() => setPlaying(!playing)}>
          {playing ? 'Stop' : 'Play it here'}
        </Button>
        {note ? <Notice>{note}</Notice> : null}
        <p className="field-hint">It plays from YouTube, so it needs the internet, and an advert may come first.</p>
        <button
          type="button"
          className="btn btn-quiet btn-md"
          onClick={() => {
            setPlaying(false);
            setNote(null);
            set({ youtube: undefined });
          }}
        >
          <Trash2 size={22} strokeWidth={2.5} aria-hidden />
          <span>Use different music</span>
        </button>
      </section>
    );

  return (
    <>
      {audio ? null : (
        <>
          <TextField
            label="Paste a YouTube link"
            hint="Open the song in YouTube, tap Share, then Copy link."
            placeholder="youtu.be/…"
            inputMode="url"
            autoComplete="off"
            value={link}
            onChange={(text) => void use(text)}
            maxLength={500}
          />
          {'clipboard' in navigator ? (
            <Button icon={ClipboardPaste} disabled={checking} onClick={() => void paste()}>
              {checking ? 'Looking it up…' : 'Paste the link'}
            </Button>
          ) : null}
          {note ? (
            <p className="field-error" role="alert">
              {note}
            </p>
          ) : null}
          <p className="field-hint">
            Using one means agreeing to{' '}
            <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer">
              YouTube’s terms
            </a>
            .{' '}
            <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">
              Google’s privacy policy
            </a>{' '}
            says what it learns when a song plays.
          </p>
          <p className="h-or">or</p>
        </>
      )}
      <AudioField
        label={audio ? 'The music' : 'Use your own recording'}
        hint="Record someone singing or playing it, or choose a file you own. It stays on this phone."
        value={audio}
        onChange={(next) => set({ audio: next })}
        transcriptLabel="The music in words, for anyone who can’t hear it"
        chooseLabel="Choose a song file"
        noun="music"
        maxBytes={MAX_SONG_BYTES}
        maxSeconds={MAX_SONG_RECORDING_SECONDS}
      />
    </>
  );
}

export function SetupSongEdit({ songId }: { songId: string }) {
  const { data, save } = useStore();
  const saved = data.songs.find((s) => s.id === songId);
  const { draft, setDraft, dirty } = useDraft<Song>(
    () =>
      saved ?? {
        id: newId('song'),
        title: '',
        artist: '',
        note: '',
        photo: null,
        audio: null,
        order: data.songs.reduce((max, s) => Math.max(max, s.order + 1), 0),
      },
  );
  const set = (patch: Partial<Song> | ((d: Song) => Partial<Song>)) => setDraft((d) => ({ ...d, ...(typeof patch === 'function' ? patch(d) : patch) }));
  const people = data.contacts.filter((c) => c.name.trim());

  return (
    <EditPage
      title={saved ? saved.title.trim() || 'A song' : 'Add a song'}
      back={MUSIC}
      dirty={dirty}
      missing={draft.title.trim() ? null : 'Add the name of the song first.'}
      onSave={() => {
        const song: Song = { ...draft, title: draft.title.trim(), artist: draft.artist.trim(), note: draft.note.trim(), words: draft.words?.trim() };
        return save(({ songs }) => ({ songs: songs.some((s) => s.id === song.id) ? songs.map((s) => (s.id === song.id ? song : s)) : [...songs, song] }));
      }}
    >
      <Card>
        <MusicSource draft={draft} set={set} />
      </Card>
      <TextField label="Name of the song" placeholder="The Riverside Waltz" value={draft.title} onChange={(title) => set({ title })} maxLength={100} />
      <ChoiceField
        label="How does it feel?"
        options={[
          { id: 'calm', label: 'Calm' },
          { id: 'cheerful', label: 'Cheerful' },
        ]}
        chosen={draft.moods ?? []}
        onChange={(moods) => set({ moods: moods as Mood[] })}
      />
      {people.length ? (
        <ChoiceField label="Who does it belong with?" options={people.map((c) => ({ id: c.id, label: c.name.trim() }))} chosen={draft.people ?? []} onChange={(ids) => set({ people: ids })} />
      ) : null}
      <TextArea label="The memory it brings back" placeholder="We danced to this at our wedding." value={draft.note} onChange={(note) => set({ note })} maxLength={300} />
      <PhotoField
        label="A photo to go with it"
        value={draft.photo}
        defaultAlt={draft.title.trim() ? `A photo for ${draft.title.trim()}` : 'A photo for this song'}
        onChange={(photo) => set({ photo })}
      />
      <More title="Who plays it, and the words" open={!!draft.words?.trim()}>
        <TextField label="Who sings or plays it?" placeholder="Sung by Dad" value={draft.artist} onChange={(artist) => set({ artist })} maxLength={100} />
        <TextArea
          label="Words to sing along"
          hint="Put each line on its own line. They show in large letters."
          value={draft.words ?? ''}
          onChange={(words) => set({ words })}
          rows={6}
          maxLength={3000}
        />
      </More>
      {saved ? (
        <RemoveButton
          what={saved.title.trim() ? `“${saved.title.trim()}”` : 'this song'}
          body="Its music, photo and words go from this phone."
          back={MUSIC.path}
          onRemove={() => save(({ songs }) => ({ songs: songs.filter((s) => s.id !== draft.id) }))}
        />
      ) : null}
    </EditPage>
  );
}
