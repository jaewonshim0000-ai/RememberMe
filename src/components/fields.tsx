import { useId, useRef, useState, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { Camera, Mic, Plus, Square, Trash2 } from 'lucide-react';
import { MAX_AUDIO_BYTES, prepareImage, recordingSupported } from '../lib/media';
import { useStore } from '../lib/store';
import { dayKey, dayName, WEEK } from '../lib/schedule';
import type { AudioRef, Days, PhotoRef } from '../lib/types';
import { Photo } from './Photo';
import { AudioButton } from './Sound';
import { DEFAULT_MAX_RECORDING_SECONDS, useRecorder } from './useRecorder';

export function Field({ label, hint, children, id }: { label: ReactNode; hint?: ReactNode; children: ReactNode; id: string }) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      {hint ? (
        <p className="field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
      {children}
    </div>
  );
}

/** A one-line answer that grows when it's long, so all of it can be read. */
function LineInput({ onChange, ...rest }: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange'> & { onChange: (v: string) => void }) {
  return (
    <textarea
      {...rest}
      className="input input-line"
      rows={1}
      enterKeyHint="done"
      onChange={(e) => onChange(e.target.value.replace(/\n/g, ' '))}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
        e.preventDefault();
        e.currentTarget.blur();
      }}
    />
  );
}

/** A short choice that is on or off. */
function Chip({ on, onClick, label, children }: { on: boolean; onClick: () => void; label?: string; children: ReactNode }) {
  return (
    <button type="button" className="segment" aria-pressed={on} aria-label={label} onClick={onClick}>
      {children}
    </button>
  );
}

/** Which days something happens on. Choosing none, or all seven, means every day. With `once`, it can be for today only. */
export function DaysField({
  days,
  date,
  what,
  once = false,
  onChange,
}: {
  days: Days | undefined;
  date?: string;
  what: string;
  once?: boolean;
  onChange: (when: { days: Days | undefined; date: string | undefined }) => void;
}) {
  const id = useId();
  const [choosing, setChoosing] = useState(!!days?.length);
  const chosen = days ?? [];
  const toggle = (day: number) => {
    const next = WEEK.filter((d) => (d === day ? !chosen.includes(d) : chosen.includes(d)));
    onChange({ days: next.length === 0 || next.length === WEEK.length ? undefined : next, date: undefined });
  };
  const pick = (value: string | undefined) => {
    setChoosing(false);
    onChange({ days: undefined, date: value });
  };
  return (
    <div className="field days-field">
      <p className="field-label" id={id}>
        Which days?
      </p>
      <div className="segmented" role="group" aria-label={`Days for ${what}`}>
        <Chip on={!choosing && !date} onClick={() => pick(undefined)}>
          Every day
        </Chip>
        {once ? (
          <Chip on={!choosing && !!date} onClick={() => pick(dayKey(new Date()))}>
            Just today
          </Chip>
        ) : null}
        <Chip
          on={choosing}
          onClick={() => {
            setChoosing(true);
            onChange({ days, date: undefined });
          }}
        >
          Choose days
        </Chip>
      </div>
      {choosing ? (
        <div className="segmented days-grid" role="group" aria-label="The days">
          {WEEK.map((d) => (
            <Chip key={d} on={chosen.includes(d)} label={dayName(d, 'long')} onClick={() => toggle(d)}>
              {dayName(d, 'short')}
            </Chip>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Any number of short choices, each on or off. */
export function ChoiceField({
  label,
  options,
  chosen,
  onChange,
}: {
  label: string;
  options: Array<{ id: string; label: string }>;
  chosen: string[];
  onChange: (ids: string[]) => void;
}) {
  const id = useId();
  return (
    <div className="field">
      <p className="field-label" id={id}>
        {label}
      </p>
      <div className="segmented" role="group" aria-labelledby={id}>
        {options.map((o) => (
          <Chip key={o.id} on={chosen.includes(o.id)} onClick={() => onChange(chosen.includes(o.id) ? chosen.filter((x) => x !== o.id) : [...chosen, o.id])}>
            {o.label}
          </Chip>
        ))}
      </div>
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  hint,
  placeholder,
  type = 'text',
  maxLength = 200,
  autoComplete = 'off',
  inputMode,
}: {
  label: ReactNode;
  value: string;
  onChange: (v: string) => void;
  hint?: ReactNode;
  placeholder?: string;
  type?: 'text' | 'tel' | 'time' | 'date' | 'password';
  maxLength?: number;
  autoComplete?: string;
  inputMode?: 'text' | 'tel' | 'numeric' | 'url';
}) {
  const id = useId();
  const shared = { id, value, placeholder, maxLength, autoComplete, 'aria-describedby': hint ? `${id}-hint` : undefined };
  return (
    <Field label={label} hint={hint} id={id}>
      {type === 'text' && !inputMode ? (
        <LineInput {...shared} onChange={onChange} />
      ) : (
        <input {...shared} className="input" type={type} inputMode={inputMode} onChange={(e) => onChange(e.target.value)} />
      )}
    </Field>
  );
}

export function TextArea({
  label,
  value,
  onChange,
  hint,
  placeholder,
  rows = 3,
  maxLength = 600,
}: {
  label: ReactNode;
  value: string;
  onChange: (v: string) => void;
  hint?: ReactNode;
  placeholder?: string;
  rows?: number;
  maxLength?: number;
}) {
  const id = useId();
  return (
    <Field label={label} hint={hint} id={id}>
      <textarea
        id={id}
        className="input textarea"
        value={value}
        rows={rows}
        placeholder={placeholder}
        maxLength={maxLength}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}

/** A list of short lines, such as landmarks or personal details. */
export function ListField({
  label,
  items,
  onChange,
  addLabel,
  itemLabel,
  placeholder,
}: {
  label: string;
  items: string[];
  onChange: (items: string[]) => void;
  addLabel: string;
  itemLabel: string;
  placeholder?: string;
}) {
  const groupId = useId();
  return (
    <fieldset className="field fieldset" aria-labelledby={groupId}>
      <legend id={groupId} className="field-label">
        {label}
      </legend>
      {items.length === 0 ? <p className="field-hint">None yet.</p> : null}
      {items.map((item, i) => (
        <div key={i} className="list-field-row">
          <LineInput
            value={item}
            placeholder={placeholder}
            maxLength={200}
            aria-label={`${itemLabel} ${i + 1}`}
            onChange={(v) => onChange(items.map((x, j) => (j === i ? v : x)))}
          />
          <button
            type="button"
            className="icon-btn"
            aria-label={`Remove ${itemLabel.toLowerCase()} ${i + 1}`}
            onClick={() => onChange(items.filter((_, j) => j !== i))}
          >
            <Trash2 size={22} strokeWidth={2.5} aria-hidden />
          </button>
        </div>
      ))}
      <button type="button" className="btn btn-secondary btn-md" onClick={() => onChange([...items, ''])}>
        <Plus size={22} strokeWidth={2.5} aria-hidden />
        <span>{addLabel}</span>
      </button>
    </fieldset>
  );
}

/** Choose, describe, or remove a photo. Photos are shrunk and kept on this device. */
export function PhotoField({
  label,
  value,
  onChange,
  kind = 'scene',
  defaultAlt,
  name,
  hint,
  bare = false,
}: {
  label: string;
  value: PhotoRef | null;
  onChange: (v: PhotoRef | null) => void;
  kind?: 'person' | 'scene';
  defaultAlt: string;
  name?: string;
  hint?: ReactNode;
  /** The words above it are only for screen readers: the picture and its button say enough. */
  bare?: boolean;
}) {
  const { addMedia } = useStore();
  const inputRef = useRef<HTMLInputElement>(null);
  const altId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const blob = await prepareImage(file);
      const id = await addMedia(blob);
      onChange({ id, alt: value?.alt?.trim() ? value.alt : defaultAlt });
    } catch (e) {
      setError(e instanceof Error ? e.message : "That photo couldn't be added.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <fieldset className="field fieldset">
      <legend className={bare ? 'sr-only' : undefined}>{label}</legend>
      {hint ? <p className="field-hint">{hint}</p> : null}
      <div className={`photo-field photo-field-${kind}`}>
        <Photo photo={value} kind={kind} name={name} className={kind === 'person' ? 'photo-round' : 'photo-thumb'} />
        <button type="button" className="btn btn-secondary btn-lg" onClick={() => inputRef.current?.click()} disabled={busy}>
          <Camera size={24} strokeWidth={2.4} aria-hidden />
          <span>{busy ? 'Adding…' : value ? 'Change photo' : 'Add a photo'}</span>
        </button>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => choose(e.target.files?.[0])}
      />
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}
      {value ? (
        <details className="fold photo-more">
          <summary>Describe or remove the photo</summary>
          <div className="edit-fold-body">
            <div className="field">
              <label className="field-label" htmlFor={altId}>
                The photo in words
              </label>
              <p className="field-hint">Read aloud to anyone who can’t see it.</p>
              <LineInput id={altId} value={value.alt} maxLength={200} onChange={(alt) => onChange({ ...value, alt })} />
            </div>
            <button type="button" className="btn btn-quiet btn-md" onClick={() => onChange(null)}>
              <Trash2 size={22} strokeWidth={2.5} aria-hidden />
              <span>Remove photo</span>
            </button>
          </div>
        </details>
      ) : null}
    </fieldset>
  );
}

/** Record or choose a short recording, with its words as a text alternative. */
export function AudioField({
  label,
  value,
  onChange,
  hint,
  transcriptLabel = 'The words, for reading',
  maxBytes = MAX_AUDIO_BYTES,
  maxSeconds = DEFAULT_MAX_RECORDING_SECONDS,
  chooseLabel = 'Choose a sound file',
  noun = 'recording',
}: {
  label: string;
  value: AudioRef | null;
  onChange: (v: AudioRef | null) => void;
  /** What to say, or what it's for. */
  hint?: ReactNode;
  transcriptLabel?: string;
  maxBytes?: number;
  maxSeconds?: number;
  chooseLabel?: string;
  /** Word used on the Play and Remove buttons, e.g. "music". */
  noun?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const transcriptId = useId();
  const { recording, seconds, busy, error, setError, start, stop, store } = useRecorder({
    maxBytes,
    maxSeconds,
    otherwise: 'choose an audio file',
    onSaved: (id) => onChange({ id, transcript: value?.transcript ?? '' }),
  });

  const chooseFile = async (file: File | undefined) => {
    if (inputRef.current) inputRef.current.value = '';
    if (!file) return;
    setError(null);
    if (!file.type.startsWith('audio/')) {
      setError('Please choose an audio file.');
      return;
    }
    await store(file);
  };

  return (
    <fieldset className="field fieldset audio-field">
      <legend>{label}</legend>
      {hint ? <p className="field-hint">{hint}</p> : null}
      {value ? (
        <>
          <AudioButton audio={value} label={`Play ${noun}`} showTranscript={false} />
          <div className="field">
            <label className="field-label" htmlFor={transcriptId}>
              {transcriptLabel}
            </label>
            <textarea
              id={transcriptId}
              className="input textarea"
              rows={2}
              maxLength={400}
              value={value.transcript}
              onChange={(e) => onChange({ ...value, transcript: e.target.value })}
            />
          </div>
          <button type="button" className="btn btn-quiet btn-md" onClick={() => onChange(null)}>
            <Trash2 size={22} strokeWidth={2.5} aria-hidden />
            <span>Remove {noun}</span>
          </button>
        </>
      ) : recording ? (
        <div className="recording" role="status">
          <span className="recording-dot" aria-hidden />
          <span>
            Recording… {seconds}s of {maxSeconds}s
          </span>
          <button type="button" className="btn btn-danger btn-lg btn-block" onClick={stop}>
            <Square size={22} strokeWidth={2.5} aria-hidden />
            <span>Stop</span>
          </button>
        </div>
      ) : (
        <>
          {recordingSupported() ? (
            <button type="button" className="btn btn-secondary btn-lg btn-block" onClick={start} disabled={busy}>
              <Mic size={24} strokeWidth={2.4} aria-hidden />
              <span>Record it</span>
            </button>
          ) : null}
          <button type="button" className="h-link" onClick={() => inputRef.current?.click()} disabled={busy}>
            {busy ? 'Adding…' : chooseLabel}
          </button>
        </>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="audio/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => chooseFile(e.target.files?.[0])}
      />
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
