import { Music, Plus } from 'lucide-react';
import { useNav } from '../../app/nav';
import { AudioField, ChoiceField, PhotoField, TextArea, TextField } from '../../components/fields';
import { Big } from '../../components/Page';
import { Card } from '../../components/ui';
import { newId } from '../../lib/defaults';
import { useStore } from '../../lib/store';
import type { Mood, Song } from '../../lib/types';
import { sentence } from '../../lib/who';
import { EditPage, HelperPage, Lead, More, moved, RemoveButton, ThingList, useDraft, useSaver, useWho, type Thing } from './common';

/** Songs are larger than voice notes, so allow bigger files and longer recordings. */
const MAX_SONG_BYTES = 15 * 1024 * 1024;
const MAX_SONG_RECORDING_SECONDS = 300;

const MUSIC = { words: 'Music', path: '/setup/music' };

/** "Calm. Words to sing along". */
function about(s: Song): Pick<Thing, 'sub' | 'warn'> {
  if (!s.audio) return { sub: 'No recording yet', warn: true };
  const parts = [s.moods?.length ? sentence([...s.moods].sort().join(' and ')) : s.artist.trim(), s.words?.trim() && 'Words to sing along'];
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
      <Big icon={Plus} className="is-last" onClick={() => navigate('/setup/music/new')}>
        Add a song
      </Big>
    </HelperPage>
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
  const set = (patch: Partial<Song>) => setDraft((d) => ({ ...d, ...patch }));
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
      <TextField label="Name of the song" placeholder="The Riverside Waltz" value={draft.title} onChange={(title) => set({ title })} maxLength={100} />
      <Card>
        <AudioField
          label="The music"
          hint="Record someone singing or playing it, or choose a file you own. It stays on this phone."
          value={draft.audio}
          onChange={(audio) => set({ audio })}
          transcriptLabel="The music in words, for anyone who can’t hear it"
          chooseLabel="Choose a song file"
          noun="music"
          maxBytes={MAX_SONG_BYTES}
          maxSeconds={MAX_SONG_RECORDING_SECONDS}
        />
      </Card>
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
