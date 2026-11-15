import { IdCard, Phone } from 'lucide-react';
import type { LockedHelpCard } from '../lib/preview';
import { PhoneCallButton } from './PhoneCall';
import { Photo } from './Photo';

/** Everything the card says, for Read aloud. */
export function helpCardText(card: LockedHelpCard): string {
  return [
    card.message,
    card.name ? `My name is ${card.name}.` : '',
    card.address ? `I live at ${card.address}.` : '',
    card.contact ? `Please call ${card.contact.name}.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * The "Help me tell someone" card. Built only from the locked preview, so it
 * shares exactly what the helper switched on. In the setup preview, the Call
 * button is left out.
 */
export function HelpCardView({
  card,
  preview = false,
  asHeading = false,
  onDemoCall,
}: {
  card: LockedHelpCard;
  preview?: boolean;
  /** The message is the screen's heading (on the card screen itself). */
  asHeading?: boolean;
  /** Opens a demo call, for the sample family. */
  onDemoCall?: () => void;
}) {
  const contact = card.contact;
  return (
    <div className="help-card">
      <span className="help-card-chip">
        <IdCard size={20} strokeWidth={2.5} aria-hidden />
        Please read this
      </span>
      {asHeading ? (
        <h1 className="help-card-message" tabIndex={-1} data-screen-heading>
          {card.message}
        </h1>
      ) : (
        <p className="help-card-message">{card.message}</p>
      )}
      {card.name ? <p className="help-card-line help-card-name">{`My name is ${card.name}.`}</p> : null}
      {card.address ? <p className="help-card-line">{`I live at ${card.address}.`}</p> : null}
      {contact ? (
        <>
          <div className="help-card-contact">
            {contact.photo ? <Photo photo={contact.photo} kind="person" name={contact.name} className="help-card-photo" /> : null}
            <p className="help-card-line">{`Please call ${contact.name}.`}</p>
          </div>
          {contact.call?.mode === 'phone' && !preview ? <PhoneCallButton phone={contact.call.phone} label={`Call ${contact.name}`} /> : null}
          {contact.call?.mode === 'demo' ? (
            onDemoCall && !preview ? (
              <button type="button" className="btn btn-call btn-xl btn-block" onClick={onDemoCall}>
                <Phone size={28} strokeWidth={2.5} aria-hidden />
                <span>{`Call ${contact.name}`}</span>
              </button>
            ) : (
              <p className="muted">Sample family: no real call is made.</p>
            )
          ) : null}
        </>
      ) : null}
    </div>
  );
}
