import { pickForDay } from './schedule';
import type { AppData } from './types';

/** Words for the gentle activities. Nothing here has a wrong answer. */

/** For someone up in the night, unless the Helper has written their own. True, calm, and nothing to do. */
export const NIGHT_WORDS = "It's dark outside, and most people are asleep. Everything is all right. You can go back to bed.";

/** Asked about a photo when the Helper hasn't written a question. They never ask the person to remember. */
export const PHOTO_PROMPTS: readonly string[] = [
  'What do you like most about this picture?',
  'How does this picture make you feel?',
  'Who would you like to show this to?',
  'What sounds might you hear here?',
  'What colours do you notice first?',
];

/** Old sayings most people learned young, so the ending often comes by itself. */
export const SAYINGS: ReadonlyArray<readonly [start: string, ending: string]> = [
  ['A stitch in time', 'saves nine.'],
  ['Many hands', 'make light work.'],
  ['Too many cooks', 'spoil the broth.'],
  ['The early bird', 'catches the worm.'],
  ['Every cloud', 'has a silver lining.'],
  ['A watched pot', 'never boils.'],
  ["Don't count your chickens", 'before they hatch.'],
  ['An apple a day', 'keeps the doctor away.'],
  ['Birds of a feather', 'flock together.'],
  ['Absence makes', 'the heart grow fonder.'],
  ["All's well", 'that ends well.'],
  ['Better late', 'than never.'],
  ['Practice', 'makes perfect.'],
  ["When the cat's away,", 'the mice will play.'],
  ["Don't put all your eggs", 'in one basket.'],
  ["Where there's a will,", "there's a way."],
  ['The grass is always greener', 'on the other side.'],
  ['Red sky at night,', "shepherd's delight."],
  ['April showers', 'bring May flowers.'],
  ['Two heads', 'are better than one.'],
  ['Look before', 'you leap.'],
  ['Make hay', 'while the sun shines.'],
];

/** Things to say first in Have a chat, since starting can be the hard part. Tapping one says it for them. */
export function chatStarters(data: AppData, now: Date): string[] {
  // Only names a memory or the plan when the Helper lets Claude know about them.
  const memory = data.assistant.shareAbout ? pickForDay(data.memories.filter((m) => m.title.trim()), now) : undefined;
  return [
    data.assistant.shareAbout ? "What's happening today?" : 'What day is it today?',
    memory ? `I'd like to talk about “${memory.title.trim()}”.` : "I'd like to talk about music.",
    'Tell me something cheerful.',
    "I'm feeling a bit worried.",
  ];
}
