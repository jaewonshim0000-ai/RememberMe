import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Check } from 'lucide-react';
import { useNav } from '../../app/nav';
import { useDialog } from '../../components/Modal';
import { useStore } from '../../lib/store';
import { useWho } from './common';

export const TOUR = '/setup?tour=1';

interface Stop {
  path: string;
  /** What to light up on that page. */
  at: string;
  words: string;
}

function useStops(): Stop[] {
  const { data } = useStore();
  const who = useWho();
  const settings = '/setup/settings';
  return [
    {
      path: '/setup',
      at: '.helper-bar',
      words: `These three are always here. Overview is for today, Pages is what ${who.name} sees, and Settings is how the phone works.`,
    },
    { path: '/setup', at: '.h-jobs', words: `What you’ll do most. Leave a note, change ${who.their} day or add a person from here.` },
    {
      path: '/setup/pages',
      at: '[data-path="/setup/family"]',
      words: 'Tap a page to fill it in. Family is a good one to start with: photos, phone numbers, and a message in your own voice.',
    },
    ...(data.security.lockEnabled
      ? [
          {
            path: settings,
            at: '[data-path="/setup/privacy"]',
            words: `If ${who.they} ${who.verb('forget', 'forgets')} ${who.their} numbers, help still opens. Choose what it can show here. Everything starts hidden.`,
          },
        ]
      : []),
    { path: settings, at: '[data-path="/setup/backup"]', words: 'Everything is kept on this phone only. Save a backup now and then, in case the phone is lost.' },
    {
      path: '/setup',
      at: '.page-top .pill',
      words: `When you’re finished, this gives the phone back to ${who.name}. Your helper PIN opens these pages again.`,
    },
  ];
}

/** The lit part, measured inside the phone screen, and the size of that screen. */
interface Lit {
  x: number;
  y: number;
  w: number;
  h: number;
  W: number;
  H: number;
}

const AROUND = 6;
const CORNER = 20;
/** Between the lit part and the bubble, with room for its arrow. */
const GAP = 18;

/** Everything except a rounded window over the lit part. */
function shade({ x, y, w, h, W, H }: Lit): string {
  const r = Math.min(CORNER, w / 2, h / 2);
  const arc = (dx: number, dy: number) => `a${r} ${r} 0 0 1 ${dx} ${dy}`;
  return `path(evenodd, "M0 0H${W}V${H}H0Z M${x + r} ${y}h${w - 2 * r}${arc(r, r)}v${h - 2 * r}${arc(-r, r)}h${2 * r - w}${arc(-r, -r)}v${2 * r - h}${arc(r, -r)}Z")`;
}

/** An optional look round the helper's pages, one thing at a time. The stop it's at is in the address: /setup?tour=2. */
export function Tour() {
  const { route, navigate } = useNav();
  const stops = useStops();
  const ref = useRef<HTMLDivElement>(null);
  const [lit, setLit] = useState<Lit | null>(null);
  const at = (route.tour ?? 0) - 1;
  const stop = stops[at];

  useLayoutEffect(() => {
    const target = stop && document.querySelector(`.device-screen ${stop.at}`);
    // Not there if the helper PIN has run out meanwhile: the keypad shows instead.
    if (!target) return setLit(null);
    target.scrollIntoView?.({ block: 'center' });
    const measure = () => {
      const screen = ref.current!.getBoundingClientRect();
      const r = target.getBoundingClientRect();
      const x = Math.max(0, r.left - screen.left - AROUND);
      const y = Math.max(0, r.top - screen.top - AROUND);
      setLit({
        x,
        y,
        w: Math.min(screen.width, r.right - screen.left + AROUND) - x,
        h: Math.min(screen.height, r.bottom - screen.top + AROUND) - y,
        W: screen.width,
        H: screen.height,
      });
    };
    measure();
    // Photos and fonts can still arrive, and the phone can turn.
    if (!('ResizeObserver' in window)) return;
    const watch = new ResizeObserver(measure);
    document.querySelectorAll('.device-screen, .device-screen .page-body').forEach((el) => watch.observe(el));
    return () => watch.disconnect();
  }, [stop?.path, stop?.at]);

  const here = route.path.split('?')[0];
  // Replaces the address each time, so the phone's Back button leaves the tour.
  const close = () => navigate(here, { replace: true });
  const next = () => (at + 1 < stops.length ? navigate(`${stops[at + 1].path}?tour=${at + 2}`, { replace: true }) : close());

  return createPortal(
    <div className="tour" ref={ref} hidden={!lit}>
      {lit && stop ? (
        <>
          <div className="tour-shade" style={{ clipPath: shade(lit) }} />
          <Bubble key={at} lit={lit} words={stop.words} at={at} of={stops.length} onNext={next} onClose={close} />
        </>
      ) : null}
    </div>,
    document.getElementById('modal-root') ?? document.body,
  );
}

function Bubble({ lit, words, at, of, onNext, onClose }: { lit: Lit; words: string; at: number; of: number; onNext: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useDialog(ref, onClose);
  const last = at + 1 === of;
  const under = lit.H - lit.y - lit.h >= lit.y;
  const room: CSSProperties = under ? { top: lit.y + lit.h + GAP } : { bottom: lit.H - lit.y + GAP };
  const arrow = { '--arrow': `${lit.x + lit.w / 2}px` } as CSSProperties;
  return (
    <div className={`tour-room ${under ? 'is-under' : 'is-over'}`} style={room}>
      <div className="tour-bubble" style={arrow} role="dialog" aria-modal="true" aria-label={`Show me around, ${at + 1} of ${of}`} aria-describedby="tour-words" ref={ref}>
        <p id="tour-words">{words}</p>
        <div className="tour-foot">
          <span className="tour-dots" aria-hidden>
            {Array.from({ length: of }, (_, i) => (
              <span key={i} className={i === at ? 'is-now' : undefined} />
            ))}
          </span>
          {last ? null : (
            <button type="button" className="tour-skip" onClick={onClose}>
              Skip
            </button>
          )}
          <button type="button" className="tour-next" onClick={onNext} data-autofocus>
            {last ? 'Done' : 'Next'}
            {last ? <Check size={22} strokeWidth={2.8} aria-hidden /> : <ArrowRight size={22} strokeWidth={2.8} aria-hidden />}
          </button>
        </div>
      </div>
    </div>
  );
}
