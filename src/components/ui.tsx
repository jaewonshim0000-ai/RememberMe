import type { ButtonHTMLAttributes, ComponentType, ReactNode } from 'react';
import { ArrowLeft, Info, LifeBuoy, type LucideProps } from 'lucide-react';
import { MusicCorner } from './MusicCorner';

type IconType = ComponentType<LucideProps>;

export type Tone =
  | 'plain'
  | 'home'
  | 'family'
  | 'you'
  | 'routine'
  | 'memories'
  | 'music'
  | 'chat'
  | 'game'
  | 'call'
  | 'helper';

export function Screen({
  children,
  top,
  footer,
  tone,
  band = true,
  fill = false,
  className,
  label,
}: {
  children: ReactNode;
  top?: ReactNode;
  footer?: ReactNode;
  tone?: Tone;
  /** A tinted band behind the top bar and heading. Only for section tones. */
  band?: boolean;
  /** Tints the whole screen with the tone colour instead of a band. */
  fill?: boolean;
  className?: string;
  label?: string;
}) {
  const t = tone ?? 'plain';
  const banded = band && !fill && t !== 'plain' && t !== 'helper' && t !== 'game';
  const cls = ['screen', `tone-${t}`, banded ? 'has-band' : '', fill ? 'is-fill' : '', className ?? ''].filter(Boolean).join(' ');
  return (
    <div className={cls} aria-label={label}>
      {top}
      <main className="screen-scroll">
        <div className="screen-body">{children}</div>
      </main>
      {footer ? <div className="screen-footer">{footer}</div> : null}
    </div>
  );
}

/** "Back to Today" shows as "Today"; the full words stay as the button's name. */
function shortBackLabel(label: string): string {
  if (!label.startsWith('Back to ')) return label;
  const rest = label.slice('Back to '.length);
  if (rest === 'help' || rest === 'the list') return 'Back';
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}

/** The app's mark: a house with a heart in it. */
export function BrandMark({ size = 26 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M3 10a2 2 0 0 1 .7-1.5l7-6a2 2 0 0 1 2.6 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <path d="M12 17.5s-3.5-2-3.5-4.2a1.8 1.8 0 0 1 3.5-.6 1.8 1.8 0 0 1 3.5.6c0 2.2-3.5 4.2-3.5 4.2z" />
    </svg>
  );
}

export function TopBar({
  back,
  getHelp,
  left,
  right,
}: {
  /** `short` overrides the shortened words shown on the button. */
  back?: { label: string; onClick: () => void; short?: string };
  getHelp?: () => void;
  /** Shown on the left when there is no back button, e.g. the app's name. */
  left?: ReactNode;
  right?: ReactNode;
}) {
  const shown = back ? (back.short ?? shortBackLabel(back.label)) : '';
  return (
    <header className="topbar">
      {back ? (
        <button type="button" className="btn-back" onClick={back.onClick} aria-label={shown !== back.label ? back.label : undefined}>
          <ArrowLeft size={26} strokeWidth={2.5} aria-hidden />
          <span>{shown}</span>
        </button>
      ) : (
        (left ?? <span />)
      )}
      <div className="topbar-right">
        {right}
        <MusicCorner />
        {getHelp ? (
          <button type="button" className="btn-gethelp-small" onClick={getHelp} aria-label="Get help">
            <LifeBuoy size={26} strokeWidth={2.5} aria-hidden />
            <span>Help</span>
          </button>
        ) : null}
      </div>
    </header>
  );
}

export function Heading({
  children,
  sub,
  icon: Icon,
  media,
}: {
  children: ReactNode;
  sub?: ReactNode;
  /** A round badge beside the title, in the screen's colour. */
  icon?: IconType;
  /** A picture beside the title (Today shows the person's photo). */
  media?: ReactNode;
}) {
  const side = media ?? (Icon ? (
    <span className="heading-icon" aria-hidden>
      <Icon size={30} strokeWidth={2.5} />
    </span>
  ) : null);
  return (
    <div className={`heading${side ? ' has-side' : ''}`}>
      {side}
      <div className="heading-text">
        <h1 tabIndex={-1} data-screen-heading>
          {children}
        </h1>
        {sub ? <p className="heading-sub">{sub}</p> : null}
      </div>
    </div>
  );
}

type Variant = 'primary' | 'secondary' | 'call' | 'danger' | 'quiet' | 'help';

export function Button({
  variant = 'secondary',
  size = 'lg',
  icon: Icon,
  iconEnd = false,
  children,
  className,
  block = true,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: 'xl' | 'lg' | 'md';
  icon?: IconType;
  /** Puts the icon after the words, e.g. "Next step →". */
  iconEnd?: boolean;
  block?: boolean;
}) {
  const icon = Icon ? <Icon size={size === 'md' ? 22 : 28} strokeWidth={2.5} aria-hidden /> : null;
  return (
    <button
      type="button"
      className={`btn btn-${variant} btn-${size}${block ? ' btn-block' : ''}${className ? ` ${className}` : ''}`}
      {...rest}
    >
      {iconEnd ? null : icon}
      <span>{children}</span>
      {iconEnd ? icon : null}
    </button>
  );
}

/** A link styled as a button, for actions that hand off to another app. */
export function LinkButton({
  href,
  variant = 'secondary',
  icon: Icon,
  children,
  onClick,
  newTab = false,
}: {
  href: string;
  variant?: Variant;
  icon?: IconType;
  children: ReactNode;
  onClick?: () => void;
  newTab?: boolean;
}) {
  return (
    <a
      href={href}
      className={`btn btn-${variant} btn-xl btn-block`}
      onClick={onClick}
      {...(newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
    >
      {Icon ? <Icon size={28} strokeWidth={2.5} aria-hidden /> : null}
      <span>{children}</span>
    </a>
  );
}

export function Notice({
  children,
  tone = 'info',
  icon: Icon = Info,
}: {
  children: ReactNode;
  tone?: 'info' | 'private' | 'warn' | 'ok';
  icon?: IconType;
}) {
  return (
    <div className={`notice notice-${tone}`}>
      <Icon size={22} strokeWidth={2.5} aria-hidden />
      <div>{children}</div>
    </div>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={`card${className ? ` ${className}` : ''}`}>{children}</section>;
}

export function Stack({ children, gap = 'md' }: { children: ReactNode; gap?: 'sm' | 'md' | 'lg' }) {
  return <div className={`stack stack-${gap}`}>{children}</div>;
}
