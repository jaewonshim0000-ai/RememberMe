import { pickForDay } from './schedule';
import type { AppData } from './types';
import { whoIs } from './who';

export interface Idea {
  text: string;
  /** What it's good for. */
  why: string;
  button: string;
  path: string;
}

/**
 * A few things a Helper could add next. What matters when someone is stuck
 * comes first; the rest take turns, so one they can't do never blocks the list.
 */
export function ideasFor(data: AppData, now: Date, remindersOffered: boolean, max = 2): Idea[] {
  const { they, them, their, verb } = whoIs(data.profile);
  const people = data.contacts.filter((c) => c.name.trim());
  const callable = people.some((c) => c.phone.trim());
  const { contact, helpCard } = data.approvals;
  const first: Idea[] = [];
  if (!callable) {
    first.push({ text: `Add someone ${they} can call`, why: `It matters most when ${they} ${verb('are', 'is')} stuck.`, button: 'Add a person', path: '/setup/family/new' });
  } else if (data.security.lockEnabled && !contact.call && !helpCard.contact) {
    first.push({
      text: `Let ${them} call without ${their} numbers`,
      why: `Nobody can be called yet when the numbers won’t come.`,
      button: 'Choose what shows',
      path: '/setup/privacy',
    });
  }

  const quiet = people.find((c) => !c.voice);
  const untagged = people.length ? data.memories.find((m) => !m.people?.length) : undefined;
  const moodless = data.songs.find((s) => (s.audio || s.youtube) && !s.moods?.length);
  const lonely = people.find((c) => !c.about?.length);
  const named = (title: string, otherwise: string) => (title.trim() ? `“${title.trim()}”` : otherwise);
  const later: Array<Idea | false | undefined> = [
    !data.schedule.items.length && { text: `Put the first thing in ${their} day`, why: 'Then Today says what’s next.', button: 'Add something', path: '/setup/plan/new' },
    remindersOffered &&
      !data.prefs.reminders &&
      data.schedule.items.length > 0 && { text: 'Turn on reminders', why: `The phone makes a sound when something in ${their} day starts.`, button: 'See reminders', path: '/setup/reminders' },
    quiet && { text: `Record a message from ${quiet.name.trim()}`, why: `A voice ${they} ${verb('know', 'knows')}, there at any hour.`, button: 'Record it', path: `/setup/family/${quiet.id}` },
    lonely && { text: `Add a few facts about ${lonely.name.trim()}`, why: 'Something to talk about.', button: 'Add facts', path: `/setup/family/${lonely.id}` },
    !data.memories.length && { text: 'Add a few favourite photos', why: 'To look through alone or together.', button: 'Add a photo', path: '/setup/memories/new' },
    untagged && {
      text: `Say who is in ${named(untagged.title, 'a photo')}, if anyone`,
      why: 'Then it shows on their page too.',
      button: 'Say who’s in it',
      path: `/setup/memories/${untagged.id}`,
    },
    !data.songs.length && { text: `Add a song ${they} ${verb('love', 'loves')}`, why: 'Music often settles people when words don’t.', button: 'Add a song', path: '/setup/music/new' },
    moodless && {
      text: `Say if ${named(moodless.title, 'a song')} is calm or cheerful`,
      why: `Then ${they} can ask for either kind.`,
      button: 'Choose one',
      path: `/setup/music/${moodless.id}`,
    },
    !data.home.spaces.some((s) => s.hotspots.length) && {
      text: 'Show where everyday things are kept',
      why: 'Mark them on a photo of a room.',
      button: 'Open Home',
      path: '/setup/home',
    },
    !data.profile.chapters?.length && { text: `Write the first chapter of ${their} life story`, why: 'A few lines and a photo are plenty.', button: 'Start writing', path: '/setup/you/story' },
    !data.profile.needs?.length && { text: `Add ${their} own “I need…” buttons`, why: `Things ${they} often ${verb('ask', 'asks')} for.`, button: 'Add a button', path: '/setup/you/needs' },
    !data.schedule.nightWords?.trim() && { text: 'Write some kind words for the night', why: 'Today shows them after 10 at night.', button: 'Write them', path: '/setup/routine/night' },
  ];
  const rest = later.filter((i): i is Idea => !!i);
  const start = rest.length ? rest.indexOf(pickForDay(rest, now) as Idea) : 0;
  return [...first, ...rest.slice(start), ...rest.slice(0, start)].slice(0, max);
}
