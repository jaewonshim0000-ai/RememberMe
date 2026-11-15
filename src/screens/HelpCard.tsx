import { useState } from 'react';
import { X } from 'lucide-react';
import { useNav } from '../app/nav';
import { backTarget } from '../app/paths';
import { HelpCardView, helpCardText } from '../components/HelpCardView';
import { Photo } from '../components/Photo';
import { ReadAloudButton } from '../components/Sound';
import { Screen } from '../components/ui';
import { useStore } from '../lib/store';
import { DemoCallView } from './locked/LockedViews';

/**
 * A full-screen card to show someone nearby. It is built from the locked
 * preview whether or not the app is unlocked, so a stranger always sees just
 * what the helper chose to share.
 */
export function HelpCard() {
  const { preview } = useStore();
  const { route, session, navigate } = useNav();
  const [calling, setCalling] = useState(false);
  const back = session.unlocked ? backTarget(route) : { label: 'Back to help', path: '/help' };
  const card = preview.helpCard;
  const contact = card.contact;

  // The sample family's demo call, using only what the card already shows.
  if (calling && contact) {
    return (
      <DemoCallView
        photo={contact.photo ? <Photo photo={contact.photo} kind="person" name={contact.name} className="photo-portrait" /> : null}
        name={contact.name}
        relationship={null}
        onEnd={() => setCalling(false)}
      />
    );
  }

  return (
    <Screen
      className="screen-card"
      top={
        <header className="topbar">
          <button type="button" className="btn-close" onClick={() => navigate(back.path)}>
            <X size={24} strokeWidth={3} aria-hidden />
            <span>Close</span>
          </button>
        </header>
      }
      label="Help card"
    >
      <HelpCardView card={card} asHeading onDemoCall={() => setCalling(true)} />
      <ReadAloudButton text={helpCardText(card)} label="Read it aloud" className="btn-card-read" />
    </Screen>
  );
}
