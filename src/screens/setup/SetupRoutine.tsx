import { useState } from 'react';
import { ChevronRight, Lock, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useNav } from '../../app/nav';
import { AudioField, DaysField, Field, PhotoField, TextArea, TextField } from '../../components/fields';
import { ConfirmDialog } from '../../components/Modal';
import { Photo } from '../../components/Photo';
import { ShowBeforeUnlock } from '../../components/Switch';
import { Button, Card, Notice } from '../../components/ui';
import { newId } from '../../lib/defaults';
import { daysLabel, formatClock, formatTime, isValidTime, minutesOf, noteTimeOf, noteUntil, pausedStep, USUAL_MINUTES } from '../../lib/schedule';
import { useStore } from '../../lib/store';
import { NIGHT_WORDS } from '../../lib/talk';
import type { Approvals, Routine, RoutineStep, Schedule, ScheduleItem } from '../../lib/types';
import { EditFold, MoveTools, SectionTitle, SetupPage, useDraft } from './common';

/** Until then it shows as "Now". */
const LENGTHS: ReadonlyArray<[minutes: number, label: string]> = [
  [30, 'About half an hour'],
  [60, 'About an hour'],
  [120, 'About 2 hours'],
  [180, 'About 3 hours'],
  [300, 'Most of the morning or afternoon'],
];

interface Draft {
  schedule: Schedule;
  routineCue: boolean;
  noteText: string;
  /** "HH:MM", or "" for the end of the day. */
  noteTime: string;
  noteShow: boolean;
}

export function mergeRoutineApprovals(base: Approvals, d: Draft): Approvals {
  return { ...base, routineCue: d.routineCue && !!d.schedule.lockedCue.trim(), note: d.noteShow && !!d.noteText.trim() };
}

function noteDraft(note: Schedule['note']): Pick<Draft, 'noteText' | 'noteTime'> {
  return { noteText: note?.text ?? '', noteTime: note ? noteTimeOf(note.until) : '' };
}

export function SetupRoutine() {
  const { data, save } = useStore();
  const { navigate } = useNav();
  const { draft, setDraft, dirty, markSaved } = useDraft<Draft>(() => ({
    schedule: data.schedule,
    routineCue: data.approvals.routineCue,
    ...noteDraft(data.schedule.note),
    noteShow: data.approvals.note,
  }));
  const savedNote = data.schedule.note;
  const noteEnded = !!savedNote && Date.now() >= savedNote.until;
  const s = draft.schedule;
  const setSchedule = (patch: Partial<Schedule>) => setDraft((d) => ({ ...d, schedule: { ...d.schedule, ...patch } }));
  const needsTime = (i: ScheduleItem) => !!i.label.trim() && !isValidTime(i.time);
  const invalid = s.items.some(needsTime);

  return (
    <SetupPage
      title="My day"
      dirty={dirty}
      previewSource={{
        ...data,
        schedule: { ...s, note: draft.noteText.trim() ? { text: draft.noteText, until: noteUntil(draft.noteTime, new Date()) } : null },
        approvals: mergeRoutineApprovals(data.approvals, draft),
      }}
      onSave={async () => {
        if (invalid) throw new Error('invalid time');
        const schedule: Schedule = {
          nightWords: s.nightWords?.trim(),
          lockedCue: s.lockedCue.trim(),
          note: !draft.noteText.trim()
            ? null
            : // An unchanged note keeps its end time, so saving later never brings back an ended note.
              savedNote && savedNote.text === draft.noteText.trim() && noteTimeOf(savedNote.until) === draft.noteTime
              ? savedNote
              : { text: draft.noteText.trim(), until: noteUntil(draft.noteTime, new Date()) },
          items: s.items
            .filter((i) => i.label.trim() && isValidTime(i.time))
            .map((i) => ({ ...i, label: i.label.trim() }))
            .sort((a, b) => minutesOf(a.time) - minutesOf(b.time)),
        };
        const approvals = mergeRoutineApprovals(data.approvals, { ...draft, schedule });
        await save({ schedule, approvals });
        markSaved({ schedule, routineCue: approvals.routineCue, ...noteDraft(schedule.note), noteShow: approvals.note });
      }}
    >
      <Card>
        <TextArea
          label="A note for today"
          hint="For example: You're at the dentist. Maya is in the waiting room and will drive you home."
          value={draft.noteText}
          onChange={(v) => setDraft((d) => ({ ...d, noteText: v }))}
          rows={3}
          maxLength={300}
        />
        <TextField
          label="Show until"
          type="time"
          hint="Leave empty to show it until the end of today."
          value={draft.noteTime}
          onChange={(v) => setDraft((d) => ({ ...d, noteTime: v }))}
        />
        {noteEnded && savedNote ? <Notice>{`This note ended at ${formatClock(new Date(savedNote.until))}.`}</Notice> : null}
        <ShowBeforeUnlock
          what="note for today"
          checked={draft.noteShow && !!draft.noteText.trim()}
          disabled={!draft.noteText.trim()}
          onChange={(v) => setDraft((d) => ({ ...d, noteShow: v }))}
          note={!draft.noteText.trim() ? 'Write a note first.' : undefined}
        />
        {draft.noteText ? (
          <Button size="md" icon={Trash2} onClick={() => setDraft((d) => ({ ...d, noteText: '', noteTime: '', noteShow: false }))}>
            Remove note
          </Button>
        ) : null}
      </Card>

      <Card>
        <TextField
          label="Reminder for the locked screen"
          hint='One short cue, for example "Lunch at noon".'
          value={s.lockedCue}
          onChange={(v) => setSchedule({ lockedCue: v })}
          maxLength={80}
        />
        <ShowBeforeUnlock
          what="routine reminder"
          checked={draft.routineCue && !!s.lockedCue.trim()}
          disabled={!s.lockedCue.trim()}
          onChange={(v) => setDraft((d) => ({ ...d, routineCue: v }))}
          note={!s.lockedCue.trim() ? 'Write a reminder first.' : undefined}
        />
      </Card>

      <Card>
        <TextArea
          label="Words for the night"
          hint={`Today shows these between 10 pm and 5 am, only after unlock. Leave empty to use: “${NIGHT_WORDS}”`}
          value={s.nightWords ?? ''}
          onChange={(nightWords) => setSchedule({ nightWords })}
          rows={3}
          maxLength={300}
        />
      </Card>

      <SectionTitle>The plan (only after unlock)</SectionTitle>
      <Card>
        {s.items.length === 0 ? <p className="field-hint">Nothing planned yet.</p> : null}
        {s.items.map((item, i) => {
          const what = item.label.trim() || `item ${i + 1}`;
          const setItem = (patch: Partial<ScheduleItem>) => setSchedule({ items: s.items.map((x) => (x.id === item.id ? { ...x, ...patch } : x)) });
          const minutes = item.minutes ?? USUAL_MINUTES;
          return (
            <EditFold
              key={item.id}
              startOpen={!data.schedule.items.some((x) => x.id === item.id)}
              lead={<span className="edit-fold-time">{isValidTime(item.time) ? formatTime(item.time) : '–'}</span>}
              title={item.label.trim() || 'Something new'}
              // Only what's out of the ordinary, so the day reads at a glance.
              sub={
                needsTime(item)
                  ? 'Needs a time'
                  : [minutes !== USUAL_MINUTES ? LENGTHS.find(([m]) => m === minutes)?.[1] : '', item.days ? daysLabel(item.days) : ''].filter(Boolean).join(' · ')
              }
            >
              <TextField label="What happens" value={item.label} placeholder="For example: Lunch" maxLength={80} onChange={(label) => setItem({ label })} />
              <Field label="Time" id={`time-${item.id}`}>
                <input
                  id={`time-${item.id}`}
                  className={`input input-time${needsTime(item) ? ' is-invalid' : ''}`}
                  type="time"
                  value={item.time}
                  onChange={(e) => setItem({ time: e.target.value })}
                />
              </Field>
              <Field label="How long" id={`length-${item.id}`}>
                <select
                  id={`length-${item.id}`}
                  className="input"
                  aria-label={`How long ${what} lasts`}
                  value={minutes}
                  onChange={(e) => setItem({ minutes: Number(e.target.value) })}
                >
                  {LENGTHS.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              <DaysField days={item.days} what={what} onChange={(days) => setItem({ days })} />
              {data.routines.length ? (
                <Field label="Steps to get ready first" hint="Today then shows a “Get ready” button for it." id={`ready-${item.id}`}>
                  <select
                    id={`ready-${item.id}`}
                    className="input"
                    aria-label={`Steps to get ready for ${what}`}
                    value={data.routines.some((r) => r.id === item.routineId) ? item.routineId : ''}
                    onChange={(e) => setItem({ routineId: e.target.value || undefined })}
                  >
                    <option value="">None</option>
                    {data.routines.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title || 'Untitled routine'}
                      </option>
                    ))}
                  </select>
                </Field>
              ) : null}
              <Button
                variant="quiet"
                size="md"
                icon={Trash2}
                aria-label={`Remove ${what}`}
                onClick={() => setSchedule({ items: s.items.filter((x) => x.id !== item.id) })}
              >
                Remove
              </Button>
            </EditFold>
          );
        })}
        {invalid ? (
          <p className="field-error" role="alert">
            Please give every item a time.
          </p>
        ) : null}
        <Button size="md" icon={Plus} onClick={() => setSchedule({ items: [...s.items, { id: newId('item'), time: '12:00', label: '' }] })}>
          Add to the plan
        </Button>
      </Card>

      <SectionTitle>Step-by-step routines</SectionTitle>
      <Card>
        <p className="field-hint">Saved separately. A routine with a time also appears in the plan.</p>
        <div className="stack stack-sm">
          {data.routines.map((r) => (
            <button key={r.id} type="button" className="list-button" onClick={() => navigate(`/setup/routine/${r.id}`)}>
              <span className="list-button-text">
                <span>{r.title || 'Untitled routine'}</span>
                <span className="list-button-sub">
                  {r.steps.length} {r.steps.length === 1 ? 'step' : 'steps'}
                  {r.scheduleTime ? ` · ${formatTime(r.scheduleTime)} · ${daysLabel(r.days)}` : ' · no set time'}
                </span>
              </span>
              <ChevronRight size={26} strokeWidth={2.5} aria-hidden />
            </button>
          ))}
        </div>
        <Button size="md" icon={Plus} onClick={() => navigate('/setup/routine/new')}>
          New routine
        </Button>
      </Card>
    </SetupPage>
  );
}

function emptyStep(): RoutineStep {
  return { id: newId('step'), text: '', photo: null, audio: null };
}

export function SetupRoutineEdit({ routineId }: { routineId: string }) {
  const { data, save } = useStore();
  const { navigate } = useNav();
  const { draft, setDraft, dirty, markSaved } = useDraft<Routine>(
    () =>
      data.routines.find((r) => r.id === routineId) ?? {
        id: newId('routine'),
        title: '',
        scheduleTime: null,
        steps: [emptyStep()],
        progress: null,
        order: data.routines.reduce((m, r) => Math.max(m, r.order + 1), 0),
      },
  );
  const [confirmRemove, setConfirmRemove] = useState(false);
  const saved = data.routines.find((r) => r.id === draft.id);
  const isNew = !saved;
  const savedSteps = saved?.steps ?? [];
  const set = (patch: Partial<Routine>) => setDraft((d) => ({ ...d, ...patch }));
  const setStep = (id: string, patch: Partial<RoutineStep>) =>
    setDraft((d) => ({ ...d, steps: d.steps.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
  const move = (index: number, delta: number) =>
    setDraft((d) => {
      const steps = [...d.steps];
      const target = index + delta;
      if (target < 0 || target >= steps.length) return d;
      [steps[index], steps[target]] = [steps[target], steps[index]];
      return { ...d, steps, progress: null };
    });
  const paused = pausedStep(draft, new Date());
  const badTime = draft.scheduleTime !== null && !isValidTime(draft.scheduleTime);

  return (
    <SetupPage
      title={isNew ? 'New routine' : draft.title || 'Routine'}
      dirty={dirty}
      backPath="/setup/routine"
      backLabel="Back to My day setup"
      onSave={async () => {
        if (badTime) throw new Error('invalid time');
        const steps = draft.steps.filter((s) => s.text.trim() || s.photo || s.audio).map((s) => ({ ...s, text: s.text.trim(), done: s.done?.trim() }));
        const progress = draft.progress && draft.progress.stepIndex <= steps.length ? draft.progress : null;
        const routine: Routine = { ...draft, title: draft.title.trim() || 'Untitled routine', steps, progress };
        const routines = data.routines.some((r) => r.id === routine.id)
          ? data.routines.map((r) => (r.id === routine.id ? routine : r))
          : [...data.routines, routine];
        await save({ routines });
        markSaved(routine);
      }}
    >
      <Card>
        <TextField label="Name of the routine" hint='For example: "Get ready to go out".' value={draft.title} onChange={(v) => set({ title: v })} maxLength={80} />
        <div className="field">
          <label className="field-label" htmlFor="routine-time">
            Time of day (optional)
          </label>
          <div className="button-row">
            <input
              id="routine-time"
              className={`input input-time${badTime ? ' is-invalid' : ''}`}
              type="time"
              value={draft.scheduleTime ?? ''}
              onChange={(e) => set({ scheduleTime: e.target.value || null })}
            />
            {draft.scheduleTime !== null ? (
              <Button size="md" variant="quiet" block={false} onClick={() => set({ scheduleTime: null })}>
                No set time
              </Button>
            ) : null}
          </div>
          {draft.scheduleTime !== null ? <DaysField days={draft.days} what="this routine" onChange={(days) => set({ days })} /> : null}
        </div>
        {paused !== null ? (
          <Notice icon={RotateCcw}>
            Paused at step {paused + 1}.{' '}
            <button type="button" className="inline-link" onClick={() => set({ progress: null })}>
              Start from the beginning next time
            </button>
          </Notice>
        ) : null}
      </Card>

      <SectionTitle>Steps</SectionTitle>
      {draft.steps.map((step, i) => (
        <EditFold
          key={step.id}
          startOpen={!savedSteps.some((s) => s.id === step.id)}
          lead={
            step.photo ? (
              <Photo photo={{ id: step.photo.id, alt: '' }} className="photo-thumb-sm" />
            ) : (
              <span className="edit-fold-num" aria-hidden>
                {i + 1}
              </span>
            )
          }
          title={step.text.trim() || 'A new step'}
          sub={`Step ${i + 1}${step.audio ? ' · has a recording' : ''}`}
        >
          <TextArea
            label="What to do"
            hint="One small step, in plain words. The first sentence shows large, for example: Pick up your keys. They are in the blue bowl."
            value={step.text}
            onChange={(v) => setStep(step.id, { text: v })}
            rows={3}
            maxLength={200}
          />
          <TextField
            label="Words on the button (optional)"
            hint="What they tap when it's done, for example: I have my keys."
            placeholder="I've done this"
            value={step.done ?? ''}
            onChange={(done) => setStep(step.id, { done })}
            maxLength={40}
          />
          <PhotoField label="Photo (optional)" value={step.photo} defaultAlt={step.text.trim() || `Step ${i + 1}`} onChange={(photo) => setStep(step.id, { photo })} />
          <AudioField label="Recording (optional)" value={step.audio} onChange={(audio) => setStep(step.id, { audio })} />
          <MoveTools
            what={`step ${i + 1}`}
            index={i}
            count={draft.steps.length}
            onMove={(delta) => move(i, delta)}
            onRemove={() => setDraft((d) => ({ ...d, steps: d.steps.filter((s) => s.id !== step.id), progress: null }))}
          />
        </EditFold>
      ))}
      <Button icon={Plus} onClick={() => setDraft((d) => ({ ...d, steps: [...d.steps, emptyStep()] }))}>
        Add a step
      </Button>
      {badTime ? (
        <p className="field-error" role="alert">
          Please choose a full time, or tap “No set time”.
        </p>
      ) : null}

      {!isNew ? (
        <Button variant="danger" size="md" icon={Trash2} onClick={() => setConfirmRemove(true)}>
          Remove this routine
        </Button>
      ) : null}
      {confirmRemove ? (
        <ConfirmDialog
          title="Remove this routine?"
          body={<p>“{draft.title || 'This routine'}” and its photos and recordings will be removed from this phone.</p>}
          confirmLabel="Remove routine"
          danger
          onCancel={() => setConfirmRemove(false)}
          onConfirm={async () => {
            setConfirmRemove(false);
            await save({ routines: data.routines.filter((r) => r.id !== draft.id) });
            markSaved(draft);
            navigate('/setup/routine', { replace: true });
          }}
        />
      ) : null}
      <p className="field-hint">
        <Lock size={16} strokeWidth={2.5} aria-hidden /> Step-by-step routines are only shown after unlock.
      </p>
    </SetupPage>
  );
}
