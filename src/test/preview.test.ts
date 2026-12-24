import { describe, expect, it } from 'vitest';
import { emptyAppData, emptyApprovals } from '../lib/defaults';
import { DEFAULT_HELP_MESSAGE, buildLockedPreview, isPreviewEmpty } from '../lib/preview';
import { familyData } from './family';
import type { AppData } from '../lib/types';

function withApprovals(data: AppData, patch: Partial<AppData['approvals']>): AppData {
  return { ...data, approvals: { ...data.approvals, ...patch } };
}

describe('buildLockedPreview', () => {
  it('is empty when nothing is approved', () => {
    const data = { ...familyData(), approvals: emptyApprovals() };
    const p = buildLockedPreview(data);
    expect(isPreviewEmpty(p)).toBe(true);
    expect(p.mediaIds).toEqual([]);
    expect(p.contact).toBeNull();
  });

  it('defaults to an empty preview for a blank profile', () => {
    expect(isPreviewEmpty(buildLockedPreview(emptyAppData()))).toBe(true);
  });

  it('copies only approved values', () => {
    const p = buildLockedPreview(familyData());
    expect(p.home).toEqual({
      photo: { id: 'demo-front-door', alt: expect.any(String) },
      cue: 'My front door is blue, with red flowers on each side.',
    });
    expect(p.contact).toEqual({
      name: 'Maya',
      relationship: 'My daughter',
      photo: { id: 'demo-maya', alt: expect.any(String) },
      call: { phone: '07700 900123' },
      voice: { id: 'demo-maya-message', transcript: expect.stringContaining("it's Maya, your daughter") },
    });
    expect(p.you).toEqual({ name: 'Peggy', photo: { id: 'demo-peggy', alt: expect.any(String) }, voice: null });
    expect(p.routineCue).toBe('Lunch at noon');
    expect(p.mediaIds.sort()).toEqual(['demo-front-door', 'demo-maya', 'demo-maya-message', 'demo-peggy']);
  });

  it('never includes private fields', () => {
    const data = familyData();
    const json = JSON.stringify(buildLockedPreview(data));
    const secrets = [
      data.home.address,
      ...data.home.landmarks,
      // Maya's number is there for the call that is allowed; nobody else's is.
      ...data.contacts.slice(1).map((c) => c.phone),
      'Sam',
      'Priya',
      data.profile.intro,
      ...data.profile.details,
      ...data.profile.chapters!.flatMap((c) => [c.title, c.text]),
      ...data.home.facts!,
      ...data.profile.needs!,
      ...data.contacts.flatMap((c) => [...(c.about ?? []), ...(c.birthday ? [c.birthday] : [])]),
      ...data.songs.flatMap((s) => (s.words ? [s.words] : [])),
      // "Lunch" is part of the approved cue "Lunch at noon", so it is not a secret here.
      ...data.schedule.items.map((i) => i.label).filter((l) => l !== 'Lunch'),
      ...data.routines.map((r) => r.title),
      // "Biscuit" (the cat) is named in Maya's approved voice message, so it is not a secret here.
      ...data.memories.map((m) => m.title).filter((t) => t !== 'Biscuit'),
      ...data.songs.flatMap((s) => [s.title, s.note]),
      'demo-song-waltz',
      'demo-record-player',
      'demo-kitchen',
      'demo-sam',
      'demo-peggy-voice',
      'demo-sam-message',
      ...data.contacts.filter((c) => c.id !== 'contact-maya').flatMap((c) => (c.voice ? [c.voice.transcript] : [])),
    ];
    for (const s of secrets) expect(json).not.toContain(s);
  });

  it('removes a field as soon as its approval is revoked', () => {
    const data = familyData();
    const p = buildLockedPreview(withApprovals(data, { homeCue: false, contact: { ...data.approvals.contact, photo: false } }));
    expect(p.home.cue).toBeNull();
    expect(p.contact?.photo).toBeNull();
    expect(p.mediaIds).not.toContain('demo-maya');
  });

  it('copies the number only with an approved call button', () => {
    const data = familyData();
    expect(buildLockedPreview(data).contact?.call).toEqual({ phone: '07700 900123' });
    // The help card's "Who to call" switch is a separate choice that also shares the number.
    const noCall = withApprovals(data, {
      contact: { ...data.approvals.contact, call: false },
      helpCard: { ...data.approvals.helpCard, contact: false },
    });
    expect(JSON.stringify(buildLockedPreview(noCall))).not.toContain('07700');
  });

  it("includes a family member's voice message only when approved", () => {
    const data = familyData();
    const off = buildLockedPreview(withApprovals(data, { contact: { ...data.approvals.contact, voice: false } }));
    expect(off.contact?.voice).toBeNull();
    expect(off.mediaIds).not.toContain('demo-maya-message');
    expect(JSON.stringify(off)).not.toContain('your daughter. You');
    // A voice message alone is enough for a contact card.
    const voiceOnly = buildLockedPreview(
      withApprovals(data, { contact: { id: 'contact-maya', name: false, relationship: false, photo: false, call: false, voice: true } }),
    );
    expect(voiceOnly.contact).toEqual({ name: null, relationship: null, photo: null, call: null, voice: expect.any(Object) });
    expect(voiceOnly.mediaIds).toContain('demo-maya-message');
    expect(voiceOnly.mediaIds).not.toContain('demo-maya');
  });

  it('only includes the voice clip when approved', () => {
    const p = buildLockedPreview(withApprovals(familyData(), { youVoice: true }));
    expect(p.you.voice?.id).toBe('demo-peggy-voice');
    expect(p.mediaIds).toContain('demo-peggy-voice');
  });

  it('drops a contact card whose person was removed', () => {
    const data = familyData();
    const p = buildLockedPreview({ ...data, contacts: data.contacts.filter((c) => c.id !== 'contact-maya') });
    expect(p.contact).toBeNull();
  });

  it('treats blank approved text as not shown', () => {
    const data = familyData();
    const p = buildLockedPreview({ ...data, schedule: { ...data.schedule, lockedCue: '   ' } });
    expect(p.routineCue).toBeNull();
  });

  it('drops the contact card when no field is approved', () => {
    const data = familyData();
    const p = buildLockedPreview(
      withApprovals(data, { contact: { id: 'contact-maya', name: false, relationship: false, photo: false, call: false, voice: false } }),
    );
    expect(p.contact).toBeNull();
  });
});

describe("today's note before unlock", () => {
  const note = { text: '  Maya is coming at 2 today.  ', until: 1_000 };

  it('shows only when its switch is on and the text is not blank', () => {
    const data = { ...emptyAppData(), schedule: { ...emptyAppData().schedule, note } };
    expect(buildLockedPreview(data).note).toBeNull();
    const on = withApprovals(data, { note: true });
    expect(buildLockedPreview(on).note).toEqual({ text: 'Maya is coming at 2 today.', until: 1_000 });
    expect(isPreviewEmpty(buildLockedPreview(on))).toBe(false);
    const blank = { ...on, schedule: { ...on.schedule, note: { text: '   ', until: 1_000 } } };
    expect(buildLockedPreview(blank).note).toBeNull();
  });
});

describe('help card', () => {
  const card = (patch: Partial<AppData['approvals']['helpCard']>) => (data: AppData) =>
    withApprovals(data, { helpCard: { ...data.approvals.helpCard, ...patch } });

  it('shares nothing personal until switches are turned on', () => {
    const data = { ...familyData(), approvals: emptyApprovals() };
    expect(buildLockedPreview(data).helpCard).toEqual({ message: DEFAULT_HELP_MESSAGE, name: null, contact: null, address: null });
    expect(isPreviewEmpty(buildLockedPreview(data))).toBe(true);
  });

  it('uses the helper message, the name and the address when switched on', () => {
    const base = { ...familyData(), approvals: emptyApprovals() };
    const p = buildLockedPreview(card({ message: '  I am lost.  ', name: true, address: true })(base));
    expect(p.helpCard.message).toBe('I am lost.');
    expect(p.helpCard.name).toBe('Peggy');
    expect(p.helpCard.address).toBe('14 Elm Street, Riverton, RT4 2AB');
    expect(p.helpCard.contact).toBeNull();
  });

  it('names the before-unlock contact, or else the primary one, with a call only when there is a number', () => {
    const family = familyData();
    const chosen = buildLockedPreview(card({ contact: true })(family));
    expect(chosen.helpCard.contact).toEqual({
      name: 'Maya',
      relationship: 'My daughter',
      photo: { id: 'demo-maya', alt: 'Maya smiling, with dark curly hair and a yellow jumper' },
      call: { phone: '07700 900123' },
    });

    // How they are related shows only if it is allowed before unlock.
    const unrelated = { ...family, approvals: { ...family.approvals, contact: { ...family.approvals.contact, relationship: false } } };
    expect(buildLockedPreview(card({ contact: true })(unrelated)).helpCard.contact?.relationship).toBeNull();

    const photoOff = { ...family, approvals: { ...family.approvals, contact: { ...family.approvals.contact, photo: false } } };
    const withoutPhoto = buildLockedPreview(card({ contact: true })(photoOff));
    expect(withoutPhoto.helpCard.contact).toEqual({ name: 'Maya', relationship: 'My daughter', photo: null, call: { phone: '07700 900123' } });
    expect(withoutPhoto.mediaIds).not.toContain('demo-maya');

    const noneChosen = card({ contact: true })({ ...family, approvals: { ...family.approvals, contact: { ...family.approvals.contact, id: null } } });
    const primary = family.contacts.find((c) => c.primary)!;
    expect(buildLockedPreview(noneChosen).helpCard.contact).toMatchObject({ name: primary.name, relationship: null });

    const noNumber = { ...family, contacts: family.contacts.map((c) => ({ ...c, phone: '' })) };
    expect(buildLockedPreview(card({ contact: true })(noNumber)).helpCard.contact?.call).toBeNull();

    const nobody = card({ contact: true })({ ...family, contacts: [] });
    expect(buildLockedPreview(nobody).helpCard.contact).toBeNull();
  });
});
