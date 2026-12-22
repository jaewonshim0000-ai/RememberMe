import { Cake, CalendarHeart, ChevronRight, Phone, Users } from 'lucide-react';
import { useNav } from '../../app/nav';
import { backTarget, withFrom } from '../../app/paths';
import { PhoneCallButton } from '../../components/PhoneCall';
import { Photo } from '../../components/Photo';
import { AudioButton } from '../../components/Sound';
import { Button, Card, Heading, Notice, Screen, Stack, TopBar } from '../../components/ui';
import { useStore } from '../../lib/store';
import type { Contact } from '../../lib/types';
import { DemoCallView } from '../locked/LockedViews';
import { formatPhone } from '../../lib/phone';
import { noteUse } from '../../lib/activity';
import { dayWords, formatBirthday, formatTime, isBirthday, nextWith } from '../../lib/schedule';
import { useNow } from '../../lib/useNow';

export function sortContacts(contacts: Contact[]): Contact[] {
  return [...contacts].sort((a, b) => Number(b.primary) - Number(a.primary) || a.order - b.order);
}

export function CallAction({ contact }: { contact: Contact; size?: 'xl' | 'lg' }) {
  const { data } = useStore();
  const { route, navigate } = useNav();
  const phone = contact.phone.trim();
  const label = `Call ${contact.name.trim() || 'this person'}`;
  if (!phone) return <p className="muted">No phone number saved.</p>;
  if (data.prefs.callMode === 'phone') {
    return <PhoneCallButton phone={phone} label={label} />;
  }
  return (
    <button type="button" className="btn btn-call btn-xl btn-block" onClick={() => navigate(withFrom(`/call/${contact.id}`, route))}>
      <Phone size={26} strokeWidth={2.5} aria-hidden />
      <span>{label}</span>
    </button>
  );
}

/** Plays a family member's voice message, with the words shown as a text alternative. */
export function VoiceMessageButton({ contact }: { contact: Contact; variant?: 'primary' | 'secondary' }) {
  if (!contact.voice) return null;
  const name = contact.name.trim();
  return (
    <AudioButton
      audio={contact.voice}
      label={name ? `Play ${name}'s message` : 'Play their message'}
      className="btn-message"
      transcriptLabel={name ? `What ${name} says:` : 'What they say:'}
      onPlay={() => noteUse('voice')}
    />
  );
}

export function FamilyFull() {
  const { data } = useStore();
  const { route, navigate } = useNav();
  const back = backTarget(route);
  const contacts = sortContacts(data.contacts);

  return (
    <Screen
      tone="family"
      top={<TopBar back={{ label: back.label, onClick: () => navigate(back.path) }} getHelp={() => navigate('/help')} />}
    >
      <Heading icon={Users}>Family</Heading>
      {contacts.length === 0 ? (
        <Notice>No one has been added yet. A helper can add people in Helper setup.</Notice>
      ) : (
        <ul className="contact-list">
          {contacts.map((c) => (
            <li key={c.id} className="contact-card">
              <button type="button" className="contact-card-head" onClick={() => navigate(withFrom(`/family/${c.id}`, route))}>
                <Photo photo={c.photo} kind="person" name={c.name} className="photo-avatar" />
                <span className="contact-card-text">
                  <span className="contact-name">{c.name || 'Unnamed'}</span>
                  {c.relationship ? <span className="contact-rel">{c.relationship}</span> : null}
                  {c.phone ? <span className="contact-phone">{formatPhone(c.phone)}</span> : null}
                </span>
                <span className="sr-only">More about {c.name}</span>
                <ChevronRight className="contact-card-more" size={28} strokeWidth={2.5} aria-hidden />
              </button>
              <VoiceMessageButton contact={c} />
              <CallAction contact={c} />
            </li>
          ))}
        </ul>
      )}
    </Screen>
  );
}

/** Everything that makes this person familiar: when they're next here, who they are, and photos of them. */
function AboutThem({ contact }: { contact: Contact }) {
  const { data } = useStore();
  const { navigate } = useNav();
  const now = useNow();
  const name = contact.name.trim() || 'them';
  const next = nextWith(contact.name, data.schedule, data.routines, now);
  const about = (contact.about ?? []).map((a) => a.trim()).filter(Boolean);
  const birthday = formatBirthday(contact.birthday);
  const photos = data.memories.filter((m) => m.photo && m.people?.includes(contact.id));

  return (
    <>
      {next ? (
        <section className="next-with" aria-label={`Next with ${name}`}>
          <CalendarHeart size={34} strokeWidth={2.25} aria-hidden />
          <p>
            <b>{next.entry.label}</b>
            <span>
              {dayWords(next.day, now)} at {formatTime(next.entry.time)}
            </span>
          </p>
        </section>
      ) : null}
      {about.length || birthday ? (
        <Card>
          <h2 className="card-title">About {name}</h2>
          {about.length ? (
            <ul className="landmarks about-list">
              {about.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
          ) : null}
          {birthday ? (
            <p className="contact-birthday">
              <Cake size={26} strokeWidth={2.5} aria-hidden />
              {isBirthday(contact.birthday, now) ? <b>It's {name}'s birthday today!</b> : <span>Birthday: {birthday}</span>}
            </p>
          ) : null}
        </Card>
      ) : null}
      {photos.length ? (
        <Card>
          <h2 className="card-title">Photos with {name}</h2>
          <div className="photo-pair">
            {photos.map((m) => (
              <button key={m.id} type="button" className="photo-pair-item" onClick={() => navigate(`/memories/${m.id}`)}>
                <Photo photo={m.photo && { id: m.photo.id, alt: '' }} />
                <span>{m.title || 'A photo'}</span>
              </button>
            ))}
          </div>
        </Card>
      ) : null}
    </>
  );
}

export function ContactDetail() {
  const { data } = useStore();
  const { route, navigate } = useNav();
  const contact = data.contacts.find((c) => c.id === route.id);
  const backPath = withFrom('/family', route);

  return (
    <Screen
      tone="family"
      top={<TopBar back={{ label: 'Back to Family', onClick: () => navigate(backPath) }} getHelp={() => navigate('/help')} />}
    >
      {!contact ? (
        <>
          <Heading icon={Users}>Not found</Heading>
          <Stack>
            <Notice>This person is no longer in your contacts.</Notice>
            <Button variant="call" onClick={() => navigate(backPath)}>
              Go to Family
            </Button>
          </Stack>
        </>
      ) : (
        <>
          <Heading icon={Users}>{contact.name || 'Unnamed'}</Heading>
          <Stack>
            <div className="contact-hero">
              <Photo photo={contact.photo} kind="person" name={contact.name} className="photo-portrait" />
              {contact.relationship ? <p className="contact-hero-name">{contact.relationship}</p> : null}
              {contact.phone ? <p className="contact-phone big-text">{formatPhone(contact.phone)}</p> : null}
            </div>
            <VoiceMessageButton contact={contact} />
            <CallAction contact={contact} />
            <AboutThem contact={contact} />
          </Stack>
        </>
      )}
    </Screen>
  );
}

export function DemoCall() {
  const { data } = useStore();
  const { route, navigate } = useNav();
  const contact = data.contacts.find((c) => c.id === route.id);
  const backPath = withFrom('/family', route);
  if (!contact) {
    return (
      <Screen tone="family" top={<TopBar back={{ label: 'Back to Family', onClick: () => navigate(backPath) }} />}>
        <Heading icon={Users}>Call</Heading>
        <Stack>
          <Notice>This person is no longer in your contacts.</Notice>
          <Button variant="call" onClick={() => navigate(backPath)}>
            Go to Family
          </Button>
        </Stack>
      </Screen>
    );
  }
  return (
    <DemoCallView
      photo={<Photo photo={contact.photo} kind="person" name={contact.name} className="photo-portrait" />}
      name={contact.name.trim() || null}
      relationship={contact.relationship.trim() || null}
      number={formatPhone(contact.phone)}
      onEnd={() => navigate(backPath)}
    />
  );
}
