import { describe, expect, it } from 'vitest';
import { emptyApprovals, emptyAppData } from '../lib/defaults';
import { buildLockedPreview, isPreviewEmpty } from '../lib/preview';
import { demoAppData } from '../lib/seed';
import { ownHelpMessage, setShowing, showing, SHOWS, tidyApprovals } from '../lib/shows';
import type { AppData } from '../lib/types';
import { quote, whoIs } from '../lib/who';
import { withContact, withoutContact } from '../screens/setup/SetupFamily';

/** The sample family with only these showing. */
const only = (...ids: Array<(typeof SHOWS)[number]>): AppData =>
  ids.reduce((d, id) => ({ ...d, approvals: setShowing(d, id, true) }), { ...demoAppData(), approvals: emptyApprovals() });
const seen = (d: AppData) => JSON.stringify(buildLockedPreview(d));

describe('what shows without the numbers', () => {
  it('turns each thing on by itself, and all of it off again', () => {
    for (const id of SHOWS.filter((s) => s !== 'note')) {
      const d = only(id);
      expect(SHOWS.filter((s) => showing(d, s).on)).toEqual([id]);
      expect(isPreviewEmpty(buildLockedPreview(d))).toBe(false);
      expect(setShowing(d, id, false)).toEqual(emptyApprovals());
    }
  });

  it('cannot turn on what has nothing saved', () => {
    const empty = emptyAppData();
    for (const id of SHOWS) expect(setShowing(empty, id, true)).toEqual(emptyApprovals());
  });

  it('turns off whatever has been cleared, so what is typed next is not shared', () => {
    const d = only('home', 'address', 'you');
    const cleared = { ...d, home: { ...d.home, address: ' ', cue: '' } };
    const tidy = tidyApprovals(cleared);
    expect(tidy).toMatchObject({ homeCue: false, homePhoto: true, youName: true, helpCard: { address: false, name: true } });
    expect(seen({ ...cleared, approvals: tidy, home: { ...cleared.home, address: '3 Oak Road' } })).not.toContain('Oak Road');
  });

  it("knows a helper's own message from the app's", () => {
    const d = demoAppData();
    const message = (words: string) => ownHelpMessage({ ...d.approvals, helpCard: { ...d.approvals.helpCard, message: words } });
    expect(message('  ')).toBeNull();
    expect(message("I'm having trouble finding my way. Could you please help me?")).toBeNull();
    expect(message(' Please ring Maya. ')).toBe('Please ring Maya.');
  });
});

describe('who is called for help', () => {
  const sam = (d: AppData) => d.contacts.find((c) => c.name === 'Sam')!;
  const maya = (d: AppData) => d.contacts.find((c) => c.name === 'Maya')!;

  it('moves what shows to the new person, less anything they do not have', () => {
    const d = only('contact', 'voice');
    const changed = { ...d, ...withContact(d, { ...sam(d), primary: true, voice: null }) };
    expect(changed.contacts.filter((c) => c.primary).map((c) => c.name)).toEqual(['Sam']);
    expect(changed.approvals.contact).toMatchObject({ id: sam(d).id, call: true, photo: true, voice: false });
    expect(seen(changed)).toContain('Sam');
    expect(seen(changed)).not.toContain('Maya');
  });

  it('shows nobody new when nobody showed before, and nothing of someone just added', () => {
    const d = only('you');
    const changed = { ...d, ...withContact(d, { ...sam(d), primary: true }) };
    expect(seen(changed)).not.toContain('Sam');
    const ruth = { ...sam(d), id: 'ruth', name: 'Ruth', primary: false };
    expect(withContact(only('contact'), ruth).approvals).toEqual(only('contact').approvals);
  });

  it('puts nobody in the place of someone taken away', () => {
    const d = only('contact', 'voice', 'you');
    const gone = { ...d, ...withoutContact(d, maya(d).id) };
    expect(gone.contacts).toHaveLength(d.contacts.length - 1);
    expect(showing(gone, 'contact').on).toBe(false);
    expect(showing(gone, 'voice').on).toBe(false);
    expect(showing(gone, 'you').on).toBe(true);
    expect(seen(gone)).not.toContain('Sam');
    // Taking away someone else changes nothing that shows.
    expect(withoutContact(d, sam(d).id).approvals).toEqual(d.approvals);
  });
});

describe("the helper's words", () => {
  it('speaks about the person as they like, and says "they" until told', () => {
    expect(whoIs({ preferredName: ' Peggy ', pronoun: 'she' })).toMatchObject({ Name: 'Peggy', Their: 'Her', them: 'her' });
    const who = whoIs({ preferredName: '' });
    expect(`${who.Name}, ${who.they} ${who.verb('need', 'needs')}`).toBe('This person, they need');
    expect(whoIs({ preferredName: 'Al', pronoun: 'he' }).verb('need', 'needs')).toBe('needs');
  });

  it('cuts a long quote between words', () => {
    expect(quote('Lunch at noon')).toBe('“Lunch at noon”');
    expect(quote("I'm Peggy. I live at home with my cat.")).toBe("“I'm Peggy. I live at…”");
  });
});
