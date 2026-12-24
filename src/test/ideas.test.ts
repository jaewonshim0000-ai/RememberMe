import { describe, expect, it } from 'vitest';
import { emptyAppData } from '../lib/defaults';
import { ideasFor } from '../lib/ideas';
import { parseRoute } from '../lib/router';
import { familyData } from './family';

const day = (n: number) => new Date(2026, 10, n, 12, 0);

describe('ideas for Helpers', () => {
  it('puts being able to call someone first, every day', () => {
    const empty = emptyAppData();
    for (let d = 1; d <= 12; d++) {
      const ideas = ideasFor(empty, day(d), false);
      expect(ideas).toHaveLength(2);
      expect(ideas[0].text).toBe('Add someone they can call');
    }
    const family = familyData();
    const noCall = { ...family, approvals: { ...family.approvals, contact: { ...family.approvals.contact, call: false }, helpCard: { ...family.approvals.helpCard, contact: false } } };
    expect(ideasFor(noCall, day(1), false)[0].path).toBe('/setup/privacy');
    // With no lock there is no "before unlock".
    expect(ideasFor({ ...noCall, security: { ...noCall.security, lockEnabled: false } }, day(1), false)[0].path).not.toBe('/setup/privacy');
  });

  it('takes turns with the rest, repeats nothing, and only links to real pages', () => {
    const seen = new Set<string>();
    for (let d = 1; d <= 12; d++) {
      const ideas = ideasFor(emptyAppData(), day(d), true);
      expect(new Set(ideas.map((i) => i.text)).size).toBe(ideas.length);
      ideas.forEach((i) => seen.add(i.text));
      ideas.forEach((i) => expect(parseRoute(i.path).name).toBe('setup'));
    }
    expect(seen.size).toBeGreaterThan(6);
  });

  it('stops asking for what is done', () => {
    const all = (d: ReturnType<typeof familyData>) => ideasFor(d, day(1), true, 99).map((i) => i.text);
    const family = familyData();
    expect(all(family)).toContain('Turn on reminders');
    expect(all({ ...family, prefs: { ...family.prefs, reminders: true } })).not.toContain('Turn on reminders');
    expect(all(family)).not.toContain('Write the first chapter of her life story');
    expect(all({ ...family, profile: { ...family.profile, chapters: [] } })).toContain('Write the first chapter of her life story');
  });
});
