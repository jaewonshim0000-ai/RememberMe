import { Check, Moon, Music, Wind } from 'lucide-react';
import { useMusic } from '../../app/music';
import { useNav } from '../../app/nav';
import { Big, Foot, Page, Title } from '../../components/Page';
import { Photo } from '../../components/Photo';
import { supportTiles, Tiles } from '../../components/Tiles';
import { TodayNoteStrip } from '../../components/TodayNote';
import {
  dayName,
  entryPhoto,
  formatMonthDay,
  isBirthday,
  partOfDay,
  pausedStep,
  plainTime,
  todayEntries,
  toggleDone,
  upNext,
  type TodayEntry,
} from '../../lib/schedule';
import { useStore } from '../../lib/store';
import { NIGHT_WORDS } from '../../lib/talk';
import { useNow } from '../../lib/useNow';
import { sortContacts } from './FamilyViews';

/** Ticks a plan item off, or takes the tick away. */
export function useToggleDone() {
  const { save } = useStore();
  return (entry: TodayEntry) => save((d) => ({ schedule: toggleDone(d.schedule, entry, new Date()) }));
}

/** The one thing to think about: what is happening now, or else what comes next, with one button. */
function NextCard({ now }: { now: Date }) {
  const { data } = useStore();
  const { navigate } = useNav();
  const toggle = useToggleDone();
  const entries = todayEntries(data.schedule, data.routines, now);
  const { entry, isNow } = upNext(entries, now);
  if (!entry) {
    return (
      <section className="next" aria-label="Next">
        <h2>{entries.length ? "That's everything for today." : 'Nothing is planned for today.'}</h2>
      </section>
    );
  }
  const photo = entryPhoto(entry, data.routines, data.contacts);
  const steps = entry.routineId ?? (isNow ? null : entry.prepId);
  const routine = data.routines.find((r) => r.id === steps);
  const carryOn = routine && pausedStep(routine, now) !== null;
  return (
    <section className="next" aria-label={isNow ? 'Now' : 'Next'}>
      <div className="next-row">
        {photo ? <Photo photo={{ id: photo.id, alt: '' }} /> : null}
        <div>
          <p>{isNow ? `Now, since ${plainTime(entry.time)}` : `Next, at ${plainTime(entry.time)}`}</p>
          <h2>{entry.label}</h2>
        </div>
      </div>
      {steps ? (
        <button type="button" className="next-go" onClick={() => navigate(`/routine/${steps}?from=today`)}>
          {carryOn ? 'Carry on' : entry.routineId ? 'Start' : 'Get ready'}
        </button>
      ) : isNow ? (
        <button type="button" className="next-go" onClick={() => void toggle(entry).catch(() => undefined)}>
          <Check size={30} strokeWidth={3} aria-hidden />
          I've done this
        </button>
      ) : null}
    </section>
  );
}

/** For someone up in the night: calm words, and calm things. Tomorrow's plan can wait. */
function Night({ now }: { now: Date }) {
  const { data } = useStore();
  const { navigate, flash } = useNav();
  const music = useMusic();
  const toggle = useToggleDone();
  const name = data.profile.preferredName.trim();
  const playing = music.state === 'playing' || music.state === 'waiting';
  // Only something that is due now, such as tablets at ten.
  const { entry, isNow } = upNext(todayEntries(data.schedule, data.routines, now), now);
  return (
    <Page tint="night" label="Today">
      <div className="night-clock">
        <Moon size={52} strokeWidth={2.2} aria-hidden />
        <p>
          {dayName(now.getDay(), 'long')} night <b>{plainTime(now)}</b>
        </p>
      </div>
      <Title>It's time to rest{name ? `, ${name}` : ''}.</Title>
      <p className="night-words">{data.schedule.nightWords?.trim() || NIGHT_WORDS}</p>
      {flash === 'setup-done' ? (
        <p className="strip" role="status">
          All set. To add more, tap Help, then You, then “For my helper”.
        </p>
      ) : null}
      <TodayNoteStrip note={data.schedule.note} />
      {isNow && entry ? (
        <button
          type="button"
          className="strip strip-go"
          onClick={() => (entry.routineId ? navigate(`/routine/${entry.routineId}?from=today`) : void toggle(entry).catch(() => undefined))}
        >
          <span>Now: {entry.label}</span>
          <b>{entry.routineId ? 'Start' : "I've done this"}</b>
        </button>
      ) : null}
      <Foot>
        {playing || music.moods.includes('calm') ? (
          <Big look="plain" icon={Music} onClick={() => (playing ? music.pause() : music.playMood('calm'))}>
            {playing ? 'Stop the music' : 'Play calm music'}
          </Big>
        ) : null}
        <Big look="plain" icon={Wind} onClick={() => navigate('/breathe?from=today')}>
          Breathe with me
        </Big>
        <Big look="stop" className="night-help" onClick={() => navigate('/help')}>
          Help
        </Big>
      </Foot>
    </Page>
  );
}

/** The daily companion's first screen after unlocking. */
export function Today() {
  const { data } = useStore();
  const { navigate, flash } = useNav();
  const now = useNow();
  const part = partOfDay(now);
  if (part === 'night') return <Night now={now} />;

  const name = data.profile.preferredName.trim();
  const familyPhoto = sortContacts(data.contacts).find((c) => c.photo)?.photo ?? null;
  const birthdays = data.contacts.filter((c) => c.name.trim() && isBirthday(c.birthday, now));

  return (
    <Page tint="cream" bar="today" label="Today" className="today">
      {/* What day it is, and the time: the questions asked most often. */}
      <header className="hello">
        {data.profile.photo ? <Photo photo={data.profile.photo} kind="person" name={name} /> : null}
        <div>
          <p>
            {isBirthday(data.profile.birthday, now) ? 'Happy birthday' : `Good ${part}`}
            {name ? `, ${name}` : ''}
          </p>
          <Title>{dayName(now.getDay(), 'long')}</Title>
          <p className="hello-date">
            {formatMonthDay(now)}, {plainTime(now)}
          </p>
        </div>
      </header>
      {flash === 'setup-done' ? (
        <p className="strip" role="status">
          All set. To add more, tap You, then “For my helper”.
        </p>
      ) : null}
      <TodayNoteStrip note={data.schedule.note} />
      {birthdays.map((c) => (
        <button key={c.id} type="button" className="strip strip-go" onClick={() => navigate(`/family/${c.id}?from=today`)}>
          <span>It's {c.name.trim()}'s birthday today</span>
          <b>See {c.name.trim()}</b>
        </button>
      ))}
      <NextCard now={now} />
      <Tiles
        label="Home, Family, You and My day"
        tiles={supportTiles({ home: data.home.photo, family: familyPhoto, you: data.profile.photo })}
        onOpen={(id) => navigate(`/${id}?from=today`)}
      />
    </Page>
  );
}
