import { useState, type ReactNode } from 'react';
import { CalendarClock, Eye, House, Lock, MapPin, MessageSquareText, Mic, Phone, UserRound, Volume2, type LucideIcon } from 'lucide-react';
import { useNav } from '../../app/nav';
import { ConfirmDialog } from '../../components/Modal';
import { Photo } from '../../components/Photo';
import { Switch } from '../../components/Switch';
import { Button, Card, Notice } from '../../components/ui';
import { emptyApprovals } from '../../lib/defaults';
import { lockHelpAvailable } from '../../lib/lockHelp';
import { helpCardContact, isPreviewEmpty } from '../../lib/preview';
import { BASICS, ownHelpMessage, setShowing, showing, SHOWS, type ShowId } from '../../lib/shows';
import { useStore } from '../../lib/store';
import type { AppData, PhotoRef } from '../../lib/types';
import { listWords, quote, sentence, whoIs } from '../../lib/who';
import { Choices, HelperPage, Lead, LockedPreviewModal, useSaver, useWho, type Shade } from './common';

/** The person a Call button rings, by name, for "Maya" and "Maya’s message". */
const callName = (data: AppData) => helpCardContact(data)?.name.trim() || 'Someone to call';

interface Thing {
  name: string;
  about: string;
  photo?: PhotoRef | null;
  icon: LucideIcon;
  shade: Shade;
}

/** How each thing that can show is named, pictured and described. */
function thing(data: AppData, id: ShowId): Thing {
  const who = whoIs(data.profile);
  const { words } = showing(data, id);
  // A name always comes with a photo or a Call button, so it goes without saying.
  const main = words.filter((w) => w === 'photo' || w === 'Call button');
  const parts = sentence(listWords(id === 'contact' && main.length ? main : words));
  switch (id) {
    case 'you':
      return { name: who.Name, about: parts, photo: data.profile.photo, icon: UserRound, shade: 'purple' };
    case 'home':
      return { name: 'Home', about: parts, photo: data.home.photo, icon: House, shade: 'blue' };
    case 'contact':
      return { name: callName(data), about: parts, photo: helpCardContact(data)?.photo, icon: Phone, shade: 'orange' };
    case 'voice':
      return { name: `${callName(data)}’s message`, about: 'Recorded voice', icon: Volume2, shade: 'orange' };
    case 'own':
      return { name: `${who.Their} own message`, about: 'Recorded voice', icon: Mic, shade: 'purple' };
    case 'day':
      return { name: 'Today’s reminder', about: quote(data.schedule.lockedCue), icon: CalendarClock, shade: 'green' };
    case 'note':
      return { name: 'Today’s note', about: quote(data.schedule.note?.text ?? ''), icon: MessageSquareText, shade: 'yellow' };
    case 'address':
      return { name: 'Address', about: `On ${who.their} help message`, icon: MapPin, shade: 'blue' };
  }
}

/** "Name, home and Maya", for the row that leads here. */
export function shownWords(data: AppData): string {
  const on = SHOWS.filter((id) => showing(data, id).on);
  if (!on.length) return 'Nothing personal';
  const words = on.map((id) => (id === 'you' ? 'name' : id === 'home' ? 'home' : id === 'contact' ? callName(data) : null)).filter((w): w is string => !!w);
  const more = on.length - words.length;
  return sentence(words.length ? listWords(words) : `${more} ${more === 1 ? 'thing' : 'things'}`);
}

/** The two answers most families want, with a picture of what they mean. */
export function SetupPrivacy() {
  const { data, preview } = useStore();
  const { navigate } = useNav();
  const { problem, run } = useSaver();
  const who = useWho();
  const [confirming, setConfirming] = useState(false);
  const basics = BASICS.filter((id) => showing(data, id).saved);
  const also = SHOWS.filter((id) => !BASICS.includes(id) && showing(data, id).on);
  const empty = isPreviewEmpty(preview);
  const chosen = empty ? 'nothing' : basics.length && basics.every((id) => showing(data, id).on) ? 'basics' : null;
  const callable = callName(data);
  const basicWords = basics.map((id) => (id === 'you' ? `${who.their} name` : id === 'home' ? 'home' : `calling ${callable}`));

  const nothing = () => void run({ approvals: emptyApprovals() });
  const tile = (id: ShowId, label: string): { id: ShowId; label: string; photo: PhotoRef | null | undefined; Icon: LucideIcon } => {
    const t = thing(data, id);
    return { id, label, photo: t.photo, Icon: t.icon };
  };
  const tiles = [tile('you', `${who.Their} name`), tile('home', 'Home'), tile('contact', showing(data, 'contact').saved ? `Call ${callable}` : 'Someone to call')];
  // A photo only shows here when the photo itself does.
  const photoShows: Partial<Record<ShowId, boolean>> = {
    you: data.approvals.youPhoto,
    home: data.approvals.homePhoto,
    contact: data.approvals.contact.photo && data.approvals.contact.id === helpCardContact(data)?.id,
  };

  return (
    <HelperPage title={`If ${who.name} forgets the numbers`} look="question" sub="Help still opens. Choose what it can show." back={{ words: 'Settings', path: '/setup/settings' }} tab="settings" problem={problem}>
      {!data.security.lockEnabled ? (
        <Notice>
          {lockHelpAvailable() && data.security.lockHelp
            ? 'RememberMe opens without numbers. This is what still shows from the phone’s lock screen.'
            : `RememberMe opens without numbers, so this isn’t used now. It will be if ${who.they} ${who.verb('use', 'uses')} numbers again.`}
        </Notice>
      ) : null}
      <section className="h-sees">
        <h2>Anyone holding the phone sees</h2>
        <ul>
          {tiles.map(({ id, label, photo, Icon }) => {
            const on = showing(data, id).on;
            return (
              <li key={id}>
                {on && photo && photoShows[id] ? (
                  <Photo photo={{ id: photo.id, alt: '' }} className="h-lead" />
                ) : (
                  <span className="h-lead" aria-hidden>
                    {on ? <Icon size={34} strokeWidth={2.4} /> : <Lock size={34} strokeWidth={2.4} />}
                  </span>
                )}
                {on ? <b>{label}</b> : <span>Hidden<span className="sr-only">: {label}</span></span>}
              </li>
            );
          })}
        </ul>
        {also.length ? <p>Also: {listWords(also.map((id) => thing(data, id).name.replace(/^Today|^Address|^Her|^His|^Their/, (w) => w.toLowerCase())))}.</p> : null}
      </section>
      <Choices
        label={`What shows without ${who.their} numbers`}
        chosen={chosen}
        options={[
          { id: 'basics', label: 'The basics', sub: basicWords.length ? sentence(basicWords.join(', ').replace(/, ([^,]*)$/, ', and $1')) : 'Add a name or someone to call first', disabled: !basics.length },
          { id: 'nothing', label: 'Nothing personal', sub: `${who.They} can still tap “I need…”` },
        ]}
        onChoose={(id) => {
          if (id === chosen) return;
          if (id === 'basics') void run((d) => ({ approvals: BASICS.reduce((approvals, b) => (showing(d, b).saved ? setShowing({ ...d, approvals }, b, true) : approvals), d.approvals) }));
          else if (ownHelpMessage(data.approvals)) setConfirming(true);
          else nothing();
        }}
      />
      <Button onClick={() => navigate('/setup/privacy/each')}>Choose each thing myself</Button>
      <p className="h-note is-last">
        Decide this with {who.name}. {showing(data, 'address').on ? `${who.Their} address shows on ${who.their} help message.` : `${who.Their} address stays hidden.`}
      </p>
      {confirming ? (
        <ConfirmDialog
          title="Show nothing personal?"
          body={<p>The help message you wrote goes too, and the app’s own words take its place.</p>}
          confirmLabel="Show nothing personal"
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            nothing();
          }}
        />
      ) : null}
    </HelperPage>
  );
}

/** A switch for each thing with something saved to show. Each change is saved straight away. */
export function ShowSwitches({ run }: { run: ReturnType<typeof useSaver>['run'] }): ReactNode {
  const { data } = useStore();
  const ids = SHOWS.filter((id) => showing(data, id).saved && !(id === 'note' && (data.schedule.note?.until ?? 0) < Date.now()));
  return (
    <Card className="is-switches is-tight">
      {ids.map((id) => {
        const t = thing(data, id);
        return (
          <Switch
            key={id}
            lead={<Lead photo={t.photo} icon={t.icon} shade={t.shade} />}
            label={t.name}
            description={t.about}
            checked={showing(data, id).on}
            onChange={(on) => void run((d) => ({ approvals: setShowing(d, id, on) }))}
          />
        );
      })}
    </Card>
  );
}

export function SetupEachThing() {
  const { data } = useStore();
  const { problem, run } = useSaver();
  const who = useWho();
  const [previewing, setPreviewing] = useState(false);
  return (
    <HelperPage className="is-close" title="Choose each thing" sub={`Green shows without ${who.their} numbers.`} back={{ words: 'Back', path: '/setup/privacy' }} tab="settings" problem={problem}>
      <ShowSwitches run={run} />
      {showing(data, 'contact').on ? <p className="h-note">Calling may show the number on the screen.</p> : null}
      {ownHelpMessage(data.approvals) ? <p className="h-note">{who.Their} help message always shows, in the words you wrote.</p> : null}
      <Button className="is-last" icon={Eye} onClick={() => setPreviewing(true)}>
        See what {who.name} sees
      </Button>
      {previewing ? <LockedPreviewModal source={data} onClose={() => setPreviewing(false)} /> : null}
    </HelperPage>
  );
}
