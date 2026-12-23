import { useState } from 'react';
import { Lock, Plus, Trash2 } from 'lucide-react';
import { useNav } from '../../app/nav';
import { AudioField, ChoiceField, Field, PhotoField, TextArea, TextField } from '../../components/fields';
import { ConfirmDialog } from '../../components/Modal';
import { Photo } from '../../components/Photo';
import { StoriesField } from '../../components/Stories';
import { Button, Card, Notice } from '../../components/ui';
import { newId } from '../../lib/defaults';
import { useStore } from '../../lib/store';
import type { Memory } from '../../lib/types';
import { OrderRow, SetupPage, useDraft } from './common';

export function SetupMemories() {
  const { data, save } = useStore();
  const { navigate } = useNav();
  const [problem, setProblem] = useState<string | null>(null);
  const memories = data.memories;

  const move = async (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= memories.length) return;
    const next = [...memories];
    [next[index], next[target]] = [next[target], next[index]];
    try {
      await save({ memories: next.map((m, i) => ({ ...m, order: i })) });
      setProblem(null);
    } catch {
      setProblem("The order couldn't be saved. Please try again.");
    }
  };

  return (
    <SetupPage title="Memories" sub="Photos for enjoyment and conversation. No quizzes, no scores.">
      <p className="field-hint">
        <Lock size={16} strokeWidth={2.5} aria-hidden /> Memories are only shown after unlock. Changes here save straight away.
      </p>
      {memories.length === 0 ? <Notice>No photos yet.</Notice> : null}
      {problem ? <Notice tone="warn">{problem}</Notice> : null}
      <ul className="order-list">
        {memories.map((m, i) => {
          const who = data.contacts.filter((c) => c.name.trim() && m.people?.includes(c.id)).map((c) => c.name.trim());
          const told = m.stories?.length ?? 0;
          return (
            <OrderRow
              key={m.id}
              thumb={<Photo photo={m.photo && { id: m.photo.id, alt: '' }} className="photo-thumb-sm" />}
              name={m.title || 'Untitled photo'}
              sub={[who.join(', '), told ? `${told} ${told === 1 ? 'story' : 'stories'} told` : ''].filter(Boolean).join(' · ')}
              index={i}
              count={memories.length}
              onMove={(delta) => void move(i, delta)}
              onEdit={() => navigate(`/setup/memories/${m.id}`)}
            />
          );
        })}
      </ul>
      <Button variant="primary" icon={Plus} onClick={() => navigate('/setup/memories/new')}>
        Add a memory
      </Button>
    </SetupPage>
  );
}

export function SetupMemoryEdit({ memoryId }: { memoryId: string }) {
  const { data, save } = useStore();
  const { navigate } = useNav();
  const { draft, setDraft, dirty, markSaved } = useDraft<Memory>(
    () =>
      data.memories.find((m) => m.id === memoryId) ?? {
        id: newId('memory'),
        title: '',
        photo: null,
        caption: '',
        audio: null,
        order: data.memories.reduce((max, m) => Math.max(max, m.order + 1), 0),
      },
  );
  const [confirmRemove, setConfirmRemove] = useState(false);
  const isNew = !data.memories.some((m) => m.id === draft.id);
  const set = (patch: Partial<Memory>) => setDraft((d) => ({ ...d, ...patch }));
  const people = data.contacts.filter((c) => c.name.trim());

  return (
    <SetupPage
      title={isNew ? 'Add a memory' : draft.title || 'Memory'}
      dirty={dirty}
      backPath="/setup/memories"
      backLabel="Back to Memories setup"
      onSave={async () => {
        const memory: Memory = { ...draft, title: draft.title.trim(), caption: draft.caption.trim(), prompt: draft.prompt?.trim() };
        const memories = data.memories.some((m) => m.id === memory.id)
          ? data.memories.map((m) => (m.id === memory.id ? memory : m))
          : [...data.memories, memory];
        await save({ memories });
        markSaved(memory);
      }}
    >
      <Card>
        <PhotoField label="Photo" value={draft.photo} defaultAlt={draft.title.trim() || 'A family photo'} onChange={(photo) => set({ photo })} />
        <TextField label="Title" hint='For example: "Whitby beach, 1978".' value={draft.title} onChange={(v) => set({ title: v })} maxLength={80} />
        <TextArea label="Caption (optional)" value={draft.caption} onChange={(v) => set({ caption: v })} rows={2} maxLength={300} />
        {people.length ? (
          <ChoiceField
            label="Who is in it?"
            options={people.map((c) => ({ id: c.id, label: c.name.trim() }))}
            chosen={draft.people ?? []}
            onChange={(ids) => set({ people: ids })}
          />
        ) : null}
        <TextField
          label="Something to talk about (optional)"
          hint="An easy question with no wrong answer, for example “What do you like about the sea?” Leave empty to use one of ours."
          value={draft.prompt ?? ''}
          onChange={(prompt) => set({ prompt })}
          maxLength={120}
        />
      </Card>
      <Card>
        <AudioField label="A short recording (optional)" value={draft.audio} onChange={(audio) => set({ audio })} />
        <p className="field-hint">A story told by the person or someone they love. It only plays when someone taps it.</p>
        {draft.audio && people.length ? (
          <Field label="Whose voice is it?" hint="Their name goes on the button, like “Hear Maya's story”." id="memory-voice">
            <select id="memory-voice" className="input" value={people.some((c) => c.id === draft.voiceOf) ? draft.voiceOf : ''} onChange={(e) => set({ voiceOf: e.target.value || undefined })}>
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
      <StoriesField stories={draft.stories} onChange={(stories) => set({ stories })} />
      {!isNew ? (
        <Button variant="danger" size="md" icon={Trash2} onClick={() => setConfirmRemove(true)}>
          Remove this memory
        </Button>
      ) : null}
      {confirmRemove ? (
        <ConfirmDialog
          title="Remove this memory?"
          body={<p>The photo, caption and every recording and story will be removed from this phone.</p>}
          confirmLabel="Remove memory"
          danger
          onCancel={() => setConfirmRemove(false)}
          onConfirm={async () => {
            setConfirmRemove(false);
            await save({ memories: data.memories.filter((m) => m.id !== draft.id) });
            markSaved(draft);
            navigate('/setup/memories', { replace: true });
          }}
        />
      ) : null}
    </SetupPage>
  );
}
