import type { ReactNode } from 'react';
import { Cake, Check, ChevronRight, Images, Lock, MessageSquareText, Mic, Music, Play, Settings2 } from 'lucide-react';
import { FeelBetterButton } from '../../components/FeelBetter';
import { useNav } from '../../app/nav';
import { TileGrid } from '../../components/TileGrid';
import { Photo } from '../../components/Photo';
import { BrandMark, Heading, Notice, Screen, TopBar } from '../../components/ui';
import {
  formatClock,
  formatDate,
  formatTime,
  isBirthday,
  partOfDay,
  pickForDay,
  todayEntries,
  toggleDone,
  upNext,
  type TodayEntry,
} from '../../lib/schedule';
import { useStore } from '../../lib/store';
import type { PhotoRef } from '../../lib/types';
import { useNow } from '../../lib/useNow';
import { TodayNoteCard } from '../../components/TodayNote';
import { sortContacts } from './FamilyViews';

export function NextUpCard({
  entry,
  isNow,
  hasEntries,
  onStart,
  onDone,
  onOpenRoutine,
  photo = null,
  solid = false,
}: {
  entry: TodayEntry | null;
  /** The entry has just started, rather than coming up. */
  isNow: boolean;
  hasEntries: boolean;
  onStart: (routineId: string) => void;
  /** Ticks off a plan item that is happening now. */
  onDone: (entry: TodayEntry) => void;
  onOpenRoutine?: () => void;
  /** A picture of the routine, shown beside its name. */
  photo?: PhotoRef | null;
  /** The Routine screen's solid green version. */
  solid?: boolean;
}) {
  const title = isNow ? 'Now' : 'Next up';
  return (
    <section className={`next-up${solid ? ' next-up-solid' : ''}`} aria-label={title}>
      {solid ? null : <span className="next-up-label">{title}</span>}
      {entry ? (
        <>
          <div className="next-up-row">
            {photo && !solid ? (
              <span className="next-up-photo" aria-hidden>
                <Photo photo={{ id: photo.id, alt: '' }} className="next-up-img" />
              </span>
            ) : null}
            <p className="next-up-main">
              {solid ? (
                <span className="next-up-label">
                  {title} · {formatTime(entry.time)}
                </span>
              ) : (
                <span className="next-up-time">{formatTime(entry.time)}</span>
              )}
              <span className="next-up-text">{entry.label}</span>
            </p>
          </div>
          {entry.routineId ? (
            <button
              type="button"
              className={`btn btn-xl btn-block ${solid ? 'btn-go-light' : 'btn-go'}`}
              aria-label={`Start: ${entry.label}`}
              onClick={() => onStart(entry.routineId as string)}
            >
              <Play size={24} fill="currentColor" strokeWidth={2} aria-hidden />
              <span>Start</span>
            </button>
          ) : isNow ? (
            <button
              type="button"
              className={`btn btn-xl btn-block ${solid ? 'btn-go-light' : 'btn-go'}`}
              aria-label={`I've done this: ${entry.label}`}
              onClick={() => onDone(entry)}
            >
              <Check size={26} strokeWidth={3} aria-hidden />
              <span>I've done this</span>
            </button>
          ) : null}
        </>
      ) : (
        <p className="next-up-main">
          {solid ? <span className="next-up-label">Next up</span> : null}
          <span className="next-up-text">{hasEntries ? "That's everything for today." : 'Nothing is planned for today.'}</span>
        </p>
      )}
      {onOpenRoutine ? (
        <button type="button" className="next-up-link" onClick={onOpenRoutine}>
          <span>See today's plan</span>
          <ChevronRight size={22} strokeWidth={2.5} aria-hidden />
        </button>
      ) : null}
    </section>
  );
}

/** One of the wide buttons under the four big pictures. */
export function WideTile({
  kind,
  label,
  hint,
  thumb,
  onClick,
}: {
  kind: 'memories' | 'music' | 'game' | 'sayings' | 'breathe' | 'chat' | 'needs';
  label: string;
  hint: string;
  thumb: ReactNode;
  onClick: () => void;
}) {
  return (
    <button type="button" className={`wide-tile wide-tile-${kind}`} onClick={onClick}>
      <span className="wide-tile-thumb" aria-hidden>
        {thumb}
      </span>
      <span className="wide-tile-text">
        <span className="wide-tile-label">{label}</span>
        <span className="wide-tile-hint">{hint}</span>
      </span>
      <ChevronRight size={28} strokeWidth={2.5} aria-hidden />
    </button>
  );
}

/** A photo for a wide button, or an icon when there is none. */
export function thumbFor(photo: PhotoRef | null | undefined, Icon: typeof Images): ReactNode {
  return photo ? (
    <Photo photo={{ id: photo.id, alt: '' }} className="wide-tile-img" />
  ) : (
    <span className="wide-tile-icon">
      <Icon size={42} strokeWidth={2.25} />
    </span>
  );
}

/** The daily companion's first screen after unlocking. */
export function Today() {
  const { data, save } = useStore();
  const { navigate, lock, flash } = useNav();
  const now = useNow();
  const entries = todayEntries(data.schedule, data.routines, now);
  const { entry: next, isNow } = upNext(entries, now);
  const part = partOfDay(now);
  const name = data.profile.preferredName.trim();
  const nextRoutine = next?.routineId ? data.routines.find((r) => r.id === next.routineId) : undefined;
  const nextPhoto = nextRoutine?.steps.find((s) => s.photo)?.photo ?? null;
  const familyPhoto = sortContacts(data.contacts).find((c) => c.photo)?.photo ?? null;
  const songPhoto = data.songs.find((s) => s.photo)?.photo ?? null;
  const base = import.meta.env.BASE_URL ?? '/';
  const memory = pickForDay(data.memories.filter((m) => m.photo), now);
  const birthdays = data.contacts.filter((c) => c.name.trim() && isBirthday(c.birthday, now));

  return (
    <Screen
      top={
        <TopBar
          left={
            <span className="brand">
              <BrandMark />
              RememberMe
            </span>
          }
          getHelp={() => navigate('/help')}
        />
      }
      label="Today"
    >
      <Heading
        media={data.profile.photo ? <Photo photo={data.profile.photo} kind="person" name={name} className="photo-today" /> : undefined}
        sub={`${formatDate(now)} · ${formatClock(now)}`}
      >
        {part === 'night' ? "It's night time" : `Good ${part}`}
        {name ? `, ${name}` : ''}
      </Heading>
      {flash === 'setup-done' ? (
        <Notice tone="ok" icon={Check}>
          All set. Add routines, memories and music any time in Helper setup.
        </Notice>
      ) : null}

      <TodayNoteCard note={data.schedule.note} />

      {birthdays.map((c) => (
        <button key={c.id} type="button" className="link-row birthday-row" onClick={() => navigate(`/family/${c.id}?from=today`)}>
          <span className="link-row-thumb" aria-hidden>
            <Cake size={36} strokeWidth={2.25} />
          </span>
          <span className="list-button-text">
            <span className="wide-tile-label">It's {c.name.trim()}'s birthday today</span>
            <span className="list-button-sub">See {c.name.trim()}, or call</span>
          </span>
          <ChevronRight size={28} strokeWidth={2.5} aria-hidden />
        </button>
      ))}

      <NextUpCard
        entry={next}
        isNow={isNow}
        hasEntries={entries.length > 0}
        photo={nextPhoto}
        onStart={(id) => navigate(`/routine/${id}?from=today`)}
        onDone={(entry) => void save((d) => ({ schedule: toggleDone(d.schedule, entry, new Date()) })).catch(() => undefined)}
        onOpenRoutine={() => navigate('/routine?from=today')}
      />

      <TileGrid
        onOpen={(tile) => navigate(`/${tile}?from=today`)}
        label="Home, Family, You and Routine"
        photos={{ home: data.home.photo, family: familyPhoto, you: data.profile.photo }}
      />

      <FeelBetterButton name={name} backLabel="Back to Today" />

      <div className="wide-tiles">
        {memory ? (
          <button type="button" className="photo-of-day" onClick={() => navigate(`/memories/${memory.id}`)}>
            <Photo photo={memory.photo && { id: memory.photo.id, alt: '' }} className="photo-of-day-img" />
            <span className="photo-of-day-text">
              <span className="wide-tile-label">Memories</span>
              <span className="wide-tile-hint">Today's photo{memory.title ? `: ${memory.title}` : ''}</span>
            </span>
            <ChevronRight size={28} strokeWidth={2.5} aria-hidden />
          </button>
        ) : (
          <WideTile kind="memories" label="Memories" hint="Photos to enjoy" thumb={thumbFor(null, Images)} onClick={() => navigate('/memories')} />
        )}
        <WideTile kind="music" label="Music" hint="Songs I love" thumb={thumbFor(songPhoto, Music)} onClick={() => navigate('/music')} />
        <WideTile
          kind="game"
          label="Things to do"
          hint="A game, old sayings, calm breathing"
          thumb={<img className="wide-tile-img" src={`${base}demo/cat.svg`} alt="" />}
          onClick={() => navigate('/play')}
        />
        {data.assistant.enabled ? (
          <WideTile
            kind="chat"
            label="Have a chat"
            hint="A friendly voice to talk with"
            thumb={thumbFor(null, Mic)}
            onClick={() => navigate('/chat')}
          />
        ) : null}
        <WideTile
          kind="needs"
          label="I need…"
          hint="Show or say how you feel"
          thumb={thumbFor(null, MessageSquareText)}
          onClick={() => navigate('/needs?from=today')}
        />
      </div>

      <div className="today-footer">
        {data.security.lockEnabled ? (
          <button type="button" className="btn btn-md btn-pill today-lock" onClick={lock}>
            <Lock size={24} strokeWidth={2.5} aria-hidden />
            <span>Lock</span>
          </button>
        ) : null}
        <button type="button" className="today-setup" onClick={() => navigate('/setup')}>
          <Settings2 size={22} strokeWidth={2.5} aria-hidden />
          <span>Helper setup</span>
        </button>
      </div>
    </Screen>
  );
}
