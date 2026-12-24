import { useState } from 'react';
import { BookOpen, Plus } from 'lucide-react';
import { PhotoField, TextArea, TextField } from '../../components/fields';
import { ConfirmDialog } from '../../components/Modal';
import { StoriesField } from '../../components/Stories';
import { Button } from '../../components/ui';
import { newId } from '../../lib/defaults';
import { useStore } from '../../lib/store';
import type { Chapter } from '../../lib/types';
import { EditFold, EditPage, Lead, moved, MoveTools, useDraft, useWho } from './common';

const newChapter = (): Chapter => ({ id: newId('chapter'), title: '', text: '', photo: null });

/** The chapters of the person's life story, in order. */
export function SetupStory() {
  const { data, save } = useStore();
  const who = useWho();
  const { draft, setDraft, dirty } = useDraft<Chapter[]>(() => data.profile.chapters ?? []);
  const set = (id: string, patch: Partial<Chapter>) => setDraft((list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const [removing, setRemoving] = useState<Chapter | null>(null);
  const remove = (id: string) => setDraft((list) => list.filter((x) => x.id !== id));

  return (
    <EditPage
      title={`${who.Their} life story`}
      sub="A few chapters, written together: growing up, work, family, proud moments."
      back={{ words: `About ${who.name}`, path: '/setup/you' }}
      dirty={dirty}
      onSave={() => {
        const chapters = draft
          .filter((c) => c.title.trim() || c.text.trim() || c.photo || c.stories?.length)
          .map((c) => ({ ...c, title: c.title.trim() || 'A part of my life', text: c.text.trim() }));
        return save((d) => ({ profile: { ...d.profile, chapters } }));
      }}
    >
      <div className="h-list is-roomy">
        {draft.map((c, i) => (
          <EditFold
            key={c.id}
            startOpen={!data.profile.chapters?.some((x) => x.id === c.id)}
            lead={<Lead photo={c.photo} icon={BookOpen} shade="purple" />}
            title={c.title.trim() || 'A new chapter'}
            sub={`Chapter ${i + 1}`}
          >
            <TextField label="What is it about?" placeholder="Growing up by the sea" value={c.title} onChange={(title) => set(c.id, { title })} maxLength={80} />
            <TextArea label="The story" hint={`A few short sentences, in ${who.their} own words.`} value={c.text} onChange={(text) => set(c.id, { text })} rows={4} maxLength={600} />
            <PhotoField label="A photo of it" value={c.photo} defaultAlt={c.title.trim() || 'A photo from my life'} onChange={(photo) => set(c.id, { photo })} />
            <StoriesField stories={c.stories} onChange={(stories) => set(c.id, { stories })} />
            <MoveTools
              what={`chapter ${i + 1}`}
              index={i}
              count={draft.length}
              onMove={(delta) => setDraft((list) => moved(list, i, delta))}
              onRemove={() => (c.stories?.length ? setRemoving(c) : remove(c.id))}
            />
          </EditFold>
        ))}
      </div>
      <Button icon={Plus} onClick={() => setDraft((list) => [...list, newChapter()])}>
        Add a chapter
      </Button>
      {removing ? (
        <ConfirmDialog
          title="Remove this chapter?"
          body={<p>It has stories {who.name} told in {who.their} own voice. Those go too, once you save.</p>}
          confirmLabel="Remove chapter"
          cancelLabel="Keep it"
          danger
          onConfirm={() => {
            remove(removing.id);
            setRemoving(null);
          }}
          onCancel={() => setRemoving(null)}
        />
      ) : null}
    </EditPage>
  );
}
