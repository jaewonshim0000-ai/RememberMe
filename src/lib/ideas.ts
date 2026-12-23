import { pickForDay } from './schedule';
import type { AppData } from './types';

export interface Idea {
  text: string;
  path: string;
}

/**
 * A few things a Helper could add next. What matters when someone is stuck
 * comes first; the rest take turns, so one they can't do never blocks the list.
 */
export function ideasFor(data: AppData, now: Date, remindersOffered: boolean, max = 2): Idea[] {
  const people = data.contacts.filter((c) => c.name.trim());
  const callable = people.some((c) => c.phone.trim());
  const { contact, helpCard } = data.approvals;
  const first: Idea[] = [];
  if (!callable) first.push({ text: 'Add someone they can call', path: '/setup/family' });
  else if (data.security.lockEnabled && !contact.call && !helpCard.contact) {
    first.push({ text: 'Let them call someone before unlocking', path: '/setup/privacy' });
  }

  const quiet = people.find((c) => !c.voice);
  const untagged = people.length ? data.memories.find((m) => !m.people?.length) : undefined;
  const moodless = data.songs.find((s) => s.audio && !s.moods?.length);
  const lonely = people.find((c) => !c.about?.length);
  const named = (title: string, otherwise: string) => (title.trim() ? `“${title.trim()}”` : otherwise);
  const later: Array<Idea | false | undefined> = [
    !data.schedule.items.length && { text: 'Put the first thing in the plan', path: '/setup/routine' },
    remindersOffered && !data.prefs.reminders && data.schedule.items.length > 0 && { text: 'Turn on reminders for the plan', path: '/setup/settings' },
    quiet && { text: `Record a message from ${quiet.name.trim()}`, path: `/setup/family/${quiet.id}` },
    lonely && { text: `Add a few facts about ${lonely.name.trim()}`, path: `/setup/family/${lonely.id}` },
    !data.memories.length && { text: 'Add a few favourite photos', path: '/setup/memories' },
    untagged && { text: `Say who is in ${named(untagged.title, 'a photo')}, if anyone`, path: `/setup/memories/${untagged.id}` },
    !data.songs.length && { text: 'Add a song they love', path: '/setup/music' },
    moodless && { text: `Say if ${named(moodless.title, 'a song')} is calm or cheerful`, path: `/setup/music/${moodless.id}` },
    !data.home.spaces.some((s) => s.hotspots.length) && { text: 'Show where everyday things are kept', path: '/setup/home' },
    !data.profile.chapters?.length && { text: 'Write the first chapter of their life story', path: '/setup/you/story' },
    !data.profile.needs?.length && { text: 'Add their own “I need…” buttons', path: '/setup/you' },
    !data.schedule.nightWords?.trim() && { text: 'Write some kind words for the night', path: '/setup/routine' },
  ];
  const rest = later.filter((i): i is Idea => !!i);
  const start = rest.length ? rest.indexOf(pickForDay(rest, now) as Idea) : 0;
  return [...first, ...rest.slice(start), ...rest.slice(0, start)].slice(0, max);
}
