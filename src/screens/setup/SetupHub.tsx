import { useState, type CSSProperties } from 'react';
import { ChartLine, ChevronRight, Clock, Eye, House, IdCard, Image, Mic, Music, Settings2, ShieldCheck, UserRound, Users } from 'lucide-react';
import { useNav } from '../../app/nav';
import { Notice } from '../../components/ui';
import { CHAT_IN_BUILD } from '../../lib/assistant';
import { useStore } from '../../lib/store';
import { DEFAULT_HELP_MESSAGE, isPreviewEmpty } from '../../lib/preview';
import { LockedPreviewModal, SetupPage } from './common';

export function SetupHub() {
  const { data, preview } = useStore();
  const { navigate } = useNav();
  const [previewing, setPreviewing] = useState(false);
  const shownCount = countShown(preview);
  const name = data.profile.preferredName.trim();

  const last = data.setup.lastBackupAt;
  const MONTH = 30 * 24 * 60 * 60 * 1000;
  const stale = data.setup.mode === 'real' && (last === null || Date.now() - last > MONTH);

  const items = [
    { path: '/setup/you', Icon: UserRound, colour: '#7A4BA8', label: 'About you', hint: 'Name, photo, introduction, voice message' },
    { path: '/setup/home', Icon: House, colour: '#2F6DB5', label: 'Home', hint: 'Home photo, address, familiar places' },
    { path: '/setup/family', Icon: Users, colour: '#C2571A', label: 'Family', hint: familyHint(data.contacts) },
    {
      path: '/setup/routine',
      Icon: Clock,
      colour: '#2C7A4B',
      label: 'Routine',
      hint: 'Today’s plan, a note for today, step-by-step routines',
    },
    {
      path: '/setup/memories',
      Icon: Image,
      colour: '#8A5A00',
      label: 'Memories',
      hint: `${data.memories.length} ${data.memories.length === 1 ? 'photo' : 'photos'}`,
    },
    {
      path: '/setup/music',
      Icon: Music,
      colour: '#B83A6E',
      label: 'Music',
      hint: `${data.songs.length} favourite ${data.songs.length === 1 ? 'song' : 'songs'}`,
    },
    { path: '/setup/card', Icon: IdCard, colour: '#1F3B63', label: 'Help card', hint: 'What to show someone nearby' },
    {
      path: '/setup/insights',
      Icon: ChartLine,
      colour: '#FFD45C',
      ink: '#3B2A00',
      highlight: true,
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
    {
      path: '/setup/privacy',
      Icon: ShieldCheck,
      colour: '#55657A',
      label: 'Before unlock',
      hint: isPreviewEmpty(preview) ? 'Nothing is shown before unlock' : `${shownCount} ${shownCount === 1 ? 'item is' : 'items are'} shown before unlock`,
    },
    { path: '/setup/settings', Icon: Settings2, colour: '#6B6D76', label: 'Settings and reset', hint: 'Text size, Read aloud, lock, backup, reset' },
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
      <nav className="stack stack-sm" aria-label="Setup sections">
        {items.map(({ path, Icon, colour, ink, highlight, label, hint }) => (
          <button
            key={path}
            type="button"
            className={`list-button setup-item${highlight ? ' is-highlight' : ''}`}
            onClick={() => navigate(path)}
          >
            <span className="setup-item-icon" style={{ '--item': colour, color: ink } as CSSProperties} aria-hidden>
              <Icon size={24} strokeWidth={2.5} />
            </span>
            <span className="list-button-text">
              <span>{label}</span>
              <span className="list-button-sub">{hint}</span>
            </span>
            <ChevronRight size={24} strokeWidth={2.5} aria-hidden />
          </button>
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
