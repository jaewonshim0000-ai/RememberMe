import type { LockedHelpCard } from '../lib/preview';
import { Title } from './Page';
import { Photo } from './Photo';

/** "My daughter" said to a stranger: "my daughter". Anything else keeps its own words. */
const toStranger = (relationship: string) => relationship.replace(/^My /, 'my ');

/** Everything the card says, for Read aloud. */
export function helpCardText(card: LockedHelpCard): string {
  return [
    card.message,
    card.name ? `My name is ${card.name}.` : '',
    card.address ? `I live at ${card.address}.` : '',
    card.contact ? `Please call ${card.contact.relationship?.startsWith('My ') ? `${toStranger(card.contact.relationship)}, ` : ''}${card.contact.name}.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * What the "Show someone a message" page says. Built only from the locked
 * preview, so it shares exactly what the helper switched on. `asHeading` is for
 * the page itself; Helper setup shows it inside another page.
 */
export function HelpCardView({ card, asHeading = false }: { card: LockedHelpCard; asHeading?: boolean }) {
  const { contact } = card;
  return (
    <>
      {asHeading ? <Title>{card.message}</Title> : <p className="message-words">{card.message}</p>}
      {card.name || card.address ? (
        <p className="message-line">{[card.name ? `My name is ${card.name}.` : '', card.address ? `I live at ${card.address}.` : ''].filter(Boolean).join(' ')}</p>
      ) : null}
      {contact ? (
        <div className="message-contact">
          {contact.photo ? <Photo photo={contact.photo} kind="person" name={contact.name} /> : null}
          <p>
            Please call {contact.relationship?.startsWith('My ') ? toStranger(contact.relationship) : ''} <b>{contact.name}</b>
          </p>
        </div>
      ) : null}
    </>
  );
}
