import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Smile } from 'lucide-react';
import { noteFeelBetter } from '../lib/activity';

/** How long the thank-you screen stays before quietly going back. */
const THANKS_MS = 12000;

/** A smiling sun, drawn for the thank-you screen. */
function SunFace() {
  return (
    <svg className="feel-better-sun" width="240" height="240" viewBox="0 0 240 240" aria-hidden>
      <g stroke="#F2A93B" strokeWidth="12" strokeLinecap="round">
        <path d="M120 14v26M120 200v26M14 120h26M200 120h26M45 45l18 18M177 177l18 18M45 195l18-18M177 63l18-18" />
      </g>
      <circle cx="120" cy="120" r="66" fill="#FFD45C" stroke="#E9B930" strokeWidth="6" />
      <circle cx="98" cy="110" r="7" fill="#3B2A00" />
      <circle cx="142" cy="110" r="7" fill="#3B2A00" />
      <path d="M92 134 Q120 162 148 134" fill="none" stroke="#3B2A00" strokeWidth="8" strokeLinecap="round" />
      <circle cx="84" cy="134" r="9" fill="#F28C6B" opacity="0.6" />
      <circle cx="156" cy="134" r="9" fill="#F28C6B" opacity="0.6" />
    </svg>
  );
}

/** The full-screen "That's good to hear" shown after a tap. */
function Thanks({ name, backLabel, onClose }: { name: string; backLabel: string; onClose: () => void }) {
  const titleId = useId();
  const backRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const button = backRef.current;
    button?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      } else if (e.key === 'Tab') {
        // The back button is the only thing to reach here.
        e.preventDefault();
        button?.focus();
      }
    };
    const node = button?.closest<HTMLElement>('.feel-better-screen');
    node?.addEventListener('keydown', onKey);
    return () => {
      node?.removeEventListener('keydown', onKey);
      if (previous && document.contains(previous)) previous.focus({ preventScroll: true });
    };
  }, []);

  const root = document.getElementById('modal-root') ?? document.body;
  return createPortal(
    <div className="feel-better-screen" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className="feel-better-body">
        <SunFace />
        <div role="status" aria-live="polite">
          <h1 id={titleId} className="feel-better-title">
            That's good to hear{name ? `, ${name}` : ''}.
          </h1>
        </div>
        <p className="feel-better-sub">Thank you for letting us know.</p>
        <button type="button" ref={backRef} className="btn btn-xl btn-block btn-feel-back" onClick={onClose}>
          <ArrowLeft size={26} strokeWidth={2.5} aria-hidden />
          <span>{backLabel}</span>
        </button>
      </div>
    </div>,
    root,
  );
}

/**
 * "I feel better now". One tap records that the person feels settled again;
 * the tools they used just before get the credit (see wellbeing.ts). Nothing
 * to choose or answer: a warm thank-you fills the screen, then goes away.
 */
export function FeelBetterButton({ name, backLabel = 'Back' }: { name?: string | null; backLabel?: string }) {
  const [thanked, setThanked] = useState(false);

  useEffect(() => {
    if (!thanked) return;
    const id = window.setTimeout(() => setThanked(false), THANKS_MS);
    return () => window.clearTimeout(id);
  }, [thanked]);

  const first = name?.trim() ?? '';
  return (
    <>
      <button
        type="button"
        className="btn btn-xl btn-block btn-feel"
        onClick={() => {
          noteFeelBetter();
          setThanked(true);
        }}
      >
        <Smile size={34} strokeWidth={2.5} aria-hidden />
        <span>I feel better now</span>
      </button>
      {thanked ? <Thanks name={first} backLabel={backLabel} onClose={() => setThanked(false)} /> : null}
    </>
  );
}
