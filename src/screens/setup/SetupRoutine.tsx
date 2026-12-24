import { useId } from 'react';
import { ListChecks, MessageSquareText, Moon, Plus, RotateCcw } from 'lucide-react';
import { useNav } from '../../app/nav';
import { AudioField, DaysField, Field, PhotoField, TextArea, TextField } from '../../components/fields';
import { Big } from '../../components/Page';
import { Switch } from '../../components/Switch';
import { Button, Card, Notice } from '../../components/ui';
import { newId } from '../../lib/defaults';
import { dayKey, daysLabel, isValidTime, minutesOf, pausedStep, plainTime, USUAL_MINUTES } from '../../lib/schedule';
import { tidyApprovals } from '../../lib/shows';
import { useStore } from '../../lib/store';
import { NIGHT_WORDS } from '../../lib/talk';
import type { AppData, Routine, RoutineStep, ScheduleItem } from '../../lib/types';
import { quote } from '../../lib/who';
import { EditFold, EditPage, HelperPage, Lead, More, moved, MoveTools, RemoveButton, Row, SectionTitle, ThingList, useDraft, useWho } from './common';

/** Until then it shows as "Now". */
const LENGTHS: ReadonlyArray<[minutes: number, label: string]> = [
  [30, 'About half an hour'],
  [60, 'About an hour'],
  [120, 'About 2 hours'],
  [180, 'About 3 hours'],
  [300, 'Most of the morning or afternoon'],
];

/** For something new: the words, and when it usually is. */
const SUGGESTIONS: ReadonlyArray<[label: string, time: string]> = [
  ['Lunch', '12:00'],
  ['A visit', '15:00'],
  ['A walk', '10:30'],
];

/** Something for one day only is dropped once that day has gone. */
const current = (items: ScheduleItem[]) => items.filter((i) => !i.date || i.date >= dayKey(new Date()));
const steps = (n: number) => `${n} ${n === 1 ? 'step' : 'steps'}`;

const useDayBack = () => ({ words: `${useWho().Their} day`, path: '/setup/routine' });

/** What happens each day, in order, with the step-by-steps and the words that go with the day. */
export function SetupDay() {
  const { data } = useStore();
  const { navigate } = useNav();
  const who = useWho();
  const { schedule, routines } = data;
  const day = [
    ...current(schedule.items).map((i) => ({ id: i.id, time: i.time, name: i.label, sub: i.date ? 'Just today' : daysLabel(i.days), path: `/setup/plan/${i.id}` })),
    ...routines
      .filter((r) => r.scheduleTime)
      .map((r) => ({ id: r.id, time: r.scheduleTime as string, name: r.title, sub: `${daysLabel(r.days)}, ${steps(r.steps.length)}`, path: `/setup/routine/${r.id}` })),
  ].sort((a, b) => minutesOf(a.time) - minutesOf(b.time));

  return (
    <HelperPage title={`${who.Their} day`} back={{ words: `${who.Name}’s pages`, path: '/setup/pages' }} tab="pages">
      {day.length ? (
        <ul className="h-plan">
          {day.map((e) => (
            <li key={e.id}>
              <b className="h-time">{plainTime(e.time)}</b>
              <span className="h-words">
                <span className="h-what">{e.name}</span>
                <span>{e.sub}</span>
              </span>
              <button type="button" className="h-change" aria-label={`Change ${e.name}`} onClick={() => navigate(e.path)}>
                Change
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="h-sub">Nothing yet. Meals, visits and walks are good things to start with.</p>
      )}
      <Big icon={Plus} onClick={() => navigate('/setup/plan/new')}>
        Add something
      </Big>

      <SectionTitle>Step-by-steps</SectionTitle>
      <p className="h-sub">Bigger things, one small step at a time.</p>
      <ThingList
        things={routines.map((r) => ({
          id: r.id,
          lead: <Lead photo={r.steps.find((s) => s.photo)?.photo} icon={ListChecks} shade="green" />,
          name: r.title || 'No name yet',
          sub: `${steps(r.steps.length)}${r.scheduleTime ? `, at ${plainTime(r.scheduleTime)}` : ''}`,
          path: `/setup/routine/${r.id}`,
        }))}
      />
      <Button icon={Plus} onClick={() => navigate('/setup/routine/new')}>
        Add a step-by-step
      </Button>

      <SectionTitle>A few kind words</SectionTitle>
      <div className="h-list">
        <Row
          lead={<Lead icon={MessageSquareText} shade="yellow" />}
          name="Today’s reminder"
          sub={schedule.lockedCue.trim() ? quote(schedule.lockedCue) : 'For the help screen'}
          path="/setup/routine/reminder"
        />
        <Row
          lead={<Lead icon={Moon} shade="indigo" />}
          name="Words for the night"
          sub={schedule.nightWords?.trim() ? quote(schedule.nightWords) : 'The app’s own words'}
          path="/setup/routine/night"
        />
      </div>
    </HelperPage>
  );
}

/** One thing in the day. Something new can come filled in, e.g. from What helps. */
export function SetupPlanEdit({ itemId }: { itemId: string }) {
  const { data, save } = useStore();
  const { route } = useNav();
  const who = useWho();
  const back = useDayBack();
  const lengthId = useId();
  const readyId = useId();
  const saved = data.schedule.items.find((i) => i.id === itemId);
  const { draft, setDraft, dirty } = useDraft<ScheduleItem>(() => {
    if (saved) return saved;
    const asked = new URLSearchParams(route.path.split('?')[1]);
    return { id: newId('item'), label: asked.get('what') ?? '', time: asked.get('time') ?? '' };
  });
  const isNew = !saved;
  const set = (patch: Partial<ScheduleItem>) => setDraft((d) => ({ ...d, ...patch }));
  const what = draft.label.trim();

  return (
    <EditPage
      title={isNew ? `Add to ${who.their} day` : `Change ${saved.label}`}
      back={back}
      dirty={dirty}
      isNew={isNew}
      saveLabel={isNew ? 'Add it' : 'Save'}
      missing={!what ? 'Say what happens first.' : !isValidTime(draft.time) ? 'Choose a time first.' : null}
      onSave={() =>
        save(({ schedule }) => ({
          schedule: {
            ...schedule,
            items: [...current(schedule.items).filter((i) => i.id !== draft.id), { ...draft, label: what }].sort((a, b) => minutesOf(a.time) - minutesOf(b.time)),
          },
        }))
      }
    >
      <TextField label="What happens?" value={draft.label} maxLength={80} onChange={(label) => set({ label })} />
      {isNew ? (
        <div className="segmented" role="group" aria-label="Ideas">
          {SUGGESTIONS.map(([label, time]) => (
            <button key={label} type="button" className="segment" onClick={() => set({ label, time: draft.time || time })}>
              {label}
            </button>
          ))}
        </div>
      ) : null}
      <TextField label="What time?" type="time" value={draft.time} onChange={(time) => set({ time })} />
      <DaysField days={draft.days} date={draft.date} once what={what || 'this'} onChange={set} />
      <More title={data.routines.length ? 'How long, and getting ready' : 'How long it lasts'} open={!!draft.minutes || !!draft.routineId}>
        <Field label="How long?" hint="Until then, Today shows it as happening now." id={lengthId}>
          <select id={lengthId} className="input" value={draft.minutes ?? USUAL_MINUTES} onChange={(e) => set({ minutes: Number(e.target.value) })}>
            {LENGTHS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        {data.routines.length ? (
          <Field label="Steps to get ready first" hint="Today then has a “Get ready” button for it." id={readyId}>
            <select
              id={readyId}
              className="input"
              value={data.routines.some((r) => r.id === draft.routineId) ? draft.routineId : ''}
              onChange={(e) => set({ routineId: e.target.value || undefined })}
            >
              <option value="">None</option>
              {data.routines.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title || 'No name yet'}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
      </More>
      {isNew ? null : (
        <RemoveButton
          what={`“${saved.label}”`}
          body={`It goes from every day in ${who.their} plan.`}
          back={back.path}
          onRemove={() => save(({ schedule }) => ({ schedule: { ...schedule, items: current(schedule.items).filter((i) => i.id !== draft.id) } }))}
        />
      )}
    </EditPage>
  );
}

/** One short line for the help screen that shows without the person's numbers. */
export function SetupReminder() {
  const { data, save } = useStore();
  const who = useWho();
  const { draft, setDraft, dirty } = useDraft(() => ({ words: data.schedule.lockedCue, shows: data.approvals.routineCue }));
  return (
    <EditPage
      title="Today’s reminder"
      sub={`One short line for the help screen, for when ${who.name} can’t open the app.`}
      back={useDayBack()}
      dirty={dirty}
      onSave={() =>
        save((d) => {
          const next: AppData = { ...d, schedule: { ...d.schedule, lockedCue: draft.words.trim() }, approvals: { ...d.approvals, routineCue: draft.shows } };
          return { schedule: next.schedule, approvals: tidyApprovals(next) };
        })
      }
    >
      <TextField label="The reminder" placeholder="Lunch at noon" value={draft.words} maxLength={80} onChange={(words) => setDraft({ ...draft, words })} />
      <Card>
        <Switch
          label={`Show it without ${who.their} numbers`}
          description="Anyone holding the phone could read it. While this is off, it doesn’t show anywhere."
          checked={draft.shows && !!draft.words.trim()}
          disabled={!draft.words.trim()}
          onChange={(shows) => setDraft({ ...draft, shows })}
        />
      </Card>
    </EditPage>
  );
}

export function SetupNight() {
  const { data, save } = useStore();
  const who = useWho();
  const { draft, setDraft, dirty } = useDraft(() => data.schedule.nightWords ?? '');
  return (
    <EditPage
      title="Words for the night"
      sub={`${who.Name} sees these on Today between 10 at night and 5 in the morning.`}
      back={useDayBack()}
      dirty={dirty}
      onSave={() => save(({ schedule }) => ({ schedule: { ...schedule, nightWords: draft.trim() } }))}
    >
      <TextArea label="Your words" hint={`Leave this empty for the app’s own: “${NIGHT_WORDS}”`} value={draft} maxLength={300} onChange={setDraft} />
    </EditPage>
  );
}

function emptyStep(): RoutineStep {
  return { id: newId('step'), text: '', photo: null, audio: null };
}

/** Something bigger, broken into small steps. */
export function SetupRoutineEdit({ routineId }: { routineId: string }) {
  const { data, save } = useStore();
  const back = useDayBack();
  const saved = data.routines.find((r) => r.id === routineId);
  const { draft, setDraft, dirty } = useDraft<Routine>(
    () =>
      saved ?? {
        id: newId('routine'),
        title: '',
        scheduleTime: null,
        steps: [emptyStep()],
        progress: null,
        order: data.routines.reduce((m, r) => Math.max(m, r.order + 1), 0),
      },
  );
  const savedSteps = saved?.steps ?? [];
  const set = (patch: Partial<Routine>) => setDraft((d) => ({ ...d, ...patch }));
  const setStep = (id: string, patch: Partial<RoutineStep>) => setDraft((d) => ({ ...d, steps: d.steps.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
  const paused = pausedStep(draft, new Date());

  return (
    <EditPage
      title={saved ? saved.title || 'Step-by-step' : 'Add a step-by-step'}
      sub={saved ? undefined : 'One small step at a time, each with its own photo or voice if you like.'}
      back={back}
      dirty={dirty}
      missing={
        !draft.title.trim() ? 'Give it a name first.' : draft.scheduleTime !== null && !isValidTime(draft.scheduleTime) ? 'Choose a full time, or take the time away.' : null
      }
      onSave={() => {
        const kept = draft.steps.filter((s) => s.text.trim() || s.photo || s.audio).map((s) => ({ ...s, text: s.text.trim(), done: s.done?.trim() }));
        const progress = draft.progress && draft.progress.stepIndex <= kept.length ? draft.progress : null;
        const routine: Routine = { ...draft, title: draft.title.trim(), steps: kept, progress };
        return save(({ routines }) => ({ routines: routines.some((r) => r.id === routine.id) ? routines.map((r) => (r.id === routine.id ? routine : r)) : [...routines, routine] }));
      }}
    >
      <TextField label="What is it for?" placeholder="Get ready to go out" value={draft.title} onChange={(title) => set({ title })} maxLength={80} />
      <TextField label="What time?" hint="Leave it empty if it’s for any time." type="time" value={draft.scheduleTime ?? ''} onChange={(v) => set({ scheduleTime: v || null })} />
      {draft.scheduleTime !== null ? (
        <>
          <DaysField days={draft.days} what="this step-by-step" onChange={({ days }) => set({ days })} />
          <button type="button" className="h-link" onClick={() => set({ scheduleTime: null })}>
            Take the time away
          </button>
        </>
      ) : null}
      {paused !== null ? (
        <Notice icon={RotateCcw}>
          Stopped at step {paused + 1} today.{' '}
          <button type="button" className="link-button" onClick={() => set({ progress: null })}>
            Start from the beginning next time
          </button>
        </Notice>
      ) : null}

      <SectionTitle>The steps</SectionTitle>
      <div className="h-list is-roomy">
        {draft.steps.map((step, i) => (
          <EditFold
            key={step.id}
            startOpen={!savedSteps.some((s) => s.id === step.id)}
            lead={<Lead photo={step.photo} letter={String(i + 1)} shade="green" />}
            title={step.text.trim() || 'A new step'}
            sub={`Step ${i + 1}${step.audio ? ', with a recording' : ''}`}
          >
            <TextArea
              label="What to do"
              hint="The first sentence shows large: “Pick up your keys. They’re in the blue bowl.”"
              value={step.text}
              onChange={(text) => setStep(step.id, { text })}
              maxLength={200}
            />
            <PhotoField label="A photo of it" value={step.photo} defaultAlt={step.text.trim() || `Step ${i + 1}`} onChange={(photo) => setStep(step.id, { photo })} />
            <AudioField label="Someone saying it" value={step.audio} onChange={(audio) => setStep(step.id, { audio })} />
            <TextField
              label="Words on the button when it’s done"
              placeholder="I’ve done this"
              value={step.done ?? ''}
              onChange={(done) => setStep(step.id, { done })}
              maxLength={40}
            />
            <MoveTools
              what={`step ${i + 1}`}
              index={i}
              count={draft.steps.length}
              onMove={(delta) => set({ steps: moved(draft.steps, i, delta), progress: null })}
              onRemove={() => set({ steps: draft.steps.filter((s) => s.id !== step.id), progress: null })}
            />
          </EditFold>
        ))}
      </div>
      <Button icon={Plus} onClick={() => set({ steps: [...draft.steps, emptyStep()] })}>
        Add a step
      </Button>
      {saved ? (
        <RemoveButton
          what={saved.title ? `“${saved.title}”` : 'this step-by-step'}
          body="Its steps, photos and recordings go from this phone."
          back={back.path}
          onRemove={() => save(({ routines }) => ({ routines: routines.filter((r) => r.id !== draft.id) }))}
        />
      ) : null}
    </EditPage>
  );
}
