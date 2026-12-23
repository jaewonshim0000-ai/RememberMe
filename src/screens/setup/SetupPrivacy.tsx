import { useState, type CSSProperties, type ReactNode } from 'react';
import { Clock, Eye, EyeOff, IdCard, ShieldCheck } from 'lucide-react';
import { ConfirmDialog } from '../../components/Modal';
import { Photo } from '../../components/Photo';
import { Switch } from '../../components/Switch';
import { Button, Card, Notice } from '../../components/ui';
import { emptyApprovals } from '../../lib/defaults';
import { helpCardContact, isPreviewEmpty } from '../../lib/preview';
import { useStore } from '../../lib/store';
import type { Approvals, PhotoRef } from '../../lib/types';
import { sortContacts } from '../companion/FamilyViews';
import { CallPermission } from './CallPermission';
import { LockedPreviewModal, SetupPage } from './common';

/** A short quote of a saved value, e.g. “My front door is blue…”. */
function quote(value: string, max = 24): string {
  const t = value.trim();
  if (t.length <= max) return `“${t}”`;
  const cut = t.slice(0, max + 1);
  const atWord = cut.lastIndexOf(' ') > max / 2 ? cut.slice(0, cut.lastIndexOf(' ')) : t.slice(0, max);
  return `“${atWord.replace(/[\s,.;:!?-]+$/, '')}…”`;
}

/**
 * Everything that could show before unlock, each with its own switch. A
 * switch only turns on when there is something saved to show, and each change
 * is saved straight away.
 */
export function SetupPrivacy() {
  const { data, preview, save } = useStore();
  const [confirmAll, setConfirmAll] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [lastChange, setLastChange] = useState<string | null>(null);
  const a = data.approvals;
  const name = data.profile.preferredName.trim();
  const p = data.profile;
  const home = data.home;
  const cue = home.cue.trim();
  const address = home.address.trim();
  const lockedCue = data.schedule.lockedCue.trim();
  const noteText = data.schedule.note?.text.trim() ?? '';
  // The person shown in Family: the one already chosen, else the first in the list.
  const chosen = data.contacts.find((c) => c.id === a.contact.id) ?? sortContacts(data.contacts)[0];
  const cardWho = helpCardContact(data);

  const apply = async (what: string, on: boolean, change: (x: Approvals) => Approvals) => {
    try {
      await save((current) => ({ approvals: change(current.approvals) }));
      setProblem(null);
      setLastChange(`${what} is ${on ? 'now' : 'no longer'} shown before unlock.`);
    } catch {
      setProblem("That change couldn't be saved. Please try again.");
    }
  };

  const setContact = (field: 'name' | 'relationship' | 'photo' | 'call' | 'voice', on: boolean, what: string) => {
    if (!chosen) return;
    void apply(what, on, (x) => {
      const base = x.contact.id === chosen.id ? x.contact : { ...emptyApprovals().contact, id: chosen.id };
      const next = { ...base, id: chosen.id, [field]: on };
      const anyOn = next.name || next.relationship || next.photo || next.call || next.voice;
      return { ...x, contact: anyOn ? next : emptyApprovals().contact };
    });
  };

  const contactOn = (field: 'name' | 'relationship' | 'photo' | 'call' | 'voice') => !!chosen && a.contact.id === chosen.id && a.contact[field];

  return (
    <SetupPage
      title="Before unlock"
      sub={`What anyone holding the phone can see without the PIN. Every switch starts off. Turn on only what ${name ? `${name} is` : 'they are'} happy to share.`}
    >
      <p className="sr-only" role="status">
        {lastChange ?? ''}
      </p>
      {problem ? <Notice tone="warn">{problem}</Notice> : null}
      {!data.security.lockEnabled ? (
        <Notice icon={ShieldCheck}>The lock is off, so nothing here is used right now. Turn the PIN on in Settings to use it.</Notice>
      ) : null}
      {preview.contact?.call || preview.helpCard.contact?.call ? <CallPermission /> : null}
      {isPreviewEmpty(preview) ? (
        <Notice tone="ok" icon={ShieldCheck}>
          Nothing is shown before unlock. The locked help screen still shows the four buttons, each with a short note.
        </Notice>
      ) : null}

      <Group title="You" photo={p.photo}>
        <Row
          label="Their name"
          what="their name"
          checked={a.youName && !!name}
          disabled={!name}
          onChange={(on) => apply('Their name', on, (x) => ({ ...x, youName: on }))}
        />
        <Row
          label="Their photo"
          what="their photo"
          checked={a.youPhoto && !!p.photo}
          disabled={!p.photo}
          onChange={(on) => apply('Their photo', on, (x) => ({ ...x, youPhoto: on }))}
        />
        <Row
          label="Their voice message"
          what="their voice message"
          checked={a.youVoice && !!p.voice}
          disabled={!p.voice}
          onChange={(on) => apply('Their voice message', on, (x) => ({ ...x, youVoice: on }))}
        />
      </Group>

      <Group title="Home" photo={home.photo}>
        <Row
          label="Home photo"
          what="home photo"
          checked={a.homePhoto && !!home.photo}
          disabled={!home.photo}
          onChange={(on) => apply('Home photo', on, (x) => ({ ...x, homePhoto: on }))}
        />
        <Row
          label={cue ? quote(cue) : 'Landmark cue'}
          what="landmark cue"
          checked={a.homeCue && !!cue}
          disabled={!cue}
          onChange={(on) => apply('Landmark cue', on, (x) => ({ ...x, homeCue: on }))}
        />
        <p className="privacy-note">The full address stays private until unlock, unless you add it to the help card below.</p>
      </Group>

      <Group title={chosen ? `Family · ${chosen.name.trim() || 'Unnamed'}` : 'Family'} photo={chosen?.photo ?? null}>
        {chosen ? (
          <>
            <Row
              label="Name"
              what={`${chosen.name.trim() || 'their'} name`}
              checked={contactOn('name') && !!chosen.name.trim()}
              disabled={!chosen.name.trim()}
              onChange={(on) => setContact('name', on, 'Name')}
            />
            <Row
              label={chosen.relationship.trim() ? quote(chosen.relationship) : 'Relationship'}
              what="relationship"
              checked={contactOn('relationship') && !!chosen.relationship.trim()}
              disabled={!chosen.relationship.trim()}
              onChange={(on) => setContact('relationship', on, 'Relationship')}
            />
            <Row
              label="Photo"
              what={`${chosen.name.trim() || 'their'} photo`}
              checked={contactOn('photo') && !!chosen.photo}
              disabled={!chosen.photo}
              onChange={(on) => setContact('photo', on, 'Photo')}
            />
            <Row
              label="Call button"
              what="a call button"
              description={
                data.prefs.callMode === 'phone' ? "Opens the phone's dialer, which may show the number on the lock screen." : 'A demo call. Nobody is phoned.'
              }
              checked={contactOn('call') && !!chosen.phone.trim()}
              disabled={!chosen.phone.trim()}
              onChange={(on) => setContact('call', on, 'Call button')}
            />
            <Row
              label="Voice message"
              what={`${chosen.name.trim() || 'their'} voice message`}
              checked={contactOn('voice') && !!chosen.voice}
              disabled={!chosen.voice}
              onChange={(on) => setContact('voice', on, 'Voice message')}
            />
          </>
        ) : (
          <p className="muted">Add someone in Family setup first.</p>
        )}
      </Group>

      <Group title="My day" icon={<Clock size={22} strokeWidth={2.5} />} colour="#2C7A4B">
        <Row
          label={lockedCue ? quote(lockedCue) : 'Routine reminder'}
          what="routine reminder"
          checked={a.routineCue && !!lockedCue}
          disabled={!lockedCue}
          onChange={(on) => apply('Routine reminder', on, (x) => ({ ...x, routineCue: on }))}
        />
        <Row
          label="A note for today"
          what="note for today"
          checked={a.note && !!noteText}
          disabled={!noteText}
          onChange={(on) => apply('Today’s note', on, (x) => ({ ...x, note: on }))}
        />
      </Group>

      <Group title="Help card" icon={<IdCard size={22} strokeWidth={2.5} />} colour="#FFE27A" ink="#1A1A1A">
        {a.helpCard.message.trim() ? (
          <Row
            label="Your own message"
            what="Help card: your message"
            description="Turning this off goes back to the standard message."
            checked
            onChange={() => apply('Help card: your message', false, (x) => ({ ...x, helpCard: { ...x.helpCard, message: '' } }))}
          />
        ) : null}
        <Row
          label={name ? quote(`My name is ${name}.`, 40) : 'Their name'}
          what="Help card: their name"
          checked={a.helpCard.name && !!name}
          disabled={!name}
          onChange={(on) => apply('Help card: their name', on, (x) => ({ ...x, helpCard: { ...x.helpCard, name: on } }))}
        />
        <Row
          label={cardWho?.name.trim() ? quote(`Please call ${cardWho.name.trim()}.`, 40) : 'Who to call'}
          what="Help card: who to call"
          checked={a.helpCard.contact && !!cardWho}
          disabled={!cardWho}
          onChange={(on) => apply('Help card: who to call', on, (x) => ({ ...x, helpCard: { ...x.helpCard, contact: on } }))}
        />
        <Row
          label="Home address"
          what="Help card: home address"
          checked={a.helpCard.address && !!address}
          disabled={!address}
          onChange={(on) => apply('Help card: home address', on, (x) => ({ ...x, helpCard: { ...x.helpCard, address: on } }))}
        />
      </Group>

      <button type="button" className="btn btn-lg btn-block btn-preview" onClick={() => setPreviewing(true)}>
        <Eye size={24} strokeWidth={2.5} aria-hidden />
        <span>Preview the locked view</span>
      </button>

      {!isPreviewEmpty(preview) ? (
        <Button variant="quiet" size="md" icon={EyeOff} onClick={() => setConfirmAll(true)}>
          Stop showing everything
        </Button>
      ) : null}
      {confirmAll ? (
        <ConfirmDialog
          title="Stop showing everything?"
          body={<p>The locked help screen will show nothing personal. You can turn items back on here.</p>}
          confirmLabel="Stop showing everything"
          danger
          onCancel={() => setConfirmAll(false)}
          onConfirm={() => {
            setConfirmAll(false);
            void apply('Everything', false, () => emptyApprovals());
          }}
        />
      ) : null}
      {previewing ? <LockedPreviewModal source={data} onClose={() => setPreviewing(false)} /> : null}
    </SetupPage>
  );
}

function Group({
  title,
  photo,
  icon,
  colour,
  ink,
  children,
}: {
  title: string;
  photo?: PhotoRef | null;
  icon?: ReactNode;
  colour?: string;
  ink?: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <h2 className="card-title privacy-group-title">
        {photo ? (
          <Photo photo={{ id: photo.id, alt: '' }} />
        ) : icon ? (
          <span className="privacy-group-icon" style={{ '--item': colour, color: ink } as CSSProperties} aria-hidden>
            {icon}
          </span>
        ) : null}
        {title}
      </h2>
      <div className="privacy-rows">{children}</div>
    </Card>
  );
}

function Row({
  label,
  what,
  description,
  checked,
  disabled = false,
  onChange,
}: {
  label: string;
  /** Says which item the switch controls, for screen readers. */
  what: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <Switch
      label={label}
      description={disabled ? 'Nothing saved yet.' : description}
      checked={checked}
      disabled={disabled}
      accessibleName={`Show before unlock: ${what}`}
      onChange={onChange}
    />
  );
}
