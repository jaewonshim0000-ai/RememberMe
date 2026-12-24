import { useId, type ReactNode } from 'react';

/** An accessible on/off switch, with what it's for beside it. */
export function Switch({
  checked,
  onChange,
  lead,
  label,
  description,
  disabled = false,
  accessibleName,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  /** A small picture on the left. */
  lead?: ReactNode;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  /** Overrides the visible label for screen readers, e.g. to say which field it controls. */
  accessibleName?: string;
}) {
  const labelId = useId();
  const descId = useId();
  return (
    <div className={`switch-row${disabled ? ' is-disabled' : ''}`}>
      {lead}
      <div className="switch-text">
        <span id={labelId} className="switch-label">
          {label}
        </span>
        {description ? (
          <span id={descId} className="switch-desc">
            {description}
          </span>
        ) : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={accessibleName}
        aria-labelledby={accessibleName ? undefined : labelId}
        aria-describedby={description ? descId : undefined}
        className={`switch${checked ? ' is-on' : ''}`}
        onClick={() => onChange(!checked)}
        disabled={disabled}
      >
        <span className="switch-thumb" aria-hidden />
      </button>
    </div>
  );
}
