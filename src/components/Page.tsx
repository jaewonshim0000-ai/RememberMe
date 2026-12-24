import type { ButtonHTMLAttributes, ComponentType, CSSProperties, ReactNode, Ref } from 'react';
import { ArrowLeft, Ellipsis, Lock, Music as MusicIcon, X, type LucideProps } from 'lucide-react';
import { useOptionalMusic } from '../app/music';
import { useNav } from '../app/nav';
import { shortBackLabel } from './ui';

/**
 * One calm page. The person's own are tinted in their section's colour, with
 * the main button at the bottom and the same three words under every page. The
 * helper's build on it too: see HelperPage in screens/setup/common.tsx.
 */

type IconType = ComponentType<LucideProps>;

/** Each has its colours in person.css. */
export type Tint =
  | 'cream'
  | 'home'
  | 'family'
  | 'you'
  | 'day'
  | 'memory'
  | 'music'
  | 'play'
  | 'chat'
  | 'help'
  | 'calling'
  | 'message'
  | 'better'
  | 'night'
  | 'helper';

export type Section = 'today' | 'enjoy' | 'help';

const SECTIONS: ReadonlyArray<{ id: Section; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'enjoy', label: 'Enjoy' },
  { id: 'help', label: 'Help' },
];

/** Today, Enjoy and Help: always there, always in the same place. */
function MainBar({ current }: { current: Section | null }) {
  const { navigate } = useNav();
  const music = useOptionalMusic();
  return (
    <nav className="main-bar" aria-label="Main">
      {SECTIONS.map(({ id, label }) => (
        <button key={id} type="button" className={`main-${id}`} aria-current={current === id ? 'page' : undefined} onClick={() => navigate(`/${id}`)}>
          {label}
          {/* Leads to the button that stops it, wherever they are when they want quiet. */}
          {id === 'enjoy' && music?.state === 'playing' ? (
            <>
              <MusicIcon size={24} strokeWidth={2.8} aria-hidden />
              <span className="sr-only">, music is playing</span>
            </>
          ) : null}
        </button>
      ))}
    </nav>
  );
}

export function Page({
  tint,
  bar,
  below,
  back,
  more,
  corner,
  label,
  className,
  style,
  children,
}: {
  tint: Tint;
  /** The part of the bottom bar this page belongs to. Null marks none of them; leave out for no bar. */
  bar?: Section | null;
  /** Something else held under the page while it scrolls, in place of the bar. */
  below?: ReactNode;
  /** "Back to Today" shows as "Today"; the full words stay as the button's name. `words` shows something else. */
  back?: { label: string; words?: string; onClick: () => void };
  /** Opens the page with everything that doesn't fit on this one. */
  more?: { label: string; onClick: () => void };
  /** Something else for the top right, in place of `more`. */
  corner?: ReactNode;
  label?: string;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <div className={`screen page page-${tint}${className ? ` ${className}` : ''}`} style={style} aria-label={label}>
      <main className="screen-scroll">
        <div className="page-body">
          {back || more || corner ? (
            <div className="page-top">
              {back ? (
                <button type="button" className="pill" aria-label={back.label} onClick={back.onClick}>
                  <ArrowLeft size={26} strokeWidth={2.8} aria-hidden />
                  <span>{back.words ?? shortBackLabel(back.label)}</span>
                </button>
              ) : null}
              {more ? (
                <button type="button" className="pill pill-more" aria-label={more.label} onClick={more.onClick}>
                  <span>More</span>
                  <Ellipsis size={26} strokeWidth={2.8} aria-hidden />
                </button>
              ) : null}
              {corner}
            </div>
          ) : null}
          {children}
        </div>
      </main>
      {bar === undefined ? null : <MainBar current={bar} />}
      {below}
    </div>
  );
}

/** The page's one heading. Focus moves here when the page opens. */
export function Title({ children, className, headingRef }: { children: ReactNode; className?: string; headingRef?: Ref<HTMLHeadingElement> }) {
  return (
    <h1 className={className} tabIndex={-1} data-screen-heading ref={headingRef}>
      {children}
    </h1>
  );
}

/** `fill` is the page's main button, `line` the quieter one; `plain` is for getting about. */
export type Look = 'fill' | 'line' | 'plain' | 'call' | 'stop' | 'sun' | 'dark';

export function Big({
  look = 'fill',
  icon: Icon,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { look?: Look; icon?: IconType }) {
  return (
    <button type="button" className={`big big-${look}${className ? ` ${className}` : ''}`} {...rest}>
      {Icon ? <Icon size={30} strokeWidth={2.4} aria-hidden /> : null}
      <span>{children}</span>
    </button>
  );
}

/** Closes a page meant for showing to someone else. */
export function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <Big look="dark" icon={X} className="close" onClick={onClick}>
      Close
    </Big>
  );
}

/** Buttons held at the foot of the page. */
export function Foot({ children }: { children: ReactNode }) {
  return <div className="foot">{children}</div>;
}

/** What unlocking would show, on a page seen before it. */
export function LockNote({ children }: { children: ReactNode }) {
  return (
    <div className="lock-note">
      <Lock size={30} strokeWidth={2.4} aria-hidden />
      <p>{children}</p>
    </div>
  );
}

/** A page with nothing on it yet: what will be here, and who can add it. Words only: a button would lead the person to a PIN they don't have. */
export function Empty({ icon: Icon, title, children }: { icon: IconType; title: string; children: ReactNode }) {
  return (
    <section className="nothing">
      <Icon size={96} strokeWidth={1.8} aria-hidden />
      <h2>{title}</h2>
      <p>{children}</p>
    </section>
  );
}

/** A titled part of a "More" page. */
export function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="part">
      <h2>{title}</h2>
      {children}
    </section>
  );
}
