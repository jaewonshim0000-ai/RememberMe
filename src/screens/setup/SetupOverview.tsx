import { useState } from 'react';
import { CalendarClock, ChartLine, House, Image, MessageSquareText, Mic, Music, UserRound, Users, type LucideIcon } from 'lucide-react';
import { useNav } from '../../app/nav';
import { TextArea, TextField } from '../../components/fields';
import { Big, Title } from '../../components/Page';
import { Photo } from '../../components/Photo';
import { Switch } from '../../components/Switch';
import { Button, Card } from '../../components/ui';
import { CHAT_IN_BUILD } from '../../lib/assistant';
import { ideasFor } from '../../lib/ideas';
import { remindersAvailable } from '../../lib/reminders';
import { dayKey, formatMonthDay, noteTimeOf, noteUntil, partOfDay, peopleIn, plainTime, timeInNote, todayEntries, upNext } from '../../lib/schedule';
import { tidyApprovals } from '../../lib/shows';
import { useStore } from '../../lib/store';
import type { AppData } from '../../lib/types';
import { useNow } from '../../lib/useNow';
import { listWords, sentence } from '../../lib/who';
import { useWidgetAdded } from '../../lib/widget';
import { sortContacts } from '../companion/FamilyViews';
import { useOneTapCalls } from './CallPermission';
import { GettingStarted, startList, stillStarting } from './GettingStarted';
import { Choices, EditPage, HelperPage, Lead, Row, SavedLine, useDraft, useWho, type Shade } from './common';
import { SaveBackupDialog } from './SaveBackupDialog';
import { TOUR } from './Tour';

const MONTH = 30 * 24 * 60 * 60 * 1000;

/** Everything is on this phone and nowhere else. */
export function backupDue({ setup }: Pick<AppData, 'setup'>, now: number): boolean {
  return setup.lastBackupAt === null || now - setup.lastBackupAt > MONTH;
}

/** "Next: walk with Sam, 10:30". */
function nowLine(data: AppData, now: Date): string {
  const entries = todayEntries(data.schedule, data.routines, now);
  const { entry, isNow } = upNext(entries, now);
  if (!entry) return entries.length ? 'Nothing more today' : 'Nothing planned today';
  const first = entry.label.split(' ')[0];
  // Names and initials keep their capital.
  const label = /^.[^a-z]/.test(first) || peopleIn(first, data.contacts).length ? entry.label : entry.label[0].toLowerCase() + entry.label.slice(1);
  return isNow ? `Now: ${label}` : `Next: ${label}, ${plainTime(entry.time)}`;
}

/** The helper's first page: how things are, the one thing that matters most, and what they come for most. */
export function SetupOverview() {
  const { data } = useStore();
  const { navigate } = useNav();
  const who = useWho();
  const now = useNow();
  const calls = useOneTapCalls();
  const [saving, setSaving] = useState(false);
  const last = data.setup.lastBackupAt;
  const idea = ideasFor(data, now, remindersAvailable())[0];
  const starts = startList(data, useWidgetAdded());
  const starting = stillStarting(data, starts);

  const todo =
    calls.allowed === false && data.contacts.some((c) => c.phone.trim())
      ? {
          title: 'Allow calls',
          sub: calls.refused
            ? 'If Android doesn’t ask, allow Phone for RememberMe in the phone’s settings.'
            : 'Call buttons don’t work from the phone’s lock screen yet.',
          button: 'Allow one-tap calls',
          act: calls.ask,
        }
      : starting
        ? null
        : backupDue(data, now.getTime())
        ? {
            title: 'Save a backup',
            sub: last === null ? 'Everything is on this phone only.' : `The last one was ${formatMonthDay(new Date(last))}.`,
            button: 'Save a backup',
            act: () => setSaving(true),
          }
        : idea
          ? { title: idea.text, sub: idea.why, button: idea.button, act: () => navigate(idea.path) }
          : null;

  const jobs: Array<{ Icon: LucideIcon; shade: Shade; label: string; path: string }> = [
    { Icon: MessageSquareText, shade: 'yellow', label: 'Leave a note for today', path: '/setup/note' },
    { Icon: CalendarClock, shade: 'green', label: `Change ${who.their} day`, path: '/setup/routine' },
    { Icon: Users, shade: 'orange', label: 'Add a person', path: '/setup/family/new' },
    { Icon: ChartLine, shade: 'purple', label: 'See what helps', path: '/setup/insights' },
  ];

  return (
    <HelperPage
      className="is-overview"
      back={{ words: `Back to ${who.name}`, path: '/today' }}
      tab="overview"
      title={`${who.Name}’s phone`}
      top={
        <div className="h-hello">
          <Photo photo={data.profile.photo && { id: data.profile.photo.id, alt: '' }} kind="person" name={who.name} />
          <div>
            <Title>{who.Name}’s phone</Title>
            <p className="h-sub">{nowLine(data, now)}</p>
          </div>
        </div>
      }
    >
      <SavedLine />
      {todo ? (
        <section className="card is-todo">
          <p className="h-kicker">One thing to do</p>
          <h2>{todo.title}</h2>
          {todo.sub ? <p className="h-sub">{todo.sub}</p> : null}
          <Big onClick={todo.act}>{todo.button}</Big>
        </section>
      ) : null}
      {starting ? <GettingStarted list={starts} /> : null}
      <h2 className="is-small">What would you like to do?</h2>
      <div className="h-jobs">
        {jobs.map(({ Icon, shade, label, path }) => (
          <button key={path} type="button" onClick={() => navigate(path)}>
            <span className={`h-lead h-${shade}`} aria-hidden>
              <Icon size={28} strokeWidth={2.4} />
            </span>
            {label}
          </button>
        ))}
      </div>
      <button type="button" className="h-link is-grey is-last" onClick={() => navigate(TOUR)}>
        Show me around
      </button>
      {saving ? <SaveBackupDialog onClose={() => setSaving(false)} onSaved={() => setSaving(false)} /> : null}
    </HelperPage>
  );
}

/** "3:00 this afternoon", or "9:00 tomorrow morning" once that time has gone today. */
function untilLabel(time: string, now: Date): string {
  const end = new Date(noteUntil(time, now));
  const today = dayKey(end) === dayKey(now);
  const part = partOfDay(end);
  return `${plainTime(time)} ${part === 'night' && today ? 'tonight' : `${today ? 'this' : 'tomorrow'} ${part}`}`;
}

/** A few words at the top of Today, until a set time. */
export function SetupNote() {
  const { data, save } = useStore();
  const { navigate } = useNav();
  const who = useWho();
  const now = useNow();
  const saved = data.schedule.note;
  const [current] = useState(() => (saved && saved.until > Date.now() ? saved : null));
  const { draft, setDraft, dirty } = useDraft(() => ({
    text: current?.text ?? '',
    time: current ? noteTimeOf(current.until) : '',
    byTime: !!current && !!noteTimeOf(current.until),
    // An old note's answer isn't carried over to a new one.
    shows: !!current && data.approvals.note,
  }));
  const [picked, setPicked] = useState(!!current);
  const [otherTime, setOtherTime] = useState(false);
  const [failed, setFailed] = useState(false);

  const store = (note: typeof current, shows: boolean) =>
    save((d) => {
      const next = { ...d, schedule: { ...d.schedule, note }, approvals: { ...d.approvals, note: shows } };
      return { schedule: next.schedule, approvals: tidyApprovals(next) };
    });

  return (
    <EditPage
      title="A note for today"
      sub={`${who.Name} sees this at the top of Today.`}
      back={{ words: 'Overview', path: '/setup' }}
      dirty={dirty}
      saveLabel={current ? 'Save the note' : 'Leave the note'}
      missing={!draft.text.trim() ? 'Write the note first.' : draft.byTime && !draft.time ? 'Choose the time first.' : null}
      onSave={async () => {
        const same = current && draft.byTime === !!noteTimeOf(current.until) && (!draft.byTime || draft.time === noteTimeOf(current.until));
        await store({ text: draft.text.trim(), until: same ? current.until : noteUntil(draft.byTime ? draft.time : '', new Date()) }, draft.shows);
      }}
    >
      <TextArea
        label="Your note"
        value={draft.text}
        placeholder="Maya is coming at 3:00. Your coat is by the door."
        maxLength={200}
        onChange={(text) => {
          const time = picked ? '' : timeInNote(text, now);
          setDraft({ ...draft, text, ...(picked ? {} : { time, byTime: !!time }) });
        }}
      />
      <section className="field">
        <h2 className="field-label">Show it until</h2>
        <Choices
          label="Show it until"
          chosen={draft.byTime ? 'time' : 'day'}
          options={[
            { id: 'time', label: draft.time ? untilLabel(draft.time, now) : 'A time you choose', sub: 'Then it goes away by itself' },
            { id: 'day', label: 'The end of today' },
          ]}
          onChoose={(id) => {
            setPicked(true);
            setDraft({ ...draft, byTime: id === 'time' });
          }}
        />
      </section>
      {draft.byTime && (!draft.time || otherTime) ? (
        <TextField
          label="What time?"
          type="time"
          value={draft.time}
          onChange={(time) => {
            setPicked(true);
            setOtherTime(true);
            setDraft({ ...draft, time });
          }}
        />
      ) : draft.byTime ? (
        <button type="button" className="h-link" onClick={() => setOtherTime(true)}>
          Choose another time
        </button>
      ) : null}
      {data.security.lockEnabled ? (
        <Card>
          <Switch
            label={`Show it without ${who.their} numbers`}
            description="Anyone holding the phone could read it."
            checked={draft.shows}
            onChange={(shows) => setDraft({ ...draft, shows })}
          />
        </Card>
      ) : null}
      {current ? (
        <Button
          variant="danger-line"
          onClick={() =>
            void store(null, false).then(
              () => navigate('/setup', { flash: 'saved' }),
              () => setFailed(true),
            )
          }
        >
          Take the note away
        </Button>
      ) : null}
      {failed ? (
        <p className="field-error" role="alert">
          That couldn’t be saved. Please try again.
        </p>
      ) : null}
    </EditPage>
  );
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Every page the person has, saying what's on it. */
export function SetupPages() {
  const { data } = useStore();
  const who = useWho();
  const { profile, home, contacts, schedule, routines, memories, songs, assistant } = data;
  const people = sortContacts(contacts);
  const names = people.map((c) => c.name.trim()).filter(Boolean);
  const things = schedule.items.filter((i) => !i.date || i.date >= dayKey(new Date())).length + routines.filter((r) => r.scheduleTime).length;
  const steps = routines.length;
  const places = [home.address.trim() && 'address', ...home.spaces.map((s) => s.label.trim().toLowerCase()), (home.photo || home.cue.trim()) && 'front door'].filter(
    (w): w is string => !!w,
  );
  const own = [profile.intro.trim() && `${who.their} words`, profile.chapters?.length && `${profile.intro.trim() ? '' : `${who.their} `}life story`].filter(Boolean);
  const art = <T,>(list: T[], photo: (x: T) => AppData['profile']['photo']) => list.map(photo).find((p) => p) ?? null;

  return (
    <HelperPage className="is-close is-pages" tab="pages" title={`${who.Name}’s pages`} sub="Tap a page to add to it or change it.">
      <div className="h-list">
        <Row
          lead={<Lead icon={CalendarClock} shade="green" />}
          name={`${who.Their} day`}
          sub={things || steps ? [things && count(things, 'thing'), steps && count(steps, 'step-by-step')].filter(Boolean).join(', ') : 'Nothing yet'}
          path="/setup/routine"
        />
        <Row
          lead={<Lead photo={art(people, (c) => c.photo)} icon={Users} shade="orange" />}
          name="Family"
          sub={names.length > 3 ? count(names.length, 'person', 'people') : names.length ? listWords(names) : 'No one yet'}
          path="/setup/family"
        />
        <Row
          lead={<Lead photo={home.photo} icon={House} shade="blue" />}
          name="Home"
          sub={places.length ? sentence(places.join(', ')) : 'Nothing yet'}
          path="/setup/home"
        />
        <Row
          lead={<Lead photo={art(memories, (m) => m.photo)} icon={Image} shade="yellow" />}
          name="Memories"
          sub={memories.length ? count(memories.length, 'photo') : 'None yet'}
          path="/setup/memories"
        />
        <Row
          lead={<Lead photo={art(songs, (s) => s.photo)} icon={Music} shade="pink" />}
          name="Music"
          sub={songs.length ? count(songs.length, 'song') : 'None yet'}
          path="/setup/music"
        />
        <Row
          lead={<Lead photo={profile.photo} icon={UserRound} shade="purple" />}
          name={`About ${who.name}`}
          sub={own.length ? sentence(own.join(' and ')) : 'Name, photo and life story'}
          path="/setup/you"
        />
        {CHAT_IN_BUILD ? (
          <Row lead={<Lead icon={Mic} shade="indigo" />} name="Chat with Claude" sub={assistant.enabled ? 'On' : 'Off'} path="/setup/chat" />
        ) : null}
      </div>
    </HelperPage>
  );
}
