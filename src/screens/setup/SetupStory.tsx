import { useState } from 'react';
import { BookOpen, Plus } from 'lucide-react';
import { PhotoField, TextArea, TextField } from '../../components/fields';
import { StoriesField } from '../../components/Stories';
import { ConfirmDialog } from '../../components/Modal';
import { Photo } from '../../components/Photo';
import { Button, Notice } from '../../components/ui';
import { newId } from '../../lib/defaults';
import { useStore } from '../../lib/store';
import type { Chapter } from '../../lib/types';
import { EditFold, MoveTools, SetupPage, useDraft } from './common';

/** The chapters of the person's life story, in order. */
export function SetupStory() {
  const { data, save } = useStore();
  const { draft, setDraft, dirty, markSaved } = useDraft<Chapter[]>(() => data.profile.chapters ?? []);
  const set = (id: string, patch: Partial<Chapter>) => setDraft((list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const [removing, setRemoving] = useState<Chapter | null>(null);
  const remove = (id: string) => setDraft((list) => list.filter((x) => x.id !== id));
  const move = (index: number, delta: number) =>
    setDraft((list) => {
      const next = [...list];
      [next[index], next[index + delta]] = [next[index + delta], next[index]];
      return next;
    });

  return (
    <SetupPage
      title="Life story"
      sub="A few chapters, written together: growing up, work, family, the things they're proud of."
      dirty={dirty}
      backPath="/setup/you"
      backLabel="Back to About you"
      onSave={async () => {
        const chapters = draft
          .filter((c) => c.title.trim() || c.text.trim() || c.photo || c.stories?.length)
          .map((c) => ({ ...c, title: c.title.trim() || 'A part of my life', text: c.text.trim() }));
        await save((d) => ({ profile: { ...d.profile, chapters } }));
        markSaved(chapters);
      }}
    >
      {draft.length === 0 ? <Notice>Nothing yet. One chapter is a good start.</Notice> : null}
      {draft.map((c, i) => (
        <EditFold
          key={c.id}
          startOpen={!data.profile.chapters?.some((x) => x.id === c.id)}
          lead={
            c.photo ? (
              <Photo photo={{ id: c.photo.id, alt: '' }} className="photo-thumb-sm" />
            ) : (
              <span className="edit-fold-num" aria-hidden>
                <BookOpen size={24} strokeWidth={2.5} />
              </span>
            )
          }
          title={c.title.trim() || 'A new chapter'}
          sub={`Chapter ${i + 1}`}
        >
          <TextField label="Title" hint='For example: "Growing up by the sea".' value={c.title} onChange={(title) => set(c.id, { title })} maxLength={80} />
          <TextArea label="The story" hint="A few short sentences, in their own words." value={c.text} onChange={(text) => set(c.id, { text })} rows={4} maxLength={600} />
          <PhotoField label="Photo (optional)" value={c.photo} defaultAlt={c.title.trim() || 'A photo from my life'} onChange={(photo) => set(c.id, { photo })} />
          <StoriesField stories={c.stories} onChange={(stories) => set(c.id, { stories })} />
          <MoveTools
            what={`chapter ${i + 1}`}
            index={i}
            count={draft.length}
            onMove={(delta) => move(i, delta)}
            onRemove={() => (c.stories?.length ? setRemoving(c) : remove(c.id))}
          />
        </EditFold>
      ))}
      <Button icon={Plus} onClick={() => setDraft((list) => [...list, { id: newId('chapter'), title: '', text: '', photo: null }])}>
        Add a chapter
      </Button>
      {removing ? (
        <ConfirmDialog
          title="Remove this chapter?"
          body={<p>It has stories they told in their own voice. Those will be removed too, once you save.</p>}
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
    </SetupPage>
  );
}
