import { useState, type ReactNode } from 'react';
import { Phone } from 'lucide-react';
import { telHref } from '../app/paths';
import { noteUse } from '../lib/activity';
import { placeCall } from '../lib/calls';
import { formatPhone } from '../lib/phone';
import type { LockedCall } from '../lib/preview';
import { Big, Page, Title } from './Page';

/**
 * Calls someone. In the Android app, once that's allowed, it rings straight
 * away; otherwise the number goes to the phone's own dialer. A tablet or
 * computer may have no dialer, so after a tap the number is shown to dial from
 * a phone instead. The sample family never dials: `onDemo` opens a page that
 * shows what would happen.
 */
export function CallButton({ call, name, photo, onDemo }: {
  call: LockedCall;
  name: string | null;
  /** Shows as a card with their picture. */
  photo?: ReactNode;
  onDemo: () => void;
}) {
  const [tapped, setTapped] = useState(false);
  const words = name ? `Call ${name}` : 'Call';
  const inside = photo ? (
    <>
      {photo}
      <span>{words}</span>
      <Phone size={38} strokeWidth={2.4} aria-hidden />
    </>
  ) : (
    <>
      <Phone size={30} strokeWidth={2.4} aria-hidden />
      <span>{words}</span>
    </>
  );
  const cls = photo ? 'call-card' : 'big big-call';
  if (call.mode === 'demo') {
    return (
      <button type="button" className={cls} onClick={onDemo}>
        {inside}
      </button>
    );
  }
  const { phone } = call;
  return (
    <>
      <a
        href={telHref(phone)}
        className={cls}
        onClick={(e) => {
          if (placeCall(phone)) e.preventDefault();
          setTapped(true);
          noteUse('call');
        }}
      >
        {inside}
      </a>
      {tapped ? <p role="status" className="aside">{`If no call started, dial ${formatPhone(phone)} from a phone.`}</p> : null}
    </>
  );
}

/** Shows who would be called, for the sample family. It never dials and never plays a ringtone. */
export function Calling({ photo, name, relationship, onEnd }: {
  photo: ReactNode;
  name: string | null;
  relationship: string | null;
  onEnd: () => void;
}) {
  return (
    <Page tint="calling" label="Calling">
      {photo}
      <p className="calling-word">Calling…</p>
      <Title className="calling-name">{name ?? 'Your trusted person'}</Title>
      {relationship ? <p className="calling-rel">{relationship}</p> : null}
      <p className="aside" role="status">
        Sample family: no real call is being made.
      </p>
      <Big look="stop" className="calling-stop" onClick={onEnd}>
        Stop calling
      </Big>
    </Page>
  );
}
