import { useEffect, useState } from 'react';
import { Archive, Bell, Check, Download, Eye, KeyRound, Smartphone, Type } from 'lucide-react';
import { useNav } from '../../app/nav';
import { ChoosePin } from '../../components/ChoosePin';
import { ConfirmDialog, Modal } from '../../components/Modal';
import { Big } from '../../components/Page';
import { PinPad } from '../../components/PinPad';
import { RestoreDialog } from '../../components/RestoreDialog';
import { Switch } from '../../components/Switch';
import { Button, Card, Notice } from '../../components/ui';
import { chatOn } from '../../lib/assistant';
import { isStoragePersisted } from '../../lib/db';
import { lockHelpAvailable } from '../../lib/lockHelp';
import { isIos } from '../../lib/native';
import { hashPin, verifyPin } from '../../lib/pin';
import { speechAvailable } from '../../lib/playback';
import { helpCardContact } from '../../lib/preview';
import { remindersAvailable } from '../../lib/reminders';
import { formatMonthDay, todayEntries } from '../../lib/schedule';
import { AUTO_HELP_AFTER, HELPER_PIN_LENGTH, PIN_LENGTH } from '../../lib/session';
import { useStore } from '../../lib/store';
import type { Prefs, TextSize } from '../../lib/types';
import { OneTapCallSwitch, useOneTapCalls } from './CallPermission';
import { Choices, HelperPage, Lead, Row, SavesItself, useSaver, useWho, type Back } from './common';
import { PhoneLockWatchSetting } from './PhoneLockWatchSetting';
import { ReminderSetting } from './ReminderSetting';
import { SaveBackupDialog } from './SaveBackupDialog';
import { backupDue } from './SetupOverview';
import { shownWords } from './SetupPrivacy';

// The same address goes in both stores' privacy policy fields.
const PRIVACY_POLICY_URL = 'https://github.com/jaewonshim0000-ai/RememberMe/blob/main/PRIVACY.md';

const SIZES: Array<{ id: TextSize; label: string }> = [
  { id: 'standard', label: 'Standard' },
  { id: 'large', label: 'Large' },
  { id: 'xlarge', label: 'Extra large' },
];

const SETTINGS: Back = { words: 'Settings', path: '/setup/settings' };

/** Every setting, saying how it is now. */
export function SetupSettings() {
  const { data } = useStore();
  const { navigate } = useNav();
  const who = useWho();
  const calls = useOneTapCalls();
  const { prefs, security, setup } = data;
  const last = setup.lastBackupAt;
  const due = backupDue(data, Date.now());
  const size = SIZES.find((s) => s.id === prefs.textSize)?.label ?? '';
  const reminders = remindersAvailable() ? `Reminders ${prefs.reminders ? 'on' : 'off'}` : null;
  const oneTap = calls.allowed === null ? null : calls.allowed ? 'one-tap calls' : 'calls not allowed yet';

  return (
    <HelperPage className="is-settings" look="big" title="Settings" sub="Each one shows how it is now." tab="settings">
      <div className="h-list is-roomy">
        <Row
          lead={<Lead icon={KeyRound} />}
          name="Opening the app"
          sub={security.lockEnabled ? `With ${who.name}’s ${PIN_LENGTH} numbers` : 'Straight to Today'}
          path="/setup/opening"
        />
        {isIos() ? <Row lead={<Lead icon={Smartphone} />} name="If the iPhone won’t unlock" sub="Two ways to still reach help" path="/setup/iphone" /> : null}
        <Row lead={<Lead icon={Eye} />} name={`Without ${who.their} numbers`} sub={shownWords(data)} path="/setup/privacy" />
        <Row lead={<Lead icon={Type} />} name="Words and sound" sub={`${size} words, read aloud ${prefs.readAloud ? 'on' : 'off'}`} path="/setup/words" />
        <Row
          lead={<Lead icon={Bell} />}
          name="Reminders and calls"
          sub={[reminders, oneTap].filter(Boolean).join(', ') || 'On a phone with the app'}
          warn={calls.allowed === false}
          path="/setup/reminders"
        />
        <Row
          lead={<Lead icon={Archive} shade="orange" />}
          name="Backup and your PIN"
          sub={`${due ? 'Due. ' : ''}${last ? `Last one ${formatMonthDay(new Date(last))}` : setup.mode === 'sample' ? 'Not for the sample family' : 'None yet'}`}
          warn={due}
          path="/setup/backup"
        />
      </div>
      <button type="button" className="h-link is-grey is-last" onClick={() => navigate('/setup/again')}>
        New phone, or start again
      </button>
    </HelperPage>
  );
}

function PinDialog({ whose, onClose, onSaved }: { whose: 'person' | 'helper'; onClose: () => void; onSaved: () => void }) {
  const { save } = useStore();
  const who = useWho();
  return (
    <Modal title={whose === 'person' ? `Choose ${who.their} ${PIN_LENGTH} numbers` : 'Choose your new helper PIN'} onClose={onClose}>
      <ChoosePin
        length={whose === 'person' ? PIN_LENGTH : HELPER_PIN_LENGTH}
        onChosen={async (pin) => {
          const hash = await hashPin(pin);
          await save((d) => ({ security: { ...d.security, ...(whose === 'person' ? { personPin: hash, lockEnabled: true } : { helperPin: hash }) } }));
          onSaved();
        }}
      />
      <Button onClick={onClose}>Cancel</Button>
    </Modal>
  );
}

function Done({ children }: { children: string | null }) {
  return children ? (
    <p className="h-saved" role="status">
      <Check size={24} strokeWidth={3} aria-hidden /> {children}
    </p>
  ) : null;
}

export function SetupOpening() {
  const { data } = useStore();
  const { problem, run } = useSaver();
  const who = useWho();
  const [asking, setAsking] = useState<null | 'numbers' | 'off'>(null);
  const [done, setDone] = useState<string | null>(null);
  const sample = data.setup.mode === 'sample';
  const { lockEnabled, lockHelp } = data.security;
  const [tried, setTried] = useState(false);

  return (
    <HelperPage title={`How does ${who.name} open the app?`} look="question" back={SETTINGS} tab="settings" problem={problem}>
      <Done>{done}</Done>
      <Choices
        label={`How ${who.name} opens the app`}
        chosen={lockEnabled ? 'numbers' : 'straight'}
        options={[
          { id: 'numbers', label: `With ${who.their} ${PIN_LENGTH} numbers`, sub: 'Locks again after 5 minutes away', disabled: sample },
          { id: 'straight', label: 'Straight to Today', sub: 'No numbers to remember', disabled: sample },
        ]}
        onChoose={(id) => {
          setDone(null);
          if (id === 'numbers' && !lockEnabled) setAsking('numbers');
          if (id === 'straight' && lockEnabled) setAsking('off');
        }}
      />
      {sample ? (
        <Notice>This is the made-up sample family. Once you set up for real, you choose the numbers here.</Notice>
      ) : lockEnabled ? (
        <Button onClick={() => setAsking('numbers')}>Change {who.their} numbers</Button>
      ) : null}

      {!sample && lockHelpAvailable() ? (
        <Card className="is-plain">
          <h2 className="is-small">If the phone won’t unlock</h2>
          <Switch
            label="Show “Tap for help”"
            description="On the phone’s lock screen"
            checked={lockHelp}
            onChange={(on) => {
              setTried(on);
              void run((d) => ({ security: { ...d.security, lockHelp: on } }));
            }}
          />
          {tried && !lockHelp ? <Notice tone="warn">If this won’t stay on, allow notifications for RememberMe in the phone’s settings.</Notice> : null}
          <PhoneLockWatchSetting />
        </Card>
      ) : null}
      <SavesItself />

      {asking === 'numbers' ? (
        <PinDialog
          whose="person"
          onClose={() => setAsking(null)}
          onSaved={() => {
            setAsking(null);
            setDone(`${who.Their} numbers are saved.`);
          }}
        />
      ) : null}
      {asking === 'off' ? (
        <ConfirmDialog
          title={`Open without ${who.their} numbers?`}
          body={<p>RememberMe will open straight to Today, so anyone holding the unlocked phone can see everything in it. Your own pages still ask for the helper PIN.</p>}
          confirmLabel="Open straight to Today"
          onCancel={() => setAsking(null)}
          onConfirm={() => {
            setAsking(null);
            void run((d) => ({ security: { ...d.security, personPin: null, lockEnabled: false } }));
          }}
        />
      ) : null}
    </HelperPage>
  );
}

/**
 * iPhones only: iOS never tells an app about wrong passcodes or lets one open
 * over the lock screen, so this walks the helper through Apple's own ways round
 * it. The steps follow Apple's guides, so check them against each new iOS.
 */
export function SetupIphone() {
  const { data } = useStore();
  const who = useWho();
  const { lockEnabled } = data.security;
  const contact = helpCardContact(data)?.name.trim();
  return (
    <HelperPage
      title="If the iPhone won’t unlock"
      look="question"
      sub="An iPhone doesn’t let RememberMe open help over its lock screen. There are two ways round that."
      back={SETTINGS}
      tab="settings"
    >
      <Card>
        <h2>1. Show only a few apps</h2>
        <p className="h-sub">
          Best if {who.name} forgets the passcode. Apple calls it Assistive Access.{' '}
          {lockEnabled
            ? `With the passcode off, RememberMe’s ${PIN_LENGTH} numbers are the only ones left, and ${AUTO_HELP_AFTER} wrong tries open help.`
            : 'With the passcode off, there are no numbers left to remember.'}
        </p>
        <ol className="h-steps">
          <li>
            Finish setting up RememberMe, and allow the <b>microphone</b> and <b>reminders</b>. It can’t ask for them later.
          </li>
          <li>
            In the iPhone’s Settings, open <b>Face ID & Passcode</b> and tap <b>Turn Passcode Off</b>.
          </li>
          <li>
            Go back, then open <b>Accessibility</b>, <b>Assistive Access</b> and <b>Set Up Assistive Access</b>.
          </li>
          <li>
            Add <b>RememberMe</b>, and add <b>Calls</b> so {who.they} can ring people.
          </li>
          <li>
            Choose a passcode only you know, and add a <b>recovery Apple Account</b>. If you forget the passcode without one, the iPhone has to be reset.
          </li>
          <li>
            Tap <b>Start Using Assistive Access</b>. To leave it, press the side button (or the Home button, if there is one) three times.
          </li>
          <li>Try Help, a call and a reminder before you hand it over.</li>
        </ol>
        <Notice tone="warn">With the passcode off, anyone holding the iPhone can open the apps you added.</Notice>
      </Card>
      {lockEnabled ? <Row lead={<Lead icon={Eye} />} name={`Without ${who.their} numbers`} sub={`Help shows: ${shownWords(data)}`} path="/setup/privacy" /> : null}
      <Card>
        <h2>2. Keep the passcode</h2>
        <p className="h-sub">Apple’s Medical ID shows anyone who finds {who.them} who to ring, without the passcode.</p>
        <ol className="h-steps">
          <li>
            Open the <b>Health</b> app, tap the picture at the top, then <b>Medical ID</b>.
          </li>
          <li>
            Under <b>Emergency Contacts</b>, add {contact || 'the person to ring'}.
          </li>
          <li>
            Tap <b>Edit</b>, and turn on <b>Show When Locked</b>.
          </li>
          <li>
            Try it: lock the iPhone, swipe up, then tap <b>Emergency</b> and <b>Medical ID</b>.
          </li>
        </ol>
      </Card>
      <a className="h-link is-last" href="https://support.apple.com/guide/assistive-access-iphone/welcome/ios" target="_blank" rel="noopener noreferrer">
        Apple’s guide to Assistive Access
      </a>
    </HelperPage>
  );
}

export function SetupWords() {
  const { data } = useStore();
  const { problem, run } = useSaver();
  const who = useWho();
  const { prefs } = data;
  const set = (patch: Partial<Prefs>) => void run((d) => ({ prefs: { ...d.prefs, ...patch } }));
  const [example] = useState(() => {
    const labels = todayEntries(data.schedule, data.routines, new Date()).map((e) => e.label);
    // Long enough to show how the words wrap.
    return labels.find((l) => l.length > 14) ?? 'A walk to the park together';
  });

  return (
    <HelperPage title="How big should words be?" look="question" back={SETTINGS} tab="settings" problem={problem}>
      <p className="h-size">{example}</p>
      <div className="h-sizes" role="radiogroup" aria-label="Text size">
        {SIZES.map((s) => (
          <button key={s.id} type="button" role="radio" aria-checked={prefs.textSize === s.id} onClick={() => set({ textSize: s.id })}>
            {s.label}
          </button>
        ))}
      </div>
      <Card className="is-switches">
        <Switch
          label="Read aloud buttons"
          description={speechAvailable() ? `Nothing speaks until ${who.they} ${who.verb('tap', 'taps')}` : 'This browser can’t read aloud, so they stay hidden'}
          checked={prefs.readAloud}
          onChange={(readAloud) => set({ readAloud })}
        />
        <Switch
          label="Start music by itself"
          description={`Plays softly after ${who.they} ${who.verb('open', 'opens')} the app`}
          checked={prefs.backgroundMusic}
          onChange={(backgroundMusic) => set({ backgroundMusic })}
        />
      </Card>
      <SavesItself />
    </HelperPage>
  );
}

export function SetupReminders() {
  const { data } = useStore();
  const { problem, run } = useSaver();
  const calls = useOneTapCalls();
  const sample = data.setup.mode === 'sample';
  const here = remindersAvailable();
  return (
    <HelperPage title="Reminders and calls" back={SETTINGS} tab="settings" problem={problem}>
      {sample ? (
        <Notice>This is the made-up sample family, so nothing rings. Once you set up for real, reminders and one-tap calls are here.</Notice>
      ) : (
        <>
          {here ? <ReminderSetting run={run} /> : <Notice>Reminders and one-tap calls need the RememberMe app on a phone. This is the browser version.</Notice>}
          {calls.allowed === null ? null : <OneTapCallSwitch whom={helpCardContact(data)?.name.trim() || null} />}
          {isIos() ? <p className="h-note">An iPhone always asks “Call?” once before it rings anyone.</p> : null}
          {here ? <SavesItself /> : null}
        </>
      )}
    </HelperPage>
  );
}

export function SetupBackup() {
  const { data, persistent } = useStore();
  const who = useWho();
  const [dialog, setDialog] = useState<null | 'save' | 'pin'>(null);
  const [done, setDone] = useState<string | null>(null);
  const [kept, setKept] = useState(true);
  useEffect(() => {
    void isStoragePersisted().then(setKept);
  }, []);
  const last = data.setup.lastBackupAt;
  const sample = data.setup.mode === 'sample';

  return (
    <HelperPage className="is-settings" title="Backup and your PIN" back={SETTINGS} tab="settings">
      <Done>{done}</Done>
      {!persistent ? <Notice tone="warn">This browser isn’t letting RememberMe save. Changes last until the page is closed.</Notice> : null}
      {sample ? (
        <Notice>This is the made-up sample family, so there’s nothing to back up. Once you set up for real, backups and your helper PIN are here.</Notice>
      ) : (
        <>
          <Card>
            <p className="h-sub">Last backup</p>
            <h2 className="h-date">{last ? formatMonthDay(new Date(last)) : 'None yet'}</h2>
            <p className="h-sub">
              Everything lives on this phone. A backup keeps it safe if the phone is lost.
              {persistent && !kept ? ' This browser may also clear it if the phone runs low on space.' : null}
            </p>
            <Big icon={Download} onClick={() => setDialog('save')}>
              Save a backup
            </Big>
          </Card>
          <Row lead={<Lead icon={KeyRound} />} name="Your helper PIN" sub={`Change your ${HELPER_PIN_LENGTH} numbers`} onClick={() => setDialog('pin')} />
        </>
      )}
      {chatOn(data) ? <p className="h-note">What’s said in a chat is the one thing that leaves this phone. Chat with Claude, on {who.name}’s pages, says where it goes.</p> : null}
      <a className="h-link is-last" href={PRIVACY_POLICY_URL} target="_blank" rel="noopener noreferrer">
        Read the privacy policy
      </a>

      {dialog === 'save' ? (
        <SaveBackupDialog
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            setDone('Backup saved. Keep the file and its password somewhere safe.');
          }}
        />
      ) : null}
      {dialog === 'pin' ? (
        <PinDialog
          whose="helper"
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            setDone('Your helper PIN is saved.');
          }}
        />
      ) : null}
    </HelperPage>
  );
}

export function SetupAgain() {
  const { data, eraseEverything } = useStore();
  const { restart } = useNav();
  const { problem, setProblem } = useSaver();
  const [dialog, setDialog] = useState<null | 'save' | 'open' | 'pin' | 'erase'>(null);
  const [done, setDone] = useState<string | null>(null);
  const pin = data.security.helperPin;
  const real = data.setup.mode === 'real';
  const close = () => setDialog(null);

  return (
    <HelperPage title="New phone, or start again" look="question" back={SETTINGS} tab="settings" problem={problem}>
      <Done>{done}</Done>
      <Card>
        <h2>Moving to a new phone?</h2>
        <p className="h-sub">{real ? 'Save a backup here, then open it on the new phone.' : 'Open a backup you saved on another phone.'}</p>
        {real ? <Big onClick={() => setDialog('save')}>Save a backup</Big> : null}
        <Button onClick={() => setDialog('open')}>Open a saved backup</Button>
      </Card>
      <Card>
        <h2>Starting again?</h2>
        <p className="h-sub">This removes every photo, recording and page from this phone. It can’t be undone.</p>
        <Button variant="danger-line" onClick={() => setDialog(pin ? 'pin' : 'erase')}>
          Erase everything…
        </Button>
        {pin ? <p className="h-note">We’ll ask for your helper PIN first.</p> : null}
      </Card>

      {dialog === 'save' ? (
        <SaveBackupDialog
          onClose={close}
          onSaved={() => {
            close();
            setDone('Backup saved. Keep the file and its password somewhere safe.');
          }}
        />
      ) : null}
      {dialog === 'open' ? <RestoreDialog confirmReplace onClose={close} onRestored={() => restart()} /> : null}
      {dialog === 'pin' && pin ? (
        <Modal title="Your helper PIN" onClose={close}>
          {/* A guard against slips, not a lock: whoever is here entered it in the last few minutes. */}
          <PinPad
            length={HELPER_PIN_LENGTH}
            onSubmit={async (entry) => {
              if (!(await verifyPin(entry, pin).catch(() => false))) return { message: 'That isn’t the helper PIN.', shake: true };
              setDialog('erase');
            }}
          />
          <Button onClick={close}>Cancel</Button>
        </Modal>
      ) : null}
      {dialog === 'erase' ? (
        <ConfirmDialog
          title="Erase everything?"
          body={<p>This removes everything saved in RememberMe on this phone, including photos and recordings. It can’t be undone.</p>}
          confirmLabel="Erase everything"
          danger
          onCancel={close}
          onConfirm={() => {
            close();
            eraseEverything().then(
              () => restart(),
              () => setProblem('Erasing didn’t finish. Please try again.'),
            );
          }}
        />
      ) : null}
    </HelperPage>
  );
}
