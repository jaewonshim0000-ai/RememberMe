import { useId } from 'react';
import { Image, Plus } from 'lucide-react';
import { useNav } from '../../app/nav';
import { AudioField, ChoiceField, Field, PhotoField, TextArea, TextField } from '../../components/fields';
import { Big } from '../../components/Page';
import { StoriesField } from '../../components/Stories';
import { Card } from '../../components/ui';
import { newId } from '../../lib/defaults';
import { useStore } from '../../lib/store';
import type { Contact, Memory } from '../../lib/types';
import { listWords } from '../../lib/who';
import { EditPage, HelperPage, Lead, More, moved, NothingYet, RemoveButton, ThingList, useDraft, useSaver, useWho, type Thing } from './common';

const MEMORIES = { words: 'Memories', path: '/setup/memories' };

/** Who is in it, or whose message goes with it. */
function about(m: Memory, contacts: Contact[]): Pick<Thing, 'sub' | 'warn'> {
  if (!m.photo) return { sub: 'No photo yet', warn: true };
  const people = contacts.filter((c) => c.name.trim() && m.people?.includes(c.id)).map((c) => c.name.trim());
  const voice = contacts.find((c) => c.id === m.voiceOf)?.name.trim();
  const told = m.stories?.length ?? 0;
  const first = people.length ? `With ${listWords(people)}` : m.audio ? (voice ? `Message from ${voice}` : 'With a recording') : 'No one tagged';
  return { sub: told ? `${first}. ${told} ${told === 1 ? 'story' : 'stories'} told` : first };
}

export function SetupMemories() {
  const { data } = useStore();
  const { navigate } = useNav();
  const { problem, run } = useSaver();
  const who = useWho();
  return (
    <HelperPage
      className="is-close"
      title="Memories"
      sub={`Photos ${who.name} can look through.`}
      back={{ words: `${who.Name}’s pages`, path: '/setup/pages' }}
      tab="pages"
      problem={problem}
    >
      <ThingList
        things={data.memories.map((m) => ({
          id: m.id,
          lead: <Lead photo={m.photo} icon={Image} shade="yellow" />,
          name: m.title.trim() || 'No name yet',
          ...about(m, data.contacts),
          path: `/setup/memories/${m.id}`,
        }))}
        onMove={(index, delta) => void run(({ memories }) => ({ memories: moved(memories, index, delta).map((m, order) => ({ ...m, order })) }))}
      />
      {data.memories.length ? null : (
        <NothingYet icon={Image} shade="yellow">
          Start with one {who.they} {who.verb('talk', 'talks')} about: a wedding, a holiday, a pet. You can add a few words, or a voice, to each.
        </NothingYet>
      )}
      <Big icon={Plus} className={data.memories.length ? 'is-last' : undefined} onClick={() => navigate('/setup/memories/new')}>
        Add a photo
      </Big>
    </HelperPage>
  );
}

export function SetupMemoryEdit({ memoryId }: { memoryId: string }) {
  const { data, save } = useStore();
  const who = useWho();
  const voiceId = useId();
  const saved = data.memories.find((m) => m.id === memoryId);
  const { draft, setDraft, dirty } = useDraft<Memory>(
    () =>
      saved ?? {
        id: newId('memory'),
        title: '',
        photo: null,
        caption: '',
        audio: null,
        order: data.memories.reduce((max, m) => Math.max(max, m.order + 1), 0),
      },
  );
  const set = (patch: Partial<Memory>) => setDraft((d) => ({ ...d, ...patch }));
  const people = data.contacts.filter((c) => c.name.trim());

  return (
    <EditPage
      title={saved ? saved.title.trim() || 'A photo' : 'Add a photo'}
      back={MEMORIES}
      dirty={dirty}
      missing={draft.photo || draft.title.trim() ? null : 'Add a photo first.'}
      onSave={() => {
        const memory: Memory = { ...draft, title: draft.title.trim(), caption: draft.caption.trim(), prompt: draft.prompt?.trim() };
        return save(({ memories }) => ({ memories: memories.some((m) => m.id === memory.id) ? memories.map((m) => (m.id === memory.id ? memory : m)) : [...memories, memory] }));
      }}
    >
      <PhotoField label="The photo" value={draft.photo} defaultAlt={draft.title.trim() || 'A family photo'} onChange={(photo) => set({ photo })} />
      <TextField label="What is it?" placeholder="Whitby beach, 1978" value={draft.title} onChange={(title) => set({ title })} maxLength={80} />
      {people.length ? (
        <ChoiceField label="Who is in it?" options={people.map((c) => ({ id: c.id, label: c.name.trim() }))} chosen={draft.people ?? []} onChange={(ids) => set({ people: ids })} />
      ) : null}
      <TextArea label="A few words about it" value={draft.caption} onChange={(caption) => set({ caption })} rows={2} maxLength={300} />
      <Card>
        <AudioField label="Someone telling its story" hint={`It plays only when ${who.name} taps it.`} value={draft.audio} onChange={(audio) => set({ audio })} />
        {draft.audio && people.length ? (
          <Field label="Whose voice is it?" hint="The button then says “Hear Maya’s story”, with their name." id={voiceId}>
            <select id={voiceId} className="input" value={people.some((c) => c.id === draft.voiceOf) ? draft.voiceOf : ''} onChange={(e) => set({ voiceOf: e.target.value || undefined })}>
              <option value="">Someone else</option>
              {people.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name.trim()}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
      </Card>
      <More title="Something to talk about" open={!!draft.prompt?.trim()}>
        <TextField
          label="An easy question"
          hint="One with no wrong answer. Leave it empty to use one of ours."
          placeholder="What do you like about the sea?"
          value={draft.prompt ?? ''}
          onChange={(prompt) => set({ prompt })}
          maxLength={120}
        />
      </More>
      <StoriesField stories={draft.stories} onChange={(stories) => set({ stories })} />
      {saved ? (
        <RemoveButton
          what={saved.title.trim() ? `“${saved.title.trim()}”` : 'this photo'}
          body="The photo goes from this phone, with every recording and story about it."
          back={MEMORIES.path}
          onRemove={() => save(({ memories }) => ({ memories: memories.filter((m) => m.id !== draft.id) }))}
        />
      ) : null}
    </EditPage>
  );
}
