import { useState, type ReactNode } from 'react';
import { Eye, House, Phone, UserRound } from 'lucide-react';
import { useNav } from '../../app/nav';
import { ChoosePin } from '../../components/ChoosePin';
import { PhotoField, TextField } from '../../components/fields';
import { Big, Page, Title } from '../../components/Page';
import { Photo } from '../../components/Photo';
import { Button } from '../../components/ui';
import { persistStorage } from '../../lib/db';
import { newId } from '../../lib/defaults';
import { hashPin } from '../../lib/pin';
import { helpCardContact } from '../../lib/preview';
import { HELPER_PIN_LENGTH, PIN_LENGTH } from '../../lib/session';
import { showing } from '../../lib/shows';
import { useStore } from '../../lib/store';
import type { AppData, Contact } from '../../lib/types';
import { LockedPreviewModal, useSaver, useWho } from '../setup/common';
import { ShowSwitches } from '../setup/SetupPrivacy';
import { PronounField } from '../setup/SetupYou';
import { TOUR } from '../setup/Tour';

type Next = (changes?: Partial<AppData>) => Promise<void>;

/** What each step needs from the wizard. */
interface StepProps {
  /** Where they are, what went wrong, and the way back. */
  frame: Omit<FrameProps, 'title' | 'children'>;
  onNext: Next;
}

/**
 * About them first, the helper's own PIN last. Without numbers, there's nothing
 * to choose about what shows without them, so that step goes.
 */
const stepsWith = (lockOn: boolean) => [AboutStep, ContactStep, HomeStep, NumbersStep, ...(lockOn ? [ShowsStep] : []), HelperPinStep];

/**
 * The first run. The current step is saved in setup.wizardStep, and each step
 * saves on Next or Skip, so closing the app resumes where it was.
 */
export function SetupWizard() {
  const { data, save } = useStore();
  const { restart, navigate } = useNav();
  const [problem, setProblem] = useState<string | null>(null);
  const steps = stepsWith(data.security.lockEnabled);
  const total = steps.length;
  const step = Math.min(data.setup.wizardStep ?? 1, total);

  const go = async (target: number, changes: Partial<AppData> = {}) => {
    setProblem(null);
    // A step that turns the lock off shortens the wizard.
    const lockOn = (changes.security ?? data.security).lockEnabled;
    try {
      if (target > stepsWith(lockOn).length) {
        await save({ ...changes, setup: { ...data.setup, mode: 'real', wizardStep: null } });
        void persistStorage();
        restart({ helper: '/setup/done' });
      } else {
        await save({ ...changes, setup: { ...data.setup, wizardStep: target } });
      }
    } catch {
      setProblem('That couldn’t be saved. Please try again.');
    }
  };

  const props: StepProps = {
    frame: { step, total, problem, onBack: () => (step > 1 ? void go(step - 1) : navigate('/welcome')) },
    onNext: (changes) => go(step + 1, changes),
  };
  const Step = steps[step - 1];
  return <Step {...props} />;
}

interface FrameProps {
  step: number;
  total: number;
  problem: string | null;
  onBack: () => void;
  title: string;
  sub?: ReactNode;
  /** The main button. Steps with a keypad go on by themselves. */
  next?: { label: string; onClick: () => void };
  /** What's still needed, said when Next is tapped too soon. */
  missing?: string | null;
  skip?: { label: string; onClick: () => void };
  children: ReactNode;
}

function Frame({ step, total, problem, onBack, title, sub, next, missing, skip, children }: FrameProps) {
  const wrong = missing ?? problem;
  return (
    <Page
      tint="helper"
      className="first-run"
      label="Set up RememberMe"
      back={{ label: 'Back', onClick: onBack }}
      below={
        <div className="h-foot">
          {wrong ? (
            <p className="field-error" role="alert">
              {wrong}
            </p>
          ) : null}
          {next ? <Big onClick={next.onClick}>{next.label}</Big> : null}
          {skip ? (
            <button type="button" className="h-link is-grey is-plain" onClick={skip.onClick}>
              {skip.label}
            </button>
          ) : (
            <p className="h-note">Saved as you go. Stop any time.</p>
          )}
        </div>
      }
    >
      <div className="h-steps">
        <p>
          Step {step} of {total}
        </p>
        <div aria-hidden>
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={i < step ? 'is-done' : undefined} />
          ))}
        </div>
      </div>
      <Title className="is-question">{title}</Title>
      {sub ? <p className="h-sub">{sub}</p> : null}
      {children}
    </Page>
  );
}

/** What this step puts on their phone, as they'll see it. Changes with each letter typed. */
function OnTheirPhone({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="h-live" aria-hidden>
      <p>On {name}’s phone</p>
      {children}
    </div>
  );
}

function HelperPinStep({ frame, onNext }: StepProps) {
  const { data } = useStore();
  const who = useWho();
  return (
    <Frame
      {...frame}
      title="Last, choose your own PIN"
      sub={`These ${HELPER_PIN_LENGTH} numbers are yours, not ${who.name}’s. They open the pages where you change things. Write them down, because nobody can look them up for you.`}
    >
      <ChoosePin length={HELPER_PIN_LENGTH} onChosen={async (pin) => onNext({ security: { ...data.security, helperPin: await hashPin(pin) } })} />
    </Frame>
  );
}

function AboutStep({ frame, onNext }: StepProps) {
  const { data } = useStore();
  const [draft, setDraft] = useState(() => {
    const { preferredName, pronoun, photo } = data.profile;
    return { preferredName, pronoun, photo };
  });
  const [asked, setAsked] = useState(false);
  const name = draft.preferredName.trim();
  return (
    <Frame
      {...frame}
      title="Who is this phone for?"
      missing={asked && !name ? 'Add the name they like to be called.' : null}
      next={{
        label: 'Next',
        onClick: () => {
          setAsked(true);
          if (name) void onNext({ profile: { ...data.profile, ...draft, preferredName: name } });
        },
      }}
    >
      <TextField label="The name they like to be called" value={draft.preferredName} maxLength={60} onChange={(preferredName) => setDraft({ ...draft, preferredName })} />
      <PhotoField
        label="Their photo"
        kind="person"
        name={name}
        value={draft.photo}
        defaultAlt={name ? `${name} smiling` : 'My photo'}
        onChange={(photo) => setDraft({ ...draft, photo })}
      />
      <PronounField value={draft.pronoun} onChange={(pronoun) => setDraft({ ...draft, pronoun })} />
      {name ? (
        <OnTheirPhone name={name}>
          <div className="h-live-row is-you">
            {draft.photo ? <Photo photo={{ id: draft.photo.id, alt: '' }} kind="person" /> : <UserRound size={34} strokeWidth={2.4} />}
            <b>You’re {name}</b>
          </div>
        </OnTheirPhone>
      ) : null}
    </Frame>
  );
}

function NumbersStep({ frame, onNext }: StepProps) {
  const { data } = useStore();
  const who = useWho();
  return (
    <Frame
      {...frame}
      title={`Choose ${who.name}’s ${PIN_LENGTH} numbers`}
      sub={`${who.They} ${who.verb('type', 'types')} them to open RememberMe. If ${who.they} ${who.verb('forget', 'forgets')}, help still opens.`}
      skip={{
        label: 'Open without numbers',
        onClick: () => void onNext({ security: { ...data.security, personPin: null, lockEnabled: false } }),
      }}
    >
      <ChoosePin length={PIN_LENGTH} onChosen={async (pin) => onNext({ security: { ...data.security, personPin: await hashPin(pin), lockEnabled: true } })} />
    </Frame>
  );
}

function HomeStep({ frame, onNext }: StepProps) {
  const { data } = useStore();
  const who = useWho();
  const [draft, setDraft] = useState(() => {
    const { photo, cue, address } = data.home;
    return { photo, cue, address };
  });
  return (
    <Frame
      {...frame}
      title={`Where does ${who.name} live?`}
      sub={`A photo and a few words help ${who.them} know ${who.they} ${who.verb('are', 'is')} home.`}
      next={{ label: 'Next', onClick: () => void onNext({ home: { ...data.home, photo: draft.photo, cue: draft.cue.trim(), address: draft.address.trim() } }) }}
      skip={{ label: 'Skip for now', onClick: () => void onNext() }}
    >
      <PhotoField
        label="A photo of the front door"
        hint="Without the house number, if you can."
        value={draft.photo}
        defaultAlt="My front door"
        onChange={(photo) => setDraft({ ...draft, photo })}
      />
      <TextField label={`How ${who.name} would know it`} placeholder="My front door is blue." value={draft.cue} maxLength={120} onChange={(cue) => setDraft({ ...draft, cue })} />
      <TextField label="Address" hint="Hidden until the app is open." value={draft.address} onChange={(address) => setDraft({ ...draft, address })} />
      {draft.photo || draft.cue.trim() ? (
        <OnTheirPhone name={who.name}>
          <div className="h-live-row is-home">
            {draft.photo ? <Photo photo={{ id: draft.photo.id, alt: '' }} /> : <House size={34} strokeWidth={2.4} />}
            <b>{draft.cue.trim() || 'Home'}</b>
          </div>
        </OnTheirPhone>
      ) : null}
    </Frame>
  );
}

function ContactStep({ frame, onNext }: StepProps) {
  const { data } = useStore();
  const who = useWho();
  // Editing the first contact, so going Back and Next never adds a second one.
  const existing: Contact | undefined = data.contacts[0];
  const [draft, setDraft] = useState(() => ({
    name: existing?.name ?? '',
    relationship: existing?.relationship ?? '',
    phone: existing?.phone ?? '',
    photo: existing?.photo ?? null,
  }));
  const [asked, setAsked] = useState(false);
  const name = draft.name.trim();
  const phone = draft.phone.trim();
  const missing = !name && phone ? 'Add a name' : name && !phone ? 'Add a phone number' : null;

  const next = () => {
    setAsked(true);
    if (!name && !phone) return void onNext();
    if (missing) return;
    const contact: Contact = {
      ...existing,
      id: existing?.id ?? newId('contact'),
      name,
      relationship: draft.relationship.trim(),
      phone,
      photo: draft.photo,
      primary: true,
      voice: existing?.voice ?? null,
      order: 0,
    };
    void onNext({ contacts: [contact, ...data.contacts.slice(1)] });
  };

  return (
    <Frame
      {...frame}
      title={`Who should ${who.name} call if ${who.they} ${who.verb('need', 'needs')} help?`}
      missing={asked && missing ? `${missing}, or tap Skip for now.` : null}
      next={{ label: 'Next', onClick: next }}
      skip={{ label: 'Skip for now', onClick: () => void onNext() }}
    >
      <TextField label="Name" value={draft.name} maxLength={60} onChange={(v) => setDraft({ ...draft, name: v })} />
      <TextField label={`Who they are to ${who.name}`} placeholder="My daughter" value={draft.relationship} maxLength={60} onChange={(relationship) => setDraft({ ...draft, relationship })} />
      <TextField label="Phone number" type="tel" inputMode="tel" autoComplete="tel" value={draft.phone} maxLength={30} onChange={(v) => setDraft({ ...draft, phone: v })} />
      <PhotoField
        bare
        label="Photo"
        kind="person"
        name={name}
        value={draft.photo}
        defaultAlt={name ? `${name} smiling` : 'Someone in the family'}
        onChange={(photo) => setDraft({ ...draft, photo })}
      />
      {name ? (
        <OnTheirPhone name={who.name}>
          <div className="h-live-row is-call">
            {draft.photo ? <Photo photo={{ id: draft.photo.id, alt: '' }} kind="person" /> : null}
            <Phone size={30} strokeWidth={2.4} />
            <b>Call {name}</b>
          </div>
        </OnTheirPhone>
      ) : null}
    </Frame>
  );
}

function ShowsStep({ frame, onNext }: StepProps) {
  const { data } = useStore();
  const who = useWho();
  const { problem, run } = useSaver();
  const [previewing, setPreviewing] = useState(false);
  return (
    <Frame
      {...frame}
      problem={problem ?? frame.problem}
      title={`If ${who.name} forgets the numbers`}
      sub={`Help still opens. Turn on what it can show. Anyone holding the phone could see it, so decide with ${who.name}.`}
      next={{ label: 'Next', onClick: () => void onNext() }}
    >
      <ShowSwitches run={run} />
      <Button icon={Eye} onClick={() => setPreviewing(true)}>
        See what {who.name} sees
      </Button>
      {previewing ? <LockedPreviewModal source={data} onClose={() => setPreviewing(false)} /> : null}
    </Frame>
  );
}

/** The end of setting up: ready to hand over, or to add more while the helper is still here. */
export function SetupDone() {
  const { data } = useStore();
  const { navigate } = useNav();
  const who = useWho();
  const contact = helpCardContact(data);
  const faces = [data.profile.photo, contact?.photo].filter((p) => !!p);
  const can = [
    showing(data, 'home').on && `see ${who.their} front door`,
    showing(data, 'contact').on && showing(data, 'contact').words.includes('Call button') && `call ${contact?.name.trim()}`,
  ].filter(Boolean);

  return (
    <Page tint="helper" label="Setting up is finished" className="is-warm">
      <div className="h-middle">
        {faces.length ? (
          <div className="h-faces">
            {faces.map((p) => (
              <Photo key={p.id} photo={{ id: p.id, alt: '' }} kind="person" />
            ))}
          </div>
        ) : null}
        <Title className="is-big">{who.Name}’s phone is ready</Title>
        <p className="h-sub">
          {!data.security.lockEnabled
            ? 'It opens straight to Today, with no numbers to remember.'
            : can.length
              ? `Without ${who.their} numbers, ${who.they} can ${can.join(' and ')}.`
              : `Without ${who.their} numbers, ${who.they} can still tap “I need…”.`}
        </p>
      </div>
      <div className="h-end">
        <Big onClick={() => navigate('/today', { flash: 'setup-done' })}>Give the phone to {who.name}</Big>
        <Big look="line" onClick={() => navigate('/setup')}>
          Add more first
        </Big>
        <button type="button" className="h-link is-plain" onClick={() => navigate(TOUR)}>
          New to this? Show me around
        </button>
        <p className="h-note">Photos, music and {who.their} day can wait. Add them whenever you like.</p>
      </div>
    </Page>
  );
}
