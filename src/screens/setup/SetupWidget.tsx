import { useState } from 'react';
import { House, Plus, RectangleHorizontal } from 'lucide-react';
import { Big } from '../../components/Page';
import { Photo } from '../../components/Photo';
import { Switch } from '../../components/Switch';
import { Card, Notice } from '../../components/ui';
import { isAndroid, isNative } from '../../lib/native';
import { useStore } from '../../lib/store';
import { addWidget, useWidgetAdded, widgetShowsWho } from '../../lib/widget';
import { HelperPage, SavesItself, useSaver, useWho } from './common';

/** The big button for the phone's Home Screen: what it says, and how to put it there. */
export function SetupWidget() {
  const { data } = useStore();
  const { problem, run } = useSaver();
  const who = useWho();
  const added = useWidgetAdded();
  const [byHand, setByHand] = useState(!isAndroid());
  const shows = widgetShowsWho(data);
  const { photo } = data.profile;

  return (
    <HelperPage
      title="A big button on the Home Screen"
      look="question"
      sub={`For when ${who.name} forgets who ${who.they} ${who.verb('are', 'is')}. One tap opens help.`}
      back={{ words: 'Settings', path: '/setup/settings' }}
      tab="settings"
      problem={problem}
    >
      <div className="h-widget" role="img" aria-label={shows ? `The button: You’re ${who.name}. Tap for help.` : 'The button: Who am I? Tap for help.'}>
        {shows && photo ? <Photo photo={{ id: photo.id, alt: '' }} kind="person" /> : <House size={44} strokeWidth={2.4} aria-hidden />}
        <span>
          <b>{shows ? `You’re ${who.name}` : 'Who am I?'}</b>
          Tap for help
        </span>
      </div>
      <Card className="is-switches">
        <Switch
          label={`Say who ${who.they} ${who.verb('are', 'is')}`}
          description={`${who.Their} name${photo ? ' and photo' : ''}. Anyone who sees the phone can read it.`}
          checked={shows}
          onChange={(widgetWho) => void run((d) => ({ prefs: { ...d.prefs, widgetWho } }))}
        />
      </Card>
      {added ? <Notice tone="ok">It’s on this phone. Tap it to try it.</Notice> : null}
      {!isNative() ? <Notice>This needs the RememberMe app on a phone. This is the browser version.</Notice> : null}
      {isAndroid() && !added ? (
        <Big icon={Plus} onClick={() => void addWidget().then((asked) => setByHand(!asked))}>
          Put it on the Home Screen
        </Big>
      ) : null}
      {byHand && isAndroid() ? (
        <Card>
          <h2>Add it by hand</h2>
          <ol className="h-how">
            <li>Go to the Home Screen, then press and hold an empty space.</li>
            <li>
              Tap <b>Widgets</b> and find <b>RememberMe</b>.
            </li>
            <li>Press and hold the button, then drag it onto the Home Screen.</li>
          </ol>
        </Card>
      ) : null}
      {isAndroid() ? null : (
        <>
          <Card>
            <h2>Put it on the Home Screen</h2>
            <ol className="h-how">
              <li>
                Go to the Home Screen. Press and hold the <b>RememberMe</b> picture until a menu opens.
              </li>
              <li>
                At the top of the menu, tap the wide shape <RectangleHorizontal size={26} strokeWidth={2.4} role="img" aria-label="a wide rectangle" />. The picture turns into the button.
              </li>
            </ol>
            <p className="h-sub">
              No shapes there? The iPhone’s software is older. Press and hold an empty space, tap <b>+</b>, then search for <b>RememberMe</b>.
            </p>
          </Card>
          <Card>
            <h2>And on the lock screen</h2>
            <p className="h-sub">There it can say who {who.they} {who.verb('are', 'is')} before the iPhone is unlocked. Opening help still needs the passcode or a face.</p>
            <ol className="h-how">
              <li>
                Press and hold the lock screen, then tap <b>Customize</b> and <b>Lock Screen</b>.
              </li>
              <li>
                Tap the space under the time, then <b>RememberMe</b>.
              </li>
              <li>
                Tap the button to add it, then <b>Done</b>.
              </li>
            </ol>
          </Card>
        </>
      )}
      <SavesItself />
    </HelperPage>
  );
}
