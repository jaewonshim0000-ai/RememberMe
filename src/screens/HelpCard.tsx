import { useState } from 'react';
import { useNav } from '../app/nav';
import { HelpCardView, helpCardText } from '../components/HelpCardView';
import { CloseButton, Foot, Page } from '../components/Page';
import { CallButton, Calling } from '../components/PhoneCall';
import { Photo } from '../components/Photo';
import { ReadAloudButton } from '../components/Sound';
import { useStore } from '../lib/store';

/**
 * A full page to show someone nearby. It is built from the locked preview
 * whether or not the app is unlocked, so a stranger always sees just what the
 * helper chose to share.
 */
export function HelpCard() {
  const { preview } = useStore();
  const { navigate } = useNav();
  const [calling, setCalling] = useState(false);
  const card = preview.helpCard;
  const contact = card.contact;

  // The sample family's demo call, using only what the card already shows.
  if (calling && contact) {
    return (
      <Calling
        photo={contact.photo ? <Photo photo={contact.photo} kind="person" name={contact.name} className="page-face" /> : null}
        name={contact.name}
        relationship={contact.relationship}
        onEnd={() => setCalling(false)}
      />
    );
  }

  return (
    <Page tint="message" label="A message to show someone">
      <CloseButton onClick={() => navigate('/help')} />
      <HelpCardView card={card} asHeading />
      <Foot>
        {contact?.call ? <CallButton call={contact.call} name={contact.name} onDemo={() => setCalling(true)} /> : null}
        <ReadAloudButton text={helpCardText(card)} label="Read it aloud" look="big big-plain" />
      </Foot>
    </Page>
  );
}
