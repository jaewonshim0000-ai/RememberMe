import { Users } from 'lucide-react';
import { songTitle } from '../../app/music';
import { useNav } from '../../app/nav';
import { backTarget, withFrom } from '../../app/paths';
import { Empty, Foot, Page, Part, Title } from '../../components/Page';
import { CallButton, Calling } from '../../components/PhoneCall';
import { Photo } from '../../components/Photo';
import { PhotoGrid } from '../../components/PhotoGrid';
import { SongRow } from '../../components/SongRow';
import { AudioButton } from '../../components/Sound';
import { noteUse } from '../../lib/activity';
import { formatPhone } from '../../lib/phone';
import { dayWords, formatBirthday, isBirthday, nextWith, plainTime } from '../../lib/schedule';
import { useStore } from '../../lib/store';
import type { Contact } from '../../lib/types';
import { useNow } from '../../lib/useNow';

export function sortContacts(contacts: Contact[]): Contact[] {
  return [...contacts].sort((a, b) => Number(b.primary) - Number(a.primary) || a.order - b.order);
}

/** Calls this person, or nothing at all when they have no number. */
export function CallAction({ contact, card = false }: { contact: Contact; card?: boolean }) {
  const { data } = useStore();
  const { route, navigate } = useNav();
  const phone = contact.phone.trim();
  if (!phone) return null;
  const name = contact.name.trim();
  return (
    <CallButton
      call={data.prefs.callMode === 'phone' ? { mode: 'phone', phone } : { mode: 'demo' }}
      name={name || null}
      photo={card ? <Photo photo={contact.photo && { id: contact.photo.id, alt: '' }} kind="person" name={name} /> : undefined}
      onDemo={() => navigate(withFrom(`/call/${contact.id}`, route))}
    />
  );
}

export function FamilyFull() {
  const { data } = useStore();
  const { route, navigate } = useNav();
  const back = backTarget(route);
  const contacts = sortContacts(data.contacts);
  return (
    <Page tint="family" bar="today" back={{ label: back.label, onClick: () => navigate(back.path) }}>
      <Title>Family</Title>
      {contacts.length === 0 ? (
        <Empty icon={Users} title="No one here yet">
          The people you trust will be here. A helper can add them in Helper setup.
        </Empty>
      ) : null}
      {contacts.map((c) => (
        <button key={c.id} type="button" className="card-row card-round" onClick={() => navigate(withFrom(`/family/${c.id}`, route))}>
          <Photo photo={c.photo && { id: c.photo.id, alt: '' }} kind="person" name={c.name} />
          <span>
            <b>{c.name.trim() || 'Someone I know'}</b>
            {c.relationship.trim() ? <span>{c.relationship}</span> : null}
          </span>
        </button>
      ))}
    </Page>
  );
}

export function ContactDetail() {
  const { data } = useStore();
  const { route, navigate } = useNav();
  const now = useNow();
  const contact = data.contacts.find((c) => c.id === route.id);
  const back = { label: 'Back to Family', onClick: () => navigate(withFrom('/family', route)) };

  if (!contact) {
    return (
      <Page tint="family" bar="today" back={back}>
        <Title>Not here any more</Title>
        <p className="words">This person is no longer in Family.</p>
      </Page>
    );
  }

  const name = contact.name.trim();
  const them = name || 'them';
  const about = (contact.about ?? []).map((a) => a.trim()).filter(Boolean);
  const birthday = formatBirthday(contact.birthday);
  const songs = data.songs.filter((s) => s.people?.includes(contact.id));
  const photos = data.memories.filter((m) => m.photo && m.people?.includes(contact.id));
  const here = withFrom(`/family/${contact.id}`, route);
  const phone = contact.phone.trim();

  if (route.more) {
    return (
      <Page tint="family" bar="today" back={{ label: `Back to ${name || 'them'}`, onClick: () => navigate(here) }}>
        <Title>More about {them}</Title>
        {about.length || birthday || phone ? (
          <ul className="facts">
            {about.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
            {birthday ? <li>Birthday: {birthday}</li> : null}
            {phone ? <li>Phone: {formatPhone(phone)}</li> : null}
          </ul>
        ) : null}
        {photos.length ? (
          <Part title={`Photos with ${them}`}>
            <PhotoGrid memories={photos} />
          </Part>
        ) : null}
        {songs.length ? (
          <Part title={`${songs.length === 1 ? 'A song' : 'Songs'} with ${them}`}>
            {songs.map((s) => (
              <SongRow key={s.id} song={s} title={songTitle(s)} onClick={() => navigate(`/music/${s.id}`)} />
            ))}
          </Part>
        ) : null}
      </Page>
    );
  }

  const next = nextWith(contact.name, data.schedule, data.routines, now);
  return (
    <Page
      tint="family"
      bar="today"
      back={back}
      more={about.length || birthday || phone || photos.length || songs.length ? { label: `More about ${them}`, onClick: () => navigate(`${here}&more=1`) } : undefined}
    >
      <Photo photo={contact.photo} kind="person" name={name} className="page-face" />
      <Title className="face-name">{name || 'Someone I know'}</Title>
      {contact.relationship.trim() ? <p className="face-rel">{contact.relationship}</p> : null}
      {isBirthday(contact.birthday, now) ? <p className="face-next">It's {name ? `${name}'s` : 'their'} birthday today!</p> : null}
      {next ? (
        <p className="face-next">
          {next.entry.label} {dayWords(next.day, now)}, at {plainTime(next.entry.time)}
        </p>
      ) : null}
      <Foot>
        {contact.voice ? <VoiceMessage voice={contact.voice} name={name || null} /> : null}
        <CallAction contact={contact} />
      </Foot>
    </Page>
  );
}

/** Plays a family member's message, with its words beside it. */
export function VoiceMessage({ voice, name, quiet = false }: { voice: NonNullable<Contact['voice']>; name: string | null; quiet?: boolean }) {
  return (
    <AudioButton
      audio={voice}
      label={name ? `Hear ${name}'s message` : 'Hear their message'}
      look={`big big-${quiet ? 'line' : 'fill'}`}
      transcriptLabel={name ? `What ${name} says:` : 'What they say:'}
      onPlay={() => noteUse('voice')}
    />
  );
}

export function DemoCall() {
  const { data } = useStore();
  const { route, navigate } = useNav();
  const contact = data.contacts.find((c) => c.id === route.id);
  if (!contact) return <ContactDetail />;
  return (
    <Calling
      photo={<Photo photo={contact.photo} kind="person" name={contact.name} className="page-face" />}
      name={contact.name.trim() || null}
      relationship={contact.relationship.trim() || null}
      onEnd={() => navigate(withFrom(`/family/${contact.id}`, route))}
    />
  );
}
