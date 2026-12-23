import { useEffect, useRef, useState } from 'react';
import { Check, Circle, Clock, ListChecks, Volume2 } from 'lucide-react';
import { useNav } from '../../app/nav';
import { backTarget, withFrom } from '../../app/paths';
import { Big, Empty, Foot, Page, Part, Title } from '../../components/Page';
import { Photo } from '../../components/Photo';
import { AudioButton, ReadAloudButton } from '../../components/Sound';
import { dayName, minutesOf, nextUp, pausedStep, plainTime, stillToDo, todayEntries, upNext, type TodayEntry } from '../../lib/schedule';
import { useStore } from '../../lib/store';
import { useNow } from '../../lib/useNow';
import { useToggleDone } from './Today';

/** The whole day on one page: a row for each thing, with the next one standing out. */
export function MyDay() {
  const { data } = useStore();
  const { route, navigate } = useNav();
  const now = useNow();
  const toggle = useToggleDone();
  const [saveProblem, setSaveProblem] = useState(false);
  const entries = todayEntries(data.schedule, data.routines, now);
  const { entry: next, isNow } = upNext(entries, now);
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const back = backTarget(route);
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const later = todayEntries(data.schedule, data.routines, tomorrow);
  const here = withFrom('/routine', route);

  if (route.more) {
    return (
      <Page tint="day" bar="today" back={{ label: 'Back to My day', onClick: () => navigate(here) }}>
        <Title>More about my day</Title>
        {data.routines.length ? (
          <Part title="Step by step">
            {data.routines.map((r) => {
              const photo = r.steps.find((s) => s.photo)?.photo;
              const paused = pausedStep(r, now);
              return (
                <button key={r.id} type="button" className="row" onClick={() => navigate(withFrom(`/routine/${r.id}`, route))}>
                  <span className="row-art" aria-hidden>
                    {photo ? <Photo photo={{ id: photo.id, alt: '' }} /> : <ListChecks size={40} strokeWidth={2} />}
                  </span>
                  <span className="row-text">
                    <b>{r.title || 'Something to do'}</b>
                    <span>{paused !== null ? `You stopped at step ${paused + 1} of ${r.steps.length}` : `${r.steps.length} ${r.steps.length === 1 ? 'step' : 'steps'}`}</span>
                  </span>
                </button>
              );
            })}
          </Part>
        ) : null}
        {later.length ? (
          <Part title={`Tomorrow is ${dayName(tomorrow.getDay(), 'long')}`}>
            <ol className="day">
              {later.map((e) => (
                <li key={e.key} className="day-row">
                  <span className="day-time">{plainTime(e.time)}</span>
                  <span className="day-what">{e.label}</span>
                </li>
              ))}
            </ol>
          </Part>
        ) : null}
      </Page>
    );
  }

  const tick = (e: TodayEntry) =>
    toggle(e).then(
      () => setSaveProblem(false),
      () => setSaveProblem(true),
    );

  return (
    <Page
      tint="cream"
      bar="today"
      back={{ label: back.label, onClick: () => navigate(back.path) }}
      more={data.routines.length || later.length ? { label: 'More about my day', onClick: () => navigate(`${here}&more=1`) } : undefined}
    >
      <Title>My day</Title>
      {entries.length ? (
        <ol className="day">
          {entries.map((e) => {
            const done = e.doneAt !== null;
            const isNext = next?.key === e.key;
            const missed = !done && !isNext && minutesOf(e.time) < nowMins;
            const steps = e.routineId ?? (isNext && !isNow ? e.prepId : null);
            // Later things can't be ticked by accident, and routines are done by finishing their steps.
            const canTick = !e.routineId && (done || missed || (isNext && isNow));
            const cls = `day-row${done ? ' is-done' : ''}${isNext ? ' is-next' : ''}`;
            const inside = (
              <>
                <span className="day-time">{plainTime(e.time)}</span>
                <span className="day-what">
                  {isNext ? (isNow ? 'Now: ' : 'Next: ') : ''}
                  {e.label}
                </span>
                {done ? (
                  <span className="day-done">
                    <Check size={34} strokeWidth={3.4} aria-hidden /> Done
                  </span>
                ) : canTick ? (
                  <Circle size={34} strokeWidth={2.6} aria-hidden />
                ) : null}
              </>
            );
            return (
              <li key={e.key}>
                {canTick ? (
                  <button type="button" className={cls} aria-pressed={done} aria-label={`Done: ${e.label}`} onClick={() => void tick(e)}>
                    {inside}
                  </button>
                ) : steps ? (
                  <button type="button" className={cls} onClick={() => navigate(withFrom(`/routine/${steps}`, route))}>
                    {inside}
                  </button>
                ) : (
                  <div className={cls}>{inside}</div>
                )}
              </li>
            );
          })}
        </ol>
      ) : (
        <Empty icon={Clock} title="Nothing planned today">
          Your plan for the day will be here. A helper can plan it in Helper setup.
        </Empty>
      )}
      {saveProblem ? (
        <p className="aside" role="alert">
          That couldn't be saved. Please try again.
        </p>
      ) : null}
    </Page>
  );
}

/** "Pick up your keys. They are in the blue bowl." The first sentence is what to do; the rest is detail. */
export function splitStep(text: string): [what: string, detail: string] {
  const m = /^(.+?(?<!\b(?:Mr|Mrs|Ms|Dr|St))[.!?])\s+(.+)$/s.exec(text.trim());
  return m ? [m[1], m[2]] : [text.trim(), ''];
}

/**
 * One step per screen. Progress is saved on every step, so the person can stop
 * and pick up again later the same day.
 */
export function RoutinePlayer() {
  const { data, save } = useStore();
  const { route, navigate } = useNav();
  const now = useNow();
  const routine = data.routines.find((r) => r.id === route.id);
  const total = routine?.steps.length ?? 0;
  // Read once, on opening: a fresh clock, as the page behind may have been open since yesterday.
  const [saved] = useState(() => (routine ? pausedStep(routine, new Date()) : null) ?? 0);
  const [phase, setPhase] = useState<'resume' | 'step' | 'done'>(saved ? 'resume' : 'step');
  const [index, setIndex] = useState(saved);
  const [saveProblem, setSaveProblem] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const backPath = route.from === 'help' ? '/routine?from=help' : '/today';
  const stop = { label: 'Stop', onClick: () => navigate(backPath) };

  // Move focus to the step's words when the step changes, for screen readers.
  useEffect(() => {
    const heading = headingRef.current;
    heading?.closest('.screen-scroll')?.scrollTo?.({ top: 0 });
    heading?.focus({ preventScroll: true });
  }, [index, phase]);

  if (!routine || total === 0) {
    return (
      <Page tint="day" bar="today" back={{ label: 'Back to My day', onClick: () => navigate(withFrom('/routine', route)) }}>
        <Title>{routine?.title || 'Not here any more'}</Title>
        <p className="words">{routine ? 'This has no steps yet. A helper can add them in Helper setup.' : 'These steps have been taken away.'}</p>
      </Page>
    );
  }

  const goTo = (to: number) => {
    setIndex(Math.min(to, total - 1));
    if (to >= total) setPhase('done');
    save((d) => ({ routines: d.routines.map((r) => (r.id === routine.id ? { ...r, progress: { stepIndex: to, updatedAt: Date.now() } } : r)) })).then(
      () => setSaveProblem(false),
      () => setSaveProblem(true),
    );
  };

  if (phase === 'resume') {
    return (
      <Page tint="day" bar="today" back={stop}>
        <Title headingRef={headingRef}>{routine.title}</Title>
        <p className="words">
          Welcome back. You stopped at step {saved + 1} of {total}.
        </p>
        <Foot>
          <Big
            look="plain"
            onClick={() => {
              setPhase('step');
              goTo(0);
            }}
          >
            Start from the beginning
          </Big>
          <Big onClick={() => setPhase('step')}>Carry on</Big>
        </Foot>
      </Page>
    );
  }

  if (phase === 'done') {
    const name = data.profile.preferredName.trim();
    // What comes next today, leaving out the routine just finished.
    const after = nextUp(
      stillToDo(todayEntries(data.schedule, data.routines, now)).filter((e) => e.routineId !== routine.id),
      now,
    );
    return (
      <Page tint="day" bar="today" className="centred">
        <Check size={150} strokeWidth={2.4} aria-hidden />
        <Title headingRef={headingRef}>All done{name ? `, ${name}` : ''}.</Title>
        {after ? (
          <p className="words">
            Next, at {plainTime(after.time)}: <b>{after.label}</b>
          </p>
        ) : null}
        <Foot>
          <Big onClick={() => navigate(backPath)}>{route.from === 'help' ? 'Back to My day' : 'Back to Today'}</Big>
        </Foot>
      </Page>
    );
  }

  const step = routine.steps[index];
  const [what, detail] = splitStep(step.text);
  return (
    <Page tint="day" bar="today" back={stop} className="step">
      <div className="step-count">
        <p>{routine.title}</p>
        <div aria-hidden>
          {routine.steps.map((s, i) => (
            <span key={s.id} className={i <= index ? 'is-done' : ''} />
          ))}
        </div>
        <p className="step-of">
          <span className="sr-only">Step </span>
          {index + 1} of {total}
        </p>
      </div>
      {step.photo ? <Photo photo={step.photo} className="page-photo" /> : null}
      <Title headingRef={headingRef}>{what || 'This step has no words yet.'}</Title>
      {detail ? <p className="words">{detail}</p> : null}
      {saveProblem ? <p className="aside">Your place couldn't be saved, but you can keep going.</p> : null}
      <Foot>
        <div className="pair">
          {step.audio ? <AudioButton audio={step.audio} label="Listen" icon={Volume2} look="big big-plain" showTranscript={false} /> : <ReadAloudButton text={step.text} label="Listen" look="big big-plain" />}
          {index > 0 ? (
            <Big look="plain" onClick={() => goTo(index - 1)}>
              Go back
            </Big>
          ) : null}
        </div>
        <Big icon={Check} onClick={() => goTo(index + 1)}>
          {step.done?.trim() || "I've done this"}
        </Big>
      </Foot>
    </Page>
  );
}
