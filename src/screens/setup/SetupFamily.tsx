import { Plus, Users } from 'lucide-react';
import { useNav } from '../../app/nav';
import { AudioField, ListField, PhotoField, TextField } from '../../components/fields';
import { Big } from '../../components/Page';
import { Switch } from '../../components/Switch';
import { Card, Notice } from '../../components/ui';
import { emptyApprovals, newId } from '../../lib/defaults';
import { helpCardContact } from '../../lib/preview';
import { showing, tidyApprovals } from '../../lib/shows';
import { useStore } from '../../lib/store';
import type { AppData, Contact } from '../../lib/types';
import { sentence } from '../../lib/who';
import { sortContacts } from '../companion/FamilyViews';
import { EditPage, HelperPage, Lead, More, NothingYet, RemoveButton, ThingList, useDraft, useWho, type Thing } from './common';

/** "Daughter" for "My daughter". */
const whoTheyAre = (relationship: string) => sentence(relationship.trim().replace(/^my\s+/i, ''));

/** What's still missing from someone's page, or who they are. */
function about(c: Contact): Pick<Thing, 'sub' | 'warn'> {
  const missing = [!c.phone.trim() && 'phone number', !c.photo && 'photo', !c.voice && 'message'].filter((w): w is string => !!w);
  if (missing.length) return { sub: `No ${missing.join(', ').replace(/, ([^,]*)$/, ' or $1')} yet`, warn: true };
  const them = whoTheyAre(c.relationship);
  return { sub: them ? `${them}. Voice message saved` : 'Voice message saved' };
}

export function SetupFamily() {
  const { data } = useStore();
  const { navigate } = useNav();
  const who = useWho();
  const people = sortContacts(data.contacts);
  const caller = helpCardContact(data);
  return (
    <HelperPage
      className="is-close"
      title="Family"
      sub={
        caller?.name.trim()
          ? `${caller.name.trim()} is the one ${who.name} calls for help.`
          : `Family, friends and carers: anyone ${who.name} may want to call.`
      }
      back={{ words: `${who.Name}’s pages`, path: '/setup/pages' }}
      tab="pages"
    >
      <ThingList
        things={people.map((c) => ({
          id: c.id,
          lead: <Lead photo={c.photo} letter={c.name.trim().charAt(0).toUpperCase() || '?'} shade="orange" />,
          name: c.name.trim() || 'No name yet',
          ...about(c),
          path: `/setup/family/${c.id}`,
        }))}
      />
      {people.length ? null : (
        <NothingYet icon={Users} shade="orange">
          Start with whoever {who.they} {who.verb('ring', 'rings')} most. A name and a phone number are enough. A photo and a message in their voice can come later.
        </NothingYet>
      )}
      <Big icon={Plus} className={people.length ? 'is-last' : undefined} onClick={() => navigate('/setup/family/new')}>
        Add a person
      </Big>
    </HelperPage>
  );
}

/** An example message in this person's own words, e.g. "Hi, it's Priya, your care partner. You're Peggy…". */
export function voiceExample(contact: Pick<Contact, 'name' | 'relationship'>, preferredName: string): string {
  const name = contact.name.trim() || 'Maya';
  const relationship = contact.relationship.trim().replace(/^my\s+/i, '');
  const person = preferredName.trim();
  const who = relationship ? `it’s ${name}, your ${relationship}` : `it’s ${name}`;
  const you = person ? `You’re ${person}, and you’re safe.` : 'You’re safe, and you’re loved.';
  return `Hi, ${who}. ${you}`;
}

/**
 * Saves someone, and keeps the help screen in step: whoever is called for help
 * is the one person who can show there. What shows of them stays as it was
 * chosen, less anything the new person doesn't have.
 */
export function withContact(d: AppData, contact: Contact): Pick<AppData, 'contacts' | 'approvals'> {
  const before = helpCardContact(d);
  const known = d.contacts.some((c) => c.id === contact.id);
  const all = known ? d.contacts.map((c) => (c.id === contact.id ? contact : c)) : [...d.contacts, contact];
  const contacts = contact.primary ? all.map((c) => (c.id === contact.id ? c : { ...c, primary: false })) : all;
  const moves = contact.primary && !!d.approvals.contact.id && before?.id !== contact.id;
  const next = { ...d, contacts, approvals: moves ? { ...d.approvals, contact: { ...d.approvals.contact, id: contact.id } } : d.approvals };
  return { contacts, approvals: tidyApprovals(next) };
}

/** Takes someone away. If they were the one shown on the help screen, nobody takes their place there until a helper says so. */
export function withoutContact(d: AppData, id: string): Pick<AppData, 'contacts' | 'approvals'> {
  const contacts = d.contacts.filter((c) => c.id !== id);
  const approvals =
    helpCardContact(d)?.id === id ? { ...d.approvals, contact: emptyApprovals().contact, helpCard: { ...d.approvals.helpCard, contact: false } } : d.approvals;
  return { contacts, approvals: tidyApprovals({ ...d, contacts, approvals }) };
}

export function SetupContact({ contactId }: { contactId: string }) {
  const { data, save } = useStore();
  const who = useWho();
  const saved = data.contacts.find((c) => c.id === contactId);
  const { draft: c, setDraft, dirty } = useDraft<Contact>(
    () =>
      saved ?? {
        id: newId('contact'),
        name: '',
        relationship: '',
        photo: null,
        phone: '',
        primary: data.contacts.length === 0,
        voice: null,
        order: data.contacts.reduce((m, x) => Math.max(m, x.order + 1), 0),
      },
  );
  const set = (patch: Partial<Contact>) => setDraft((d) => ({ ...d, ...patch }));
  const name = c.name.trim();
  const caller = helpCardContact(data);
  const isCaller = !!saved && caller?.id === saved.id;
  const showsOther = !!caller && !isCaller && showing(data, 'contact').on;

  return (
    <EditPage
      className="is-person"
      title={saved ? saved.name.trim() || 'Someone in the family' : 'Add a person'}
      back={{ words: 'Family', path: '/setup/family' }}
      dirty={dirty}
      missing={name ? null : 'Add a name first.'}
      onSave={() => {
        const contact: Contact = {
          ...c,
          name,
          relationship: c.relationship.trim(),
          phone: c.phone.trim(),
          about: (c.about ?? []).map((a) => a.trim()).filter(Boolean),
          birthday: c.birthday || undefined,
        };
        return save((d) => withContact(d, contact));
      }}
    >
      <TextField label="Name" value={c.name} onChange={(v) => set({ name: v })} maxLength={60} />
      <PhotoField bare label="Photo" kind="person" name={c.name} value={c.photo} defaultAlt={name ? `${name} smiling` : 'Someone in the family'} onChange={(photo) => set({ photo })} />
      <TextField label={`Who they are to ${who.name}`} placeholder="My daughter" value={c.relationship} onChange={(relationship) => set({ relationship })} maxLength={60} />
      <TextField label="Phone number" type="tel" inputMode="tel" value={c.phone} onChange={(phone) => set({ phone })} maxLength={30} />
      <Card>
        <AudioField
          label={`A message in ${name ? `${name}’s` : 'their'} voice`}
          hint={`“${voiceExample(c, data.profile.preferredName)}”`}
          value={c.voice}
          onChange={(voice) => set({ voice })}
          noun="message"
        />
      </Card>
      {isCaller ? (
        data.contacts.length > 1 ? (
          <p className="h-note">
            {who.Name} calls {name || 'them'} for help. To change that, open someone else and turn it on there.
          </p>
        ) : null
      ) : caller ? (
        <Card>
          <Switch
            label={`${who.Name} calls ${name || 'them'} for help`}
            description={caller.name.trim() ? `Now it’s ${caller.name.trim()}.` : undefined}
            checked={c.primary}
            onChange={(primary) => set({ primary })}
          />
          {c.primary && showsOther ? (
            <Notice>
              {name || 'This person'} will also take {caller.name.trim()}’s place on the help screen that shows without {who.their} numbers.
            </Notice>
          ) : null}
        </Card>
      ) : null}
      <More title={`More about ${name || 'them'}`} open={false}>
        <ListField
          label="Good to know"
          itemLabel="Fact"
          addLabel="Add a fact"
          items={c.about ?? []}
          placeholder="Lives by the park."
          onChange={(facts) => set({ about: facts })}
        />
        <TextField label="Birthday" type="date" hint="Today mentions it on the day. The year never shows." value={c.birthday ?? ''} onChange={(birthday) => set({ birthday })} />
      </More>
      {saved ? (
        <RemoveButton
          what={saved.name.trim() || 'this person'}
          body={`${who.Name} won’t be able to see or call them any more.`}
          back="/setup/family"
          onRemove={() => save((d) => withoutContact(d, saved.id))}
        />
      ) : null}
    </EditPage>
  );
}
