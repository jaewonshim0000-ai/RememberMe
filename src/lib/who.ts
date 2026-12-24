import type { Profile } from './types';

const WORDS = {
  she: ['she', 'her', 'her'],
  he: ['he', 'him', 'his'],
  they: ['they', 'them', 'their'],
} as const;

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** How the helper's pages speak about the person: "her day", or "their day" until a helper says otherwise. */
export function whoIs({ preferredName, pronoun = 'they' }: Pick<Profile, 'preferredName' | 'pronoun'>) {
  const [they, them, their] = WORDS[pronoun];
  const named = preferredName.trim();
  return {
    name: named || 'this person',
    /** For the start of a sentence. */
    Name: named || 'This person',
    they,
    them,
    their,
    They: capital(they),
    Their: capital(their),
    /** The verb that goes with `they`: verb('need', 'needs'). */
    verb: (many: string, one: string) => (pronoun === 'they' ? many : one),
  };
}

export type Who = ReturnType<typeof whoIs>;

/** "Maya, Sam and Priya". */
export function listWords(words: string[]): string {
  return new Intl.ListFormat('en-GB').format(words);
}

export const sentence = capital;

/** The start of a longer text in quotes, cut between words: “I’m Peggy. I live at home…” */
export function quote(value: string, max = 24): string {
  const t = value.trim();
  if (t.length <= max) return `“${t}”`;
  const cut = t.slice(0, max + 1);
  const atWord = cut.lastIndexOf(' ') > max / 2 ? cut.slice(0, cut.lastIndexOf(' ')) : t.slice(0, max);
  return `“${atWord.replace(/[\s,.;:!?-]+$/, '')}…”`;
}
