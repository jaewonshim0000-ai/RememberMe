import { Check, ChevronRight } from 'lucide-react';
import { useNav } from '../../app/nav';
import type { AppData } from '../../lib/types';
import { whoIs } from '../../lib/who';
import { useSaver } from './common';

interface Start {
  label: string;
  done: boolean;
  path: string;
}

/** The first things worth adding, in the order they help most. `widget` is null where there are no widgets, as in a browser. */
export function startList(data: AppData, widget: boolean | null): Start[] {
  const { name, they, their, verb } = whoIs(data.profile);
  const { profile, home, contacts, schedule, routines, songs, memories, setup } = data;
  return [
    { label: `A photo of ${name}`, done: !!profile.photo, path: '/setup/you/name' },
    { label: `Someone ${they} can call`, done: contacts.some((c) => c.name.trim() && c.phone.trim()), path: '/setup/family/new' },
    { label: `${their[0].toUpperCase()}${their.slice(1)} front door`, done: !!home.photo || !!home.cue.trim(), path: '/setup/home/door' },
    { label: `Something in ${their} day`, done: schedule.items.length + routines.length > 0, path: '/setup/plan/new' },
    { label: `A song ${they} ${verb('love', 'loves')}`, done: songs.length > 0, path: '/setup/music/new' },
    { label: 'A favourite photo', done: memories.length > 0, path: '/setup/memories/new' },
    ...(widget === null ? [] : [{ label: 'A big button on the Home Screen', done: widget, path: '/setup/widget' }]),
    { label: 'A backup, in case the phone is lost', done: setup.lastBackupAt !== null, path: '/setup/backup' },
  ];
}

/** Whether there's enough left to be worth a list. One last thing goes under "One thing to do" instead. */
export const stillStarting = (data: AppData, list: Start[]) => !data.setup.startHidden && list.filter((s) => !s.done).length > 1;

/** What's in place and what isn't yet, for someone who has just set up. Goes away by itself once it's nearly done. */
export function GettingStarted({ list }: { list: Start[] }) {
  const { navigate } = useNav();
  const { problem, run } = useSaver();
  const done = list.filter((s) => s.done).length;
  const next = list.find((s) => !s.done);
  return (
    <section className="card h-starting" aria-labelledby="starting">
      <div className="h-steps">
        <h2 id="starting">Getting started</h2>
        <p>
          {done} of {list.length} done
        </p>
        <div aria-hidden>
          {list.map((s, i) => (
            <span key={s.path} className={i < done ? 'is-done' : undefined} />
          ))}
        </div>
      </div>
      <ul>
        {list.map((s) => (
          <li key={s.path}>
            {s.done ? (
              <p>
                <Check size={24} strokeWidth={3} aria-hidden />
                <span>
                  {s.label}
                  <span className="sr-only">, done</span>
                </span>
              </p>
            ) : (
              <button type="button" className={s === next ? 'is-next' : undefined} onClick={() => navigate(s.path)}>
                <span className="h-todo" aria-hidden />
                <span>{s.label}</span>
                <ChevronRight size={24} strokeWidth={2.4} aria-hidden />
              </button>
            )}
          </li>
        ))}
      </ul>
      {problem ? (
        <p className="field-error" role="alert">
          {problem}
        </p>
      ) : null}
      <button type="button" className="h-link is-grey" onClick={() => void run((d) => ({ setup: { ...d.setup, startHidden: true } }))}>
        Hide this list
      </button>
    </section>
  );
}
