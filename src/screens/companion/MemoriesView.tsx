import { useState } from 'react';
import { Heart, Image, Play, Trash2 } from 'lucide-react';
import { useNav } from '../../app/nav';
import { ConfirmDialog } from '../../components/Modal';
import { Big, Empty, Foot, Page, Part, Title } from '../../components/Page';
import { PeopleRow } from '../../components/PeopleRow';
import { Photo } from '../../components/Photo';
import { PhotoGrid } from '../../components/PhotoGrid';
import { AudioButton, ReadAloudButton } from '../../components/Sound';
import { StoryList, TellStory } from '../../components/Stories';
import { useStore } from '../../lib/store';
import { PHOTO_PROMPTS } from '../../lib/talk';
import type { Memory } from '../../lib/types';

const ALL = 'all';
const LOVED = 'loved';

/**
 * One familiar photo at a time, for enjoyment and conversation. There are no
 * quizzes or scores, and any photo can be skipped or removed.
 */
export function MemoriesView() {
  const { data } = useStore();
  const { route, navigate } = useNav();
  const all = data.memories;
  const index = Math.max(0, all.findIndex((m) => m.id === route.id));
  const memory = all[index];

  if (!memory) {
    return (
      <Page tint="memory" bar="enjoy" back={{ label: 'Back to Enjoy', onClick: () => navigate('/enjoy') }}>
        <Title>Memories</Title>
        <Empty icon={Image} title="No photos yet">
          Your favourite photos will be here, to look at and talk about. A helper can add them in Helper setup.
        </Empty>
      </Page>
    );
  }

  if (route.more) return <MoreMemories memory={memory} />;

  const step = (by: number) => navigate(`/memories/${all[(index + by + all.length) % all.length].id}`, { replace: true });
  const teller = data.contacts.find((c) => c.id === memory.voiceOf)?.name.trim();
  const spoken = [memory.title, memory.caption].map((s) => s.trim()).filter(Boolean).join('. ');
  return (
    <Page
      tint="memory"
      bar="enjoy"
      label="Memories"
      back={{ label: 'Back to Enjoy', onClick: () => navigate('/enjoy') }}
      more={{ label: 'More photos', onClick: () => navigate(`/memories/${memory.id}?more=1`) }}
    >
      <Photo photo={memory.photo} className="page-photo" />
      <div className="told" aria-live="polite">
        <Title>{memory.title.trim() || 'A photo'}</Title>
        {memory.caption ? <p>{memory.caption}</p> : null}
      </div>
      <Foot>
        {memory.audio ? (
          <AudioButton audio={memory.audio} label={teller ? `Hear ${teller}'s story` : 'Hear the story'} look="big big-fill snug" />
        ) : (
          <ReadAloudButton text={spoken} look="big big-fill snug" />
        )}
        {all.length > 1 ? (
          <div className="pair">
            <Big look="line" onClick={() => step(-1)}>
              Before
            </Big>
            <Big look="line" onClick={() => step(1)}>
              Next photo
            </Big>
          </div>
        ) : null}
      </Foot>
    </Page>
  );
}

/** Things to do with this photo, and every photo there is. */
function MoreMemories({ memory }: { memory: Memory }) {
  const { data, save } = useStore();
  const { navigate } = useNav();
  const [filter, setFilter] = useState(ALL);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const all = data.memories;

  const people = data.contacts.filter((c) => c.name.trim() && all.some((m) => m.people?.includes(c.id)));
  const filters = [
    { id: ALL, label: 'All' },
    ...(all.some((m) => m.loved) ? [{ id: LOVED, label: 'Ones I love' }] : []),
    ...people.map((c) => ({ id: c.id, label: c.name.trim() })),
  ];
  // Taking the last heart away also takes its filter away.
  const active = filters.some((f) => f.id === filter) ? filter : ALL;
  const shown = active === ALL ? all : all.filter((m) => (active === LOVED ? m.loved : m.people?.includes(active)));

  const change = (next: (all: Memory[]) => Memory[]) =>
    save((d) => ({ memories: next(d.memories) })).then(
      () => setProblem(null),
      () => setProblem("That couldn't be saved. Please try again."),
    );
  const setThis = (patch: (m: Memory) => Partial<Memory>) => (list: Memory[]) => list.map((m) => (m.id === memory.id ? { ...m, ...patch(m) } : m));

  return (
    <Page tint="memory" bar="enjoy" back={{ label: 'Back to this photo', onClick: () => navigate(`/memories/${memory.id}`) }}>
      <Title>{memory.title.trim() || 'This photo'}</Title>
      <Photo photo={memory.photo} className="page-photo" />
      <button type="button" className="big big-line love" aria-pressed={!!memory.loved} onClick={() => void change(setThis((m) => ({ loved: !m.loved })))}>
        <Heart size={30} strokeWidth={2.4} fill={memory.loved ? 'currentColor' : 'none'} aria-hidden />
        <span>I love this</span>
      </button>
      {memory.audio ? <ReadAloudButton text={[memory.title, memory.caption].map((s) => s.trim()).filter(Boolean).join('. ')} /> : null}
      <PeopleRow ids={memory.people} />
      <Part title="Something to talk about">
        <p>{memory.prompt?.trim() || PHOTO_PROMPTS[all.indexOf(memory) % PHOTO_PROMPTS.length]}</p>
        <TellStory label="Tell a story about this" onAdd={(story) => save((d) => ({ memories: setThis((m) => ({ stories: [...(m.stories ?? []), story] }))(d.memories) }))} />
        <StoryList stories={memory.stories} />
      </Part>
      <Part title="All my photos">
        {all.filter((m) => m.photo).length > 1 ? (
          <Big icon={Play} onClick={() => navigate('/show')}>
            Sit and watch them
          </Big>
        ) : null}
        {filters.length > 1 ? (
          <div className="choices" role="group" aria-label="Which photos">
            {filters.map((f) => (
              <button key={f.id} type="button" aria-pressed={active === f.id} onClick={() => setFilter(f.id)}>
                {f.label}
              </button>
            ))}
          </div>
        ) : null}
        <PhotoGrid memories={shown} />
      </Part>
      {problem ? (
        <p className="aside" role="alert">
          {problem}
        </p>
      ) : null}
      <button type="button" className="quiet" onClick={() => setConfirmRemove(true)}>
        <Trash2 size={24} strokeWidth={2.4} aria-hidden /> Remove “{memory.title.trim() || 'this photo'}”
      </button>
      {confirmRemove ? (
        <ConfirmDialog
          title="Remove this photo?"
          body={
            <p>
              “{memory.title || 'This memory'}”{memory.stories?.length ? ', and the stories you told about it,' : ''} will be taken out of Memories on this
              phone.
            </p>
          }
          confirmLabel="Remove it"
          cancelLabel="Keep it"
          danger
          onConfirm={() => {
            setConfirmRemove(false);
            void change((list) => list.filter((m) => m.id !== memory.id)).then(() => navigate('/memories', { replace: true }));
          }}
          onCancel={() => setConfirmRemove(false)}
        />
      ) : null}
    </Page>
  );
}
