import { useState, type ReactNode } from 'react';
import { Phone } from 'lucide-react';
import { telHref } from '../app/paths';
import { noteUse } from '../lib/activity';
import { placeCall } from '../lib/calls';
import { formatPhone } from '../lib/phone';
import type { LockedCall } from '../lib/preview';

/**
 * Calls someone. In the Android app, once that's allowed, it rings straight
 * away; otherwise the number goes to the phone's own dialer. A tablet or
 * computer may have no dialer, so after a tap the number is shown to dial from
 * a phone instead.
 */
export function CallButton({ call, name, photo, pretend = false }: {
  call: LockedCall;
  name: string | null;
  /** Shows as a card with their picture. */
  photo?: ReactNode;
  /** In a helper's preview: looks the same, and calls nobody. */
  pretend?: boolean;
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
  if (pretend) {
    return (
      <>
        <button type="button" className={cls} onClick={() => setTapped(true)}>
          {inside}
        </button>
        {tapped ? <p role="status" className="aside">This is a preview, so nobody was called.</p> : null}
      </>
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
