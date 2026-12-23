import { useState, type ReactNode } from 'react';
import { Mic, Square, Trash2 } from 'lucide-react';
import { MAX_AUDIO_BYTES, recordingSupported } from '../lib/media';
import { formatDate, LOCALE } from '../lib/schedule';
import type { Story } from '../lib/types';
import { Big } from './Page';
import { AudioButton } from './Sound';
import { Card } from './ui';
import { useRecorder } from './useRecorder';

const MAX_STORY_SECONDS = 180;

/** Lets the person tell a story in their own voice. While they talk, the one thing to tap is the button that finishes. */
export function TellStory({ label, onAdd, beside }: {
  label: string;
  onAdd: (story: Story) => Promise<void>;
  /** Another button on the same line. */
  beside?: ReactNode;
}) {
  const [result, setResult] = useState<string | null>(null);
  const rec = useRecorder({
    maxBytes: MAX_AUDIO_BYTES,
    maxSeconds: MAX_STORY_SECONDS,
    otherwise: 'tell the story to someone with you',
    keepOnLeave: true,
    onSaved: (id) =>
      void onAdd({ audio: { id, transcript: '' }, at: Date.now() }).then(
        () => setResult('Your story is saved. It is under “More”.'),
        () => setResult("Your story couldn't be saved. Please try again."),
      ),
  });

  if (rec.recording) {
    return (
      <>
        <p role="status" className="aside">
          Listening. Take your time.
        </p>
        <Big look="stop" icon={Square} onClick={rec.stop}>
          I've finished
        </Big>
      </>
    );
  }
  const problem = rec.error ?? result;
  return (
    <>
      {problem ? (
        <p role="status" className="aside">
          {problem}
        </p>
      ) : null}
      <div className="pair">
        {recordingSupported() ? (
          <Big
            look="line"
            icon={beside ? undefined : Mic}
            disabled={rec.busy}
            onClick={() => {
              setResult(null);
              void rec.start();
            }}
          >
            {label}
          </Big>
        ) : null}
        {beside}
      </div>
    </>
  );
}

/** The stories they've told, newest first. */
export function StoryList({ stories }: { stories: Story[] | undefined }) {
  const day = (at: number) => new Date(at).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' });
  return (
    <>
      {[...(stories ?? [])].reverse().map((s) => (
        <AudioButton key={s.audio.id} audio={s.audio} label={`My story from ${day(s.at)}`} look="big big-line" showTranscript={false} />
      ))}
    </>
  );
}

/** For the Helper: hear or remove the stories the person has told. Shows nothing until there is one. */
export function StoriesField({ stories, onChange }: { stories: Story[] | undefined; onChange: (stories: Story[]) => void }) {
  if (!stories?.length) return null;
  return (
    <Card>
      <h2 className="card-title">Stories they've told</h2>
      <p className="field-hint">Recorded by the person, in their own voice.</p>
      {stories.map((s) => (
        <div key={s.audio.id} className="story-row">
          <AudioButton audio={s.audio} label={`Play story from ${formatDate(new Date(s.at))}`} showTranscript={false} />
          <button
            type="button"
            className="icon-btn"
            aria-label={`Remove story from ${formatDate(new Date(s.at))}`}
            onClick={() => onChange(stories.filter((x) => x !== s))}
          >
            <Trash2 size={22} strokeWidth={2.5} aria-hidden />
          </button>
        </div>
      ))}
    </Card>
  );
}
