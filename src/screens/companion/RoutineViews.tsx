import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Circle, CircleCheck, Clock, ListChecks, Pause, Play, RotateCcw } from 'lucide-react';
import { useNav } from '../../app/nav';
import { backTarget, withFrom } from '../../app/paths';
import { Photo } from '../../components/Photo';
import { AudioButton, ReadAloudButton } from '../../components/Sound';
import { Button, Card, Heading, Notice, Screen, Stack, TopBar } from '../../components/ui';
import { formatClock, formatDate, formatTime, isOnDay, minutesOf, nextUp, pausedStep, stillToDo, todayEntries, toggleDone, upNext } from '../../lib/schedule';
import type { TodayEntry } from '../../lib/schedule';
import { useStore } from '../../lib/store';
import type { Routine } from '../../lib/types';
import { useNow } from '../../lib/useNow';
import { NextUpCard } from './Today';

export function RoutineFull() {
  const { data, save } = useStore();
  const { route, navigate } = useNav();
  const now = useNow();
  const back = backTarget(route);
  const entries = todayEntries(data.schedule, data.routines, now);
  const { entry: next, isNow } = upNext(entries, now);
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const [saveProblem, setSaveProblem] = useState(false);
  const toggle = (entry: TodayEntry) => {
    save((d) => ({ schedule: toggleDone(d.schedule, entry, new Date()) })).then(
      () => setSaveProblem(false),
      () => setSaveProblem(true),
    );
  };

  return (
    <Screen
      tone="routine"
      top={<TopBar back={{ label: back.label, onClick: () => navigate(back.path) }} getHelp={() => navigate('/help')} />}
    >
      <Heading icon={Clock} sub={formatDate(now)}>
        Routine
      </Heading>
      <Stack>
        <NextUpCard
          solid
          entry={next}
          isNow={isNow}
          hasEntries={entries.length > 0}
          onDone={toggle}
          onStart={(id) => navigate(withFrom(`/routine/${id}`, route))}
        />

        <Card>
          <h2 className="card-title">
            <Clock size={24} strokeWidth={2.5} aria-hidden /> Today
          </h2>
          {entries.length ? (
            <ol className="schedule">
              {entries.map((e) => {
                const isNext = next?.key === e.key;
                const earlier = !isNext && minutesOf(e.time) < nowMins;
                const done = e.doneAt !== null;
                return (
                  <li key={e.key} className={`schedule-row${isNext ? ' is-next' : ''}${earlier ? ' is-earlier' : ''}${done ? ' is-done' : ''}`}>
                    <span className="schedule-time">{formatTime(e.time)}</span>
                    <span className="schedule-label">
                      <span>
                        {e.label}
                        {e.doneAt !== null ? <span className="schedule-done">Done at {formatClock(new Date(e.doneAt))}</span> : null}
                      </span>
                      {isNext ? <span className="badge">{isNow ? 'Now' : 'Next'}</span> : null}
                    </span>
                    {/* Routines are done by finishing their steps. Later things can't be ticked by accident. */}
                    {!e.routineId && (done || earlier || isNext) ? (
                      <button type="button" className="schedule-tick" aria-pressed={done} aria-label={`Done: ${e.label}`} onClick={() => toggle(e)}>
                        {done ? <CircleCheck size={34} strokeWidth={2.5} aria-hidden /> : <Circle size={34} strokeWidth={2.5} aria-hidden />}
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          ) : (
            <p>A helper can plan the day in Helper setup.</p>
          )}
          {saveProblem ? <Notice tone="warn">That couldn't be saved. Please try again.</Notice> : null}
        </Card>

        <Card>
          <h2 className="card-title">Step by step</h2>
          {data.routines.length ? (
            <div className="routine-list">
              {data.routines.map((r) => (
                <RoutineStartRow
                  key={r.id}
                  routine={r}
                  isNext={next?.routineId === r.id}
                  onOpen={() => navigate(withFrom(`/routine/${r.id}`, route))}
                />
              ))}
            </div>
          ) : (
            <p>No step-by-step routines yet. A helper can add them in Helper setup.</p>
          )}
        </Card>
      </Stack>
    </Screen>
  );
}

function RoutineStartRow({ routine, isNext, onOpen }: { routine: Routine; isNext: boolean; onOpen: () => void }) {
  const total = routine.steps.length;
  const now = useNow();
  const paused = pausedStep(routine, now);
  // On other days its time would suggest it's planned for today.
  const time = routine.scheduleTime && isOnDay(routine.days, now) ? ` · ${formatTime(routine.scheduleTime)}` : '';
  const photo = routine.steps.find((s) => s.photo)?.photo ?? null;
  return (
    <button type="button" className={`routine-row${isNext ? ' is-next' : ''}`} onClick={onOpen}>
      <span className="routine-thumb" aria-hidden>
        {photo ? <Photo photo={{ id: photo.id, alt: '' }} /> : <ListChecks size={34} strokeWidth={2.25} />}
      </span>
      <span className="routine-row-text">
        <span className="routine-row-title">{routine.title || 'Untitled routine'}</span>
        <span className="routine-row-sub">
          {paused !== null
            ? `Paused at step ${paused + 1} of ${total}`
            : `${total} ${total === 1 ? 'step' : 'steps'}${time}`}
        </span>
      </span>
      <span className="routine-row-go" aria-hidden>
        {paused !== null ? <Pause size={20} fill="currentColor" strokeWidth={2} /> : <Play size={20} fill="currentColor" strokeWidth={2} />}
      </span>
    </button>
  );
}

type Phase = 'resume-choice' | 'step' | 'done';

/**
 * One step per screen, with Back, Next step, Read aloud and Finish for now.
 * Progress is saved on every step so the person can pick up later.
 */
export function RoutinePlayer() {
  const { data, save } = useStore();
  const { route, navigate } = useNav();
  const now = useNow();
  const routine = data.routines.find((r) => r.id === route.id);
  const total = routine?.steps.length ?? 0;
  // Read once, on opening: a fresh clock, as the list behind may have been open since yesterday.
  const [saved] = useState(() => (routine ? pausedStep(routine, new Date()) : null) ?? 0);
  const [phase, setPhase] = useState<Phase>(saved ? 'resume-choice' : 'step');
  const [index, setIndex] = useState(saved);
  const [saveProblem, setSaveProblem] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const backPath = withFrom('/routine', route);

  // Move focus to the step text when the step changes, for screen readers.
  useEffect(() => {
    const heading = headingRef.current;
    heading?.closest('.screen-scroll')?.scrollTo?.({ top: 0 });
    heading?.focus({ preventScroll: true });
  }, [index, phase]);

  if (!routine) {
    return (
      <Screen tone="routine" top={<TopBar back={{ label: 'Back to Routine', onClick: () => navigate(backPath) }} />}>
        <Heading icon={Clock}>Not found</Heading>
        <Stack>
          <Notice>This routine is no longer here.</Notice>
          <Button variant="call" onClick={() => navigate(backPath)}>
            Go to Routine
          </Button>
        </Stack>
      </Screen>
    );
  }

  const writeProgress = (stepIndex: number) => {
    const routines = data.routines.map((r) => (r.id === routine.id ? { ...r, progress: { stepIndex, updatedAt: Date.now() } } : r));
    save({ routines }).then(
      () => setSaveProblem(false),
      () => setSaveProblem(true),
    );
  };

  const goTo = (next: number) => {
    setIndex(next);
    writeProgress(next);
  };

  const top = (
    <TopBar
      back={{
        label: 'Finish for now',
        onClick: () => {
          if (phase === 'step') writeProgress(index);
          navigate(backPath);
        },
      }}
      getHelp={() => {
        if (phase === 'step') writeProgress(index);
        navigate('/help');
      }}
    />
  );

  if (total === 0) {
    return (
      <Screen tone="routine" band={false} top={top}>
        <h1 className="heading-plain" tabIndex={-1} data-screen-heading>
          {routine.title || 'Routine'}
        </h1>
        <Notice>This routine has no steps yet. A helper can add them in Helper setup.</Notice>
      </Screen>
    );
  }

  if (phase === 'resume-choice') {
    return (
      <Screen tone="routine" band={false} top={top}>
        <h1 className="heading-plain" tabIndex={-1} data-screen-heading ref={headingRef}>
          {routine.title}
        </h1>
        <Stack>
          <p className="big-text">
            Welcome back. You stopped at step {saved + 1} of {total}.
          </p>
          <button type="button" className="btn btn-go btn-xl btn-block" onClick={() => setPhase('step')}>
            <Play size={24} fill="currentColor" strokeWidth={2} aria-hidden />
            <span>Carry on from step {saved + 1}</span>
          </button>
          <Button
            icon={RotateCcw}
            onClick={() => {
              setPhase('step');
              goTo(0);
            }}
          >
            Start from the beginning
          </Button>
        </Stack>
      </Screen>
    );
  }

  if (phase === 'done') {
    const name = data.profile.preferredName.trim();
    // What comes next today, leaving out the routine just finished.
    const after = nextUp(
      stillToDo(todayEntries(data.schedule, data.routines, now)).filter((e) => e.routineId !== routine.id),
      now,
    );
    const afterRoutine = after?.routineId ? data.routines.find((r) => r.id === after.routineId) : undefined;
    const afterPhoto = afterRoutine?.steps.find((s) => s.photo)?.photo ?? null;
    return (
      <Screen
        tone="routine"
        fill
        top={<TopBar back={{ label: 'Back to Routine', onClick: () => navigate(backPath) }} getHelp={() => navigate('/help')} />}
      >
        <div className="done-body">
          <div className="done-mark" aria-hidden>
            <Check size={96} strokeWidth={3} />
          </div>
          <h1 className="done-title" tabIndex={-1} data-screen-heading ref={headingRef}>
            All done
          </h1>
          <p className="done-text">
            You finished “{routine.title}”.{name ? ` Well done, ${name}.` : ''}
          </p>
          {after ? (
            <div className="done-next">
              <span className="done-next-thumb" aria-hidden>
                {afterPhoto ? <Photo photo={{ id: afterPhoto.id, alt: '' }} className="next-up-img" /> : <Clock size={30} strokeWidth={2.5} />}
              </span>
              <p>
                <b>Next:</b> {after.label} at {formatTime(after.time)}.
              </p>
            </div>
          ) : null}
          <button type="button" className="btn btn-go btn-xl btn-block" onClick={() => navigate(backPath)}>
            <span>Back to Routine</span>
          </button>
        </div>
      </Screen>
    );
  }

  const step = routine.steps[Math.min(index, total - 1)];
  const isLast = index >= total - 1;
  const showWords = !!step.audio && step.audio.transcript.trim() !== '' && step.audio.transcript.trim() !== step.text.trim();

  return (
    <Screen
      tone="routine"
      band={false}
      top={top}
      footer={
        <div className="player-controls">
          <Button icon={ArrowLeft} onClick={() => goTo(index - 1)} disabled={index === 0} block={false} className="grow">
            Back
          </Button>
          {isLast ? (
            <Button
              variant="primary"
              icon={Check}
              block={false}
              className="grow-2"
              onClick={() => {
                writeProgress(total);
                setPhase('done');
              }}
            >
              All done
            </Button>
          ) : (
            <Button variant="primary" icon={ArrowRight} iconEnd block={false} className="grow-2" onClick={() => goTo(index + 1)}>
              Next step
            </Button>
          )}
        </div>
      }
    >
      <p className="step-count">
        {routine.title} · Step {index + 1} of {total}
      </p>
      <div className="step-progress" aria-hidden>
        {routine.steps.map((s, i) => (
          <span key={s.id} className={i <= index ? 'is-done' : ''} />
        ))}
      </div>
      {step.photo ? <Photo photo={step.photo} className="photo-wide step-photo" /> : null}
      <h1 className="step-text" tabIndex={-1} data-screen-heading ref={headingRef}>
        {step.text || 'This step has no words yet.'}
      </h1>
      <div className="step-sounds">
        {step.audio ? <AudioButton audio={step.audio} label="Hear it" className="btn-hear" showTranscript={false} /> : null}
        <ReadAloudButton text={step.text} />
      </div>
      {showWords && step.audio ? (
        <p className="transcript">
          <span className="transcript-label">What it says: </span>“{step.audio.transcript}”
        </p>
      ) : null}
      {saveProblem ? <Notice tone="warn">Your place couldn't be saved on this device, but you can keep going.</Notice> : null}
    </Screen>
  );
}
