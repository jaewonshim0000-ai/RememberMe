import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Heart, Image, MessageCircle, Mic, Square, Trash2 } from 'lucide-react';
import { useNav } from '../../app/nav';
import { ConfirmDialog } from '../../components/Modal';
import { Photo } from '../../components/Photo';
import { AudioButton, ReadAloudButton } from '../../components/Sound';
import { Button, Heading, Notice, Screen, Stack, TopBar } from '../../components/ui';
import { useRecorder } from '../../components/useRecorder';
import { MAX_AUDIO_BYTES, recordingSupported } from '../../lib/media';
import { LOCALE } from '../../lib/schedule';
import { useStore } from '../../lib/store';
import { PHOTO_PROMPTS } from '../../lib/talk';
import type { Memory } from '../../lib/types';

const ALL = 'all';
const LOVED = 'loved';
const MAX_STORY_SECONDS = 180;

/** Lets the person tell the story of a photo in their own voice, and hear it again. */
function Stories({ memory }: { memory: Memory }) {
  const { save } = useStore();
  const [result, setResult] = useState<'saved' | 'failed' | null>(null);
  const rec = useRecorder({
    maxBytes: MAX_AUDIO_BYTES,
    maxSeconds: MAX_STORY_SECONDS,
    otherwise: 'tell the story to someone with you',
    keepOnLeave: true,
    onSaved: (id) => {
      const story = { audio: { id, transcript: '' }, at: Date.now() };
      save((d) => ({ memories: d.memories.map((m) => (m.id === memory.id ? { ...m, stories: [...(m.stories ?? []), story] } : m)) })).then(
        () => setResult('saved'),
        () => setResult('failed'),
      );
    },
  });
  const stories = [...(memory.stories ?? [])].reverse();
  const day = (at: number) => new Date(at).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' });

  return (
    <>
      {rec.recording ? (
        <div className="story-recording">
          <p role="status">
            <span className="recording-dot" aria-hidden /> Listening. Take your time.
          </p>
          <button type="button" className="btn btn-danger btn-xl btn-block" onClick={rec.stop}>
            <Square size={24} fill="currentColor" strokeWidth={2} aria-hidden />
            <span>I've finished</span>
          </button>
        </div>
      ) : recordingSupported() ? (
        <Button
          icon={Mic}
          disabled={rec.busy}
          onClick={() => {
            setResult(null);
            void rec.start();
          }}
        >
          Tell a story about this
        </Button>
      ) : null}
      {rec.error ? <Notice tone="warn">{rec.error}</Notice> : null}
      {result === 'saved' ? (
        <Notice tone="ok" icon={Check}>
          Your story is saved here.
        </Notice>
      ) : null}
      {result === 'failed' ? <Notice tone="warn">Your story couldn't be saved. Please try again.</Notice> : null}
      {stories.map((s) => (
        <AudioButton key={s.audio.id} audio={s.audio} label={`Your story from ${day(s.at)}`} className="btn-tone-outline" showTranscript={false} />
      ))}
    </>
  );
}

/**
 * One familiar photo at a time, for enjoyment and conversation. There are no
 * quizzes or scores, and any memory can be skipped or removed.
 */
export function MemoriesView() {
  const { data, save } = useStore();
  const { route, navigate } = useNav();
  const all = data.memories;
  const [filter, setFilter] = useState(ALL);
  const [index, setIndex] = useState(() => Math.max(0, all.findIndex((m) => m.id === route.id)));
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const people = data.contacts.filter((c) => c.name.trim() && all.some((m) => m.people?.includes(c.id)));
  const filters = [
    { id: ALL, label: 'All' },
    ...(all.some((m) => m.loved) ? [{ id: LOVED, label: 'Ones I love' }] : []),
    ...people.map((c) => ({ id: c.id, label: c.name.trim() })),
  ];
  // Taking the last heart away also takes its filter away.
  const active = filters.some((f) => f.id === filter) ? filter : ALL;
  const memories = active === ALL ? all : all.filter((m) => (active === LOVED ? m.loved : m.people?.includes(active)));
  const safeIndex = Math.min(index, Math.max(0, memories.length - 1));
  const memory = memories[safeIndex];

  const top = <TopBar back={{ label: 'Back to Today', onClick: () => navigate('/today') }} getHelp={() => navigate('/help')} />;

  if (!memory) {
    return (
      <Screen tone="memories" top={top}>
        <Heading icon={Image}>Memories</Heading>
        <Notice>There are no photos here yet. A helper can add them in Helper setup.</Notice>
      </Screen>
    );
  }

  const change = async (next: (all: Memory[]) => Memory[], failed: string) => {
    try {
      await save((d) => ({ memories: next(d.memories) }));
      setProblem(null);
    } catch {
      setProblem(failed);
    }
  };

  const spoken = [memory.title, memory.caption].map((s) => s.trim()).filter(Boolean).join('. ');
  const inIt = data.contacts.filter((c) => c.name.trim() && memory.people?.includes(c.id));
  const prompt = memory.prompt?.trim() || PHOTO_PROMPTS[all.indexOf(memory) % PHOTO_PROMPTS.length];

  return (
    <Screen
      tone="memories"
      top={top}
      footer={
        memories.length > 1 ? (
          <div className="player-controls">
            <Button icon={ArrowLeft} block={false} className="grow" onClick={() => setIndex((safeIndex - 1 + memories.length) % memories.length)}>
              Back
            </Button>
            <Button
              variant="primary"
              icon={ArrowRight}
              iconEnd
              block={false}
              className="grow"
              onClick={() => setIndex((safeIndex + 1) % memories.length)}
            >
              Next photo
            </Button>
          </div>
        ) : undefined
      }
    >
      <Heading icon={Image} sub={`${safeIndex + 1} of ${memories.length}`}>
        Memories
      </Heading>
      <Stack>
        {filters.length > 1 ? (
          <div className="segmented memory-filters" role="group" aria-label="Which photos">
            {filters.map((f) => (
              <button
                key={f.id}
                type="button"
                className="segment"
                aria-pressed={active === f.id}
                onClick={() => {
                  setFilter(f.id);
                  setIndex(0);
                }}
              >
                {f.label}
              </button>
            ))}
          </div>
        ) : null}
        <article className="memory" aria-label={memory.title || 'Memory'} aria-live="polite">
          <Photo photo={memory.photo} className="photo-memory" />
          {memory.title ? <h2 className="memory-title">{memory.title}</h2> : null}
          {memory.caption ? <p className="big-text">{memory.caption}</p> : null}
        </article>
        {inIt.length ? (
          <div className="memory-people">
            {inIt.map((c) => (
              <button key={c.id} type="button" className="memory-person" aria-label={`See ${c.name.trim()}`} onClick={() => navigate(`/family/${c.id}?from=today`)}>
                <Photo photo={c.photo && { id: c.photo.id, alt: '' }} kind="person" name={c.name} />
                <span>{c.name.trim()}</span>
              </button>
            ))}
          </div>
        ) : null}
        <button
          type="button"
          className="btn btn-lg btn-block btn-love"
          aria-pressed={!!memory.loved}
          onClick={() =>
            void change(
              (list) => list.map((m) => (m.id === memory.id ? { ...m, loved: !memory.loved } : m)),
              "That couldn't be saved. Please try again.",
            )
          }
        >
          <Heart size={28} strokeWidth={2.5} fill={memory.loved ? 'currentColor' : 'none'} aria-hidden />
          <span>I love this one</span>
        </button>
        {memory.audio ? <AudioButton audio={memory.audio} label="Play the story" className="btn-memory" /> : null}
        {spoken ? <ReadAloudButton text={spoken} block={false} className="btn-pill btn-tone-outline" /> : null}
        <section className="memory-talk" aria-label="Something to talk about">
          <p className="memory-talk-kicker">
            <MessageCircle size={22} strokeWidth={2.5} aria-hidden /> Something to talk about
          </p>
          <p className="big-text">{prompt}</p>
          <Stories key={memory.id} memory={memory} />
        </section>
        {memories.length > 1 ? (
          <div className="memory-strip" aria-hidden>
            {memories.map((m, i) => (
              <span key={m.id} className={`memory-strip-item${i === safeIndex ? ' is-current' : ''}`}>
                {m.photo ? <Photo photo={{ id: m.photo.id, alt: '' }} /> : null}
              </span>
            ))}
          </div>
        ) : null}
        {problem ? <Notice tone="warn">{problem}</Notice> : null}
        <Button variant="quiet" size="md" icon={Trash2} onClick={() => setConfirmRemove(true)}>
          Remove this photo
        </Button>
      </Stack>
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
            void change((list) => list.filter((m) => m.id !== memory.id), "That photo couldn't be removed. Please try again.");
          }}
          onCancel={() => setConfirmRemove(false)}
        />
      ) : null}
    </Screen>
  );
}
