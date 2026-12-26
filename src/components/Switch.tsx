import { useId, type ReactNode } from 'react';

/** An accessible on/off switch, with what it's for beside it. Tapping the words works too. */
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
  const id = useId();
  const labelId = useId();
  const descId = useId();
  return (
    <div className={`switch-row${disabled ? ' is-disabled' : ''}`}>
      {lead}
      <label htmlFor={id} className="switch-text">
        <span id={labelId} className="switch-label">
          {label}
        </span>
        {description ? (
          <span id={descId} className="switch-desc">
            {description}
          </span>
        ) : null}
      </label>
      <button
        id={id}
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
