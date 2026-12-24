import { useEffect, useRef, type ButtonHTMLAttributes, type ComponentType, type MouseEvent, type ReactNode } from 'react';
import { Info, type LucideProps } from 'lucide-react';

type IconType = ComponentType<LucideProps>;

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

type Variant = 'primary' | 'secondary' | 'danger' | 'danger-line' | 'quiet';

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
