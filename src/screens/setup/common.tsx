import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Check, Eye, Save, Trash2, X } from 'lucide-react';
import { useNav } from '../../app/nav';
import { ConfirmDialog, Modal } from '../../components/Modal';
import { Button, Heading, Screen, TopBar } from '../../components/ui';
import { buildLockedPreview } from '../../lib/preview';
import { useStore } from '../../lib/store';
import type { AppData } from '../../lib/types';
import { LockedExperience, type LockedScreenId } from '../locked/LockedViews';

/** A form draft compared against the last saved snapshot. */
export function useDraft<T>(initial: () => T) {
  const [base, setBase] = useState<T>(initial);
  const [draft, setDraft] = useState<T>(base);
  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(base), [draft, base]);
  const markSaved = (value: T) => {
    setBase(value);
    setDraft(value);
  };
  return { draft, setDraft, dirty, markSaved };
}

/**
 * Shows exactly what the locked help screen would show, built with the same
 * function and the same components as the real locked view.
 */
export function LockedPreviewModal({ source, onClose }: { source: AppData; onClose: () => void }) {
  const preview = useMemo(() => buildLockedPreview(source), [source]);
  const [screen, setScreen] = useState<LockedScreenId>('help');
  return (
    <Modal title="Preview of the locked screen" onClose={onClose} full hideTitle>
      <div className="preview-banner">
        <Eye size={22} strokeWidth={2.5} aria-hidden />
        <span>Preview: what shows before unlock</span>
        <button type="button" className="preview-close" onClick={onClose} data-autofocus>
          <X size={20} strokeWidth={2.5} aria-hidden />
          <span>Close</span>
        </button>
      </div>
      <div className="preview-frame">
        <LockedExperience preview={preview} screen={screen} go={setScreen} previewMode />
      </div>
    </Modal>
  );
}

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export function SetupPage({
  title,
  sub,
  dirty = false,
  backPath = '/setup',
  backLabel = 'Back to Helper setup',
  backShort,
  onSave,
  previewSource,
  children,
  extraFooter,
}: {
  title: string;
  sub?: ReactNode;
  dirty?: boolean;
  backPath?: string;
  backLabel?: string;
  /** Words on the back button, when the shortened label won't do. */
  backShort?: string;
  /** When given, the page shows a Save button. Throwing shows an error. */
  onSave?: () => Promise<void>;
  /** When given, the page offers "Preview locked view" using this data. */
  previewSource?: AppData;
  children: ReactNode;
  extraFooter?: ReactNode;
}) {
  const { navigate, guardLeaving } = useNav();
  const { data } = useStore();
  const [leaving, setLeaving] = useState<string | null>(null);
  const [status, setStatus] = useState<SaveStatus>('idle');
  const [previewing, setPreviewing] = useState(false);

  useEffect(() => {
    if (dirty && status === 'saved') setStatus('idle');
  }, [dirty, status]);

  useEffect(() => {
    if (!dirty) return;
    guardLeaving(setLeaving);
    return () => guardLeaving(null);
  }, [dirty, guardLeaving]);

  const leave = (path: string) => (dirty ? setLeaving(path) : navigate(path));

  const doSave = async () => {
    if (!onSave) return;
    setStatus('saving');
    try {
      await onSave();
      setStatus('saved');
    } catch {
      setStatus('error');
    }
  };

  const showFooter = !!onSave || !!previewSource || !!extraFooter;

  return (
    <Screen
      tone="helper"
      top={
        <TopBar
          back={{ label: backLabel, short: backShort, onClick: () => leave(backPath) }}
          right={data.setup.mode === 'sample' ? <span className="sample-pill">Sample</span> : undefined}
        />
      }
      footer={
        showFooter ? (
          <div className="save-bar">
            <p className={`save-status save-${status}`} role="status">
              {status === 'saved' ? (
                <>
                  <Check size={20} strokeWidth={3} aria-hidden /> Saved
                </>
              ) : status === 'error' ? (
                "Couldn't save. Please try again."
              ) : dirty ? (
                'You have changes that are not saved yet.'
              ) : (
                ''
              )}
            </p>
            <div className="save-bar-buttons">
              {previewSource ? (
                <Button size="md" icon={Eye} aria-label="Preview locked view" onClick={() => setPreviewing(true)} block={false}>
                  Preview
                </Button>
              ) : null}
              {onSave ? (
                <Button
                  variant="primary"
                  size="md"
                  icon={Save}
                  onClick={doSave}
                  disabled={!dirty || status === 'saving'}
                  block={false}
                >
                  {status === 'saving' ? 'Saving…' : 'Save changes'}
                </Button>
              ) : null}
            </div>
            {extraFooter}
          </div>
        ) : undefined
      }
    >
      <Heading sub={sub}>{title}</Heading>
      <div className="setup-body">{children}</div>
      {leaving ? (
        <ConfirmDialog
          title="Leave without saving?"
          body={<p>Your changes on this page will be lost.</p>}
          confirmLabel="Leave without saving"
          cancelLabel="Stay here"
          danger
          onConfirm={() => {
            const path = leaving;
            setLeaving(null);
            navigate(path);
          }}
          onCancel={() => setLeaving(null)}
        />
      ) : null}
      {previewing && previewSource ? <LockedPreviewModal source={previewSource} onClose={() => setPreviewing(false)} /> : null}
    </Screen>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="section-title">{children}</h2>;
}

/** One of several things to edit on a page. Folded, it says what it is, so a long page stays short. */
export function EditFold({
  lead,
  title,
  sub,
  startOpen = false,
  open,
  onToggle,
  children,
}: {
  /** A small photo, number or time on the left. */
  lead?: ReactNode;
  title: string;
  sub?: ReactNode;
  /** Something just added opens ready to fill in. */
  startOpen?: boolean;
  /** Set these two when the page decides which one is open. */
  open?: boolean;
  onToggle?: (open: boolean) => void;
  children: ReactNode;
}) {
  const [first] = useState(startOpen);
  return (
    <details className="fold edit-fold" open={open ?? first} onToggle={onToggle ? (e) => onToggle(e.currentTarget.open) : undefined}>
      <summary>
        {lead}
        <span className="list-button-text">
          <span className="edit-fold-title">{title}</span>
          {sub ? <span className="list-button-sub">{sub}</span> : null}
        </span>
      </summary>
      <div className="edit-fold-body">{children}</div>
    </details>
  );
}

/** Moves one of several things up or down, or takes it away. */
export function MoveTools({
  what,
  index,
  count,
  onMove,
  onRemove,
}: {
  /** e.g. "step 2", for "Move step 2 up". */
  what: string;
  index: number;
  count: number;
  onMove: (delta: number) => void;
  onRemove: () => void;
}) {
  return (
    <div className="move-tools">
      <Button size="md" block={false} icon={ArrowUp} aria-label={`Move ${what} up`} disabled={index === 0} onClick={() => onMove(-1)}>
        Up
      </Button>
      <Button size="md" block={false} icon={ArrowDown} aria-label={`Move ${what} down`} disabled={index === count - 1} onClick={() => onMove(1)}>
        Down
      </Button>
      <Button size="md" block={false} variant="quiet" icon={Trash2} aria-label={`Remove ${what}`} onClick={onRemove}>
        Remove
      </Button>
    </div>
  );
}

/** A photo or a song in its list: tap it to change it, or move it up and down. */
export function OrderRow({
  thumb,
  name,
  sub,
  index,
  count,
  onMove,
  onEdit,
}: {
  thumb: ReactNode;
  name: string;
  sub?: string;
  index: number;
  count: number;
  onMove: (delta: number) => void;
  onEdit: () => void;
}) {
  return (
    <li className="order-row">
      <button type="button" className="order-row-open" aria-label={[`Edit ${name}`, sub].filter(Boolean).join(', ')} onClick={onEdit}>
        {thumb}
        <span className="list-button-text">
          <span className="edit-fold-title">{name}</span>
          {sub ? <span className="list-button-sub">{sub}</span> : null}
        </span>
      </button>
      <span className="order-row-tools">
        <button type="button" className="icon-btn" aria-label={`Move ${name} up`} disabled={index === 0} onClick={() => onMove(-1)}>
          <ArrowUp size={22} strokeWidth={2.5} aria-hidden />
        </button>
        <button type="button" className="icon-btn" aria-label={`Move ${name} down`} disabled={index === count - 1} onClick={() => onMove(1)}>
          <ArrowDown size={22} strokeWidth={2.5} aria-hidden />
        </button>
      </span>
    </li>
  );
}
