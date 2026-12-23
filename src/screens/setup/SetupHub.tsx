import { useState, type CSSProperties } from 'react';
import { ChartLine, ChevronRight, Clock, Eye, House, IdCard, Image, Lightbulb, Mic, Music, Settings2, ShieldCheck, UserRound, Users, type LucideIcon } from 'lucide-react';
import { useNav } from '../../app/nav';
import { Card, Notice } from '../../components/ui';
import { ideasFor } from '../../lib/ideas';
import { CHAT_IN_BUILD } from '../../lib/assistant';
import { remindersAvailable } from '../../lib/reminders';
import { useStore } from '../../lib/store';
import { DEFAULT_HELP_MESSAGE, isPreviewEmpty } from '../../lib/preview';
import { CallPermission } from './CallPermission';
import { LockedPreviewModal, SectionTitle, SetupPage } from './common';

interface Item {
  path: string;
  Icon: LucideIcon;
  colour: string;
  /** For a pale colour, which white wouldn't show up on. */
  ink?: string;
  label: string;
  hint: string;
}

export function SetupHub() {
  const { data, preview } = useStore();
  const { navigate } = useNav();
  const [previewing, setPreviewing] = useState(false);
  const shownCount = countShown(preview);
  const name = data.profile.preferredName.trim();

  const ideas = ideasFor(data, new Date(), data.setup.mode === 'real' && remindersAvailable());

  const last = data.setup.lastBackupAt;
  const MONTH = 30 * 24 * 60 * 60 * 1000;
  const stale = data.setup.mode === 'real' && (last === null || Date.now() - last > MONTH);

  const their = [
    { path: '/setup/you', Icon: UserRound, colour: '#7A4BA8', label: 'About you', hint: 'Name, photo, introduction, voice message' },
    { path: '/setup/home', Icon: House, colour: '#2F6DB5', label: 'Home', hint: 'Home photo, address, familiar places' },
    { path: '/setup/family', Icon: Users, colour: '#B84F16', label: 'Family', hint: familyHint(data.contacts) },
    {
      path: '/setup/routine',
      Icon: Clock,
      colour: '#2C7A4B',
      label: 'My day',
      hint: 'The plan for each day, a note for today, step-by-step routines',
    },
    {
      path: '/setup/memories',
      Icon: Image,
      colour: '#7A5000',
      label: 'Memories',
      hint: `${data.memories.length} ${data.memories.length === 1 ? 'photo' : 'photos'}`,
    },
    {
      path: '/setup/music',
      Icon: Music,
      colour: '#A8305F',
      label: 'Music',
      hint: `${data.songs.length} favourite ${data.songs.length === 1 ? 'song' : 'songs'}`,
    },
  ];
  const help = [
    { path: '/setup/card', Icon: IdCard, colour: '#1F3B63', label: 'Help card', hint: 'What to show someone nearby' },
    {
      path: '/setup/privacy',
      Icon: ShieldCheck,
      colour: '#55657A',
      label: 'Before unlock',
      hint: isPreviewEmpty(preview) ? 'Nothing is shown before unlock' : `${shownCount} ${shownCount === 1 ? 'item is' : 'items are'} shown before unlock`,
    },
  ];
  const doing = [
    {
      path: '/setup/insights',
      Icon: ChartLine,
      colour: '#FFD45C',
      ink: '#3B2A00',
      label: 'What helps',
      hint: `What settles ${name || 'them'}, from "I feel better now"`,
    },
    ...(CHAT_IN_BUILD
      ? [
          {
            path: '/setup/chat',
            Icon: Mic,
            colour: '#4A55B8',
            label: 'Have a chat',
            hint: data.assistant.enabled ? 'On · a voice companion using Claude' : 'Off · a voice companion using Claude',
          },
        ]
      : []),
  ];
  const phone = [
    { path: '/setup/settings', Icon: Settings2, colour: '#6B6D76', label: 'Settings and reset', hint: 'Text size, reading aloud, lock, backup, reset' },
  ];
  const groups: Array<{ title: string; items: Item[] }> = [
    { title: `${name ? `${name}'s` : 'Their'} pages`, items: their },
    { title: 'Getting help', items: help },
    { title: 'How things are going', items: doing },
    { title: 'This phone', items: phone },
  ];

  return (
    <SetupPage
      title="Helper setup"
      sub={`Set this up together. ${name || 'The person'} chooses what is shared, and what can be seen before the phone is unlocked.`}
      backPath="/today"
      backLabel="Back to Today"
      backShort="Back to Today"
    >
      {stale ? (
        <Notice tone="warn">
          {last === null ? 'No backup yet.' : 'The last backup is more than a month old.'} RememberMe keeps
          everything on this phone only.{' '}
          <button type="button" className="link-button" onClick={() => navigate('/setup/settings')}>
            Back up now
          </button>
        </Notice>
      ) : null}
      {data.setup.mode === 'real' && data.contacts.some((c) => c.phone.trim()) ? <CallPermission /> : null}
      {ideas.length ? (
        <Card>
          <h2 className="card-title">
            <Lightbulb size={24} strokeWidth={2.5} aria-hidden /> Ideas for what to add
          </h2>
          <ul className="ideas">
            {ideas.map((i) => (
              <li key={i.text}>
                <button type="button" className="idea" onClick={() => navigate(i.path)}>
                  <span>{i.text}</span>
                  <ChevronRight size={22} strokeWidth={2.5} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      <nav className="setup-body" aria-label="Setup sections">
        {groups.map((g) => (
          <section key={g.title} className="setup-group">
            <SectionTitle>{g.title}</SectionTitle>
            <div className="setup-group-items">
              {g.items.map(({ path, Icon, colour, ink, label, hint }) => (
                <button key={path} type="button" className="setup-item" onClick={() => navigate(path)}>
                  <span className="setup-item-icon" style={{ '--item': colour, color: ink } as CSSProperties} aria-hidden>
                    <Icon size={24} strokeWidth={2.5} />
                  </span>
                  <span className="list-button-text">
                    <span className="edit-fold-title">{label}</span>
                    <span className="list-button-sub">{hint}</span>
                  </span>
                  <ChevronRight size={24} strokeWidth={2.5} aria-hidden />
                </button>
              ))}
            </div>
          </section>
        ))}
      </nav>
      <button type="button" className="btn btn-lg btn-block btn-preview" onClick={() => setPreviewing(true)}>
        <Eye size={24} strokeWidth={2.5} aria-hidden />
        <span>Preview the locked view</span>
      </button>
      {previewing ? <LockedPreviewModal source={data} onClose={() => setPreviewing(false)} /> : null}
    </SetupPage>
  );
}

function familyHint(contacts: Array<{ voice: unknown }>): string {
  const people = `${contacts.length} ${contacts.length === 1 ? 'person' : 'people'}`;
  const voices = contacts.filter((c) => c.voice).length;
  return `${people} · ${voices} voice ${voices === 1 ? 'message' : 'messages'}`;
}

function countShown(p: ReturnType<typeof useStore>['preview']): number {
  let n = 0;
  if (p.home.photo) n++;
  if (p.home.cue) n++;
  if (p.you.name) n++;
  if (p.you.photo) n++;
  if (p.you.voice) n++;
  if (p.routineCue) n++;
  if (p.note) n++;
  if (p.helpCard.message !== DEFAULT_HELP_MESSAGE) n++;
  if (p.helpCard.name) n++;
  if (p.helpCard.contact) n++;
  if (p.helpCard.address) n++;
  if (p.contact) {
    if (p.contact.name) n++;
    if (p.contact.relationship) n++;
    if (p.contact.photo) n++;
    if (p.contact.call) n++;
    if (p.contact.voice) n++;
  }
  return n;
}
