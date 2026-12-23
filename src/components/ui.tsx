import { useEffect, useRef, type ButtonHTMLAttributes, type ComponentType, type MouseEvent, type ReactNode } from 'react';
import { ArrowLeft, Info, type LucideProps } from 'lucide-react';

type IconType = ComponentType<LucideProps>;

/** Helper setup's and first-run pages. The person's own pages use Page in Page.tsx. */
export function Screen({
  children,
  top,
  footer,
  tone,
  className,
  label,
}: {
  children: ReactNode;
  top?: ReactNode;
  footer?: ReactNode;
  tone?: 'helper';
  className?: string;
  label?: string;
}) {
  return (
    <div className={['screen', tone ? `tone-${tone}` : '', className ?? ''].filter(Boolean).join(' ')} aria-label={label}>
      {top}
      <main className="screen-scroll">
        <div className="screen-body">{children}</div>
      </main>
      {footer ? <div className="screen-footer">{footer}</div> : null}
    </div>
  );
}

/** Returns to the top when the page shows something new without the address changing, e.g. the next photo. */
export function useTopOn(shown: unknown) {
  const last = useRef(shown);
  useEffect(() => {
    if (last.current === shown) return;
    last.current = shown;
    document.querySelector('.device-screen .screen-scroll')?.scrollTo?.({ top: 0 });
  }, [shown]);
}

/** "Back to Today" shows as "Today"; the full words stay as the button's name. */
export function shortBackLabel(label: string): string {
  if (!label.startsWith('Back to ')) return label;
  const rest = label.slice('Back to '.length);
  if (rest === 'the list') return 'Back';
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
  left,
  right,
}: {
  /** `short` overrides the shortened words shown on the button. */
  back?: { label: string; onClick: () => void; short?: string };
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
      {right ? <div className="topbar-right">{right}</div> : null}
    </header>
  );
}

export function Heading({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="heading">
      <h1 tabIndex={-1} data-screen-heading>
        {children}
      </h1>
      {sub ? <p className="heading-sub">{sub}</p> : null}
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
  onClick?: (e: MouseEvent<HTMLAnchorElement>) => void;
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

export function Stack({ children, gap = 'md' }: { children: ReactNode; gap?: 'sm' | 'md' }) {
  return <div className={`stack stack-${gap}`}>{children}</div>;
}
