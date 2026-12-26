import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Check, ChevronRight, Eye, House, Images, Settings2, Trash2, type LucideIcon } from 'lucide-react';
import { useNav } from '../../app/nav';
import { ConfirmDialog, Modal } from '../../components/Modal';
import { Big, Page, Title } from '../../components/Page';
import { Photo } from '../../components/Photo';
import { Button, Notice } from '../../components/ui';
import { buildLockedPreview } from '../../lib/preview';
import { useStore } from '../../lib/store';
import type { AppData, PhotoRef } from '../../lib/types';
import { whoIs, type Who } from '../../lib/who';
import { LockedExperience, type LockedScreenId } from '../locked/LockedViews';

/** The words for the person this phone is for. */
export function useWho(): Who {
  const { data } = useStore();
  return whoIs(data.profile);
}

/** A form draft compared against what it started from. */
export function useDraft<T>(initial: () => T) {
  const [base] = useState<T>(initial);
  const [draft, setDraft] = useState<T>(base);
  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(base), [draft, base]);
  return { draft, setDraft, dirty };
}

/** For pages where each change saves by itself. */
export function useSaver() {
  const { save } = useStore();
  const [problem, setProblem] = useState<string | null>(null);
  const run = async (changes: Parameters<typeof save>[0]): Promise<boolean> => {
    try {
      await save(changes);
      setProblem(null);
      return true;
    } catch {
      setProblem('That couldn’t be saved. Please try again.');
      return false;
    }
  };
  return { problem, setProblem, run };
}

/* ---------- Pages ---------- */

export type Tab = 'overview' | 'pages' | 'settings';

const TABS: ReadonlyArray<{ id: Tab; label: string; path: string; Icon: LucideIcon }> = [
  { id: 'overview', label: 'Overview', path: '/setup', Icon: House },
  { id: 'pages', label: 'Pages', path: '/setup/pages', Icon: Images },
  { id: 'settings', label: 'Settings', path: '/setup/settings', Icon: Settings2 },
];

function HelperBar({ current }: { current: Tab }) {
  const { navigate } = useNav();
  return (
    <nav className="helper-bar" aria-label="Helper">
      {TABS.map(({ id, label, path, Icon }) => (
        <button key={id} type="button" aria-current={id === current ? 'page' : undefined} onClick={() => navigate(path)}>
          <Icon size={26} strokeWidth={2.4} aria-hidden />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}

export interface Back {
  /** Where it leads, e.g. "Settings". */
  words: string;
  path: string;
}

interface HelperPageProps {
  title: string;
  /** Titles are smaller when they are a whole question, and larger on Settings itself. */
  look?: 'question' | 'big';
  sub?: ReactNode;
  back?: Back;
  /** The part of the bar at the bottom this page belongs to. */
  tab?: Tab;
  /** What went wrong with the last change, if anything did. */
  problem?: string | null;
  /** The top right. */
  corner?: ReactNode;
  /** In place of the title. */
  top?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** One of the helper's pages. EditPage is the one with something to fill in and save. */
export function HelperPage({ back, tab, onBack, below, ...rest }: HelperPageProps & { onBack?: (path: string) => void; below?: ReactNode }) {
  const { navigate } = useNav();
  // "Back to Peggy" says it all already.
  const label = back && (back.words.startsWith('Back') ? back.words : `Back to ${back.words}`);
  return (
    <Page
      tint="helper"
      className={rest.className}
      label={rest.title}
      back={back && label ? { label, words: back.words, onClick: () => (onBack ?? navigate)(back.path) } : undefined}
      corner={rest.corner}
      below={tab ? <HelperBar current={tab} /> : below}
    >
      {rest.top ?? <HelperTop {...rest} />}
      {rest.children}
    </Page>
  );
}

/** Said on the page the helper comes back to after Save. */
export function SavedLine() {
  const { flash } = useNav();
  return flash === 'saved' ? (
    <p className="h-saved" role="status">
      <Check size={24} strokeWidth={3} aria-hidden /> Saved
    </p>
  ) : null;
}

function HelperTop({ title, look, sub, problem }: Pick<HelperPageProps, 'title' | 'look' | 'sub' | 'problem'>) {
  return (
    <>
      <Title className={look ? `is-${look}` : undefined}>{title}</Title>
      {sub ? <p className="h-sub">{sub}</p> : null}
      <SavedLine />
      {problem ? (
        <div role="alert">
          <Notice tone="warn">{problem}</Notice>
        </div>
      ) : null}
    </>
  );
}

/** Says why there's no Save button, at the foot of a page of switches. */
export function SavesItself() {
  return (
    <p className="h-auto-saved">
      <Check size={24} strokeWidth={3} aria-hidden /> Changes save by themselves.
    </p>
  );
}

/** A page to fill in. Saving goes back to the page it came from; leaving any other way asks first. */
export function EditPage({
  dirty,
  isNew = false,
  missing,
  saveLabel = 'Save',
  onSave,
  back,
  children,
  ...rest
}: Omit<HelperPageProps, 'tab' | 'problem' | 'back'> & {
  back: Back;
  dirty: boolean;
  /** Something being added saves even as it is, such as a suggestion nobody changed. */
  isNew?: boolean;
  /** What still has to be filled in, said when Save is tapped too soon. */
  missing?: string | null;
  saveLabel?: string;
  onSave: () => Promise<void>;
}) {
  const { navigate, guardLeaving } = useNav();
  const [leaving, setLeaving] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [asked, setAsked] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!dirty) return;
    guardLeaving(setLeaving);
    return () => guardLeaving(null);
  }, [dirty, guardLeaving]);

  const save = async () => {
    setAsked(true);
    if (missing) return;
    if (!dirty && !isNew) return navigate(back.path);
    setSaving(true);
    setFailed(false);
    try {
      await onSave();
      navigate(back.path, { flash: 'saved' });
    } catch {
      setFailed(true);
      setSaving(false);
    }
  };
  const problem = failed ? 'That couldn’t be saved. Please try again.' : asked ? missing : null;

  return (
    <HelperPage
      {...rest}
      back={back}
      onBack={(path) => (dirty ? setLeaving(path) : navigate(path))}
      below={
        <div className="h-foot">
          {problem ? (
            <p className="field-error" role="alert">
              {problem}
            </p>
          ) : null}
          <Big disabled={saving} onClick={() => void save()}>
            {saving ? 'Saving…' : saveLabel}
          </Big>
        </div>
      }
    >
      {children}
      {leaving ? (
        <ConfirmDialog
          title="Leave without saving?"
          body={<p>Your changes on this page will be lost.</p>}
          confirmLabel="Leave without saving"
          cancelLabel="Stay here"
          danger
          onConfirm={() => navigate(leaving)}
          onCancel={() => setLeaving(null)}
        />
      ) : null}
    </HelperPage>
  );
}

/* ---------- Things on a page ---------- */

export type Shade = 'blue' | 'green' | 'orange' | 'yellow' | 'purple' | 'pink' | 'indigo';

/** A photo, or an icon on its colour when there isn't one. */
export function Lead({ photo, icon: Icon, shade = 'blue', letter }: { photo?: PhotoRef | null; icon?: LucideIcon; shade?: Shade; letter?: string }) {
  if (photo) return <Photo photo={{ id: photo.id, alt: '' }} className="h-lead" />;
  return (
    <span className={`h-lead h-${shade}`} aria-hidden>
      {Icon ? <Icon size={28} strokeWidth={2.4} /> : letter}
    </span>
  );
}

/** Opens another page or a dialog, saying how things are there now. */
export function Row({
  lead,
  name,
  sub,
  warn = false,
  path,
  onClick,
}: {
  lead: ReactNode;
  name: string;
  sub: string;
  warn?: boolean;
  path?: string;
  onClick?: () => void;
}) {
  const { navigate } = useNav();
  return (
    <button type="button" className="h-row" data-path={path} onClick={onClick ?? (() => navigate(path ?? '/setup'))}>
      {lead}
      <span className="h-words">
        <b>{name}</b>
        <span className={warn ? 'is-warn' : undefined}>{sub}</span>
      </span>
      <ChevronRight size={26} strokeWidth={2.4} aria-hidden />
    </button>
  );
}

export interface Thing {
  id: string;
  lead: ReactNode;
  name: string;
  sub: string;
  /** Something is missing, so `sub` stands out. */
  warn?: boolean;
  path: string;
}

/** What's on one of the person's pages, each with its Change button. With `onMove`, they can also be put in order. */
export function ThingList({ things, onMove }: { things: Thing[]; onMove?: (index: number, delta: number) => void }) {
  const { navigate } = useNav();
  const [ordering, setOrdering] = useState(false);
  if (!things.length) return null;
  return (
    <>
      <ul className="h-list">
        {things.map((t, i) => (
          <li key={t.id} className="h-thing">
            {t.lead}
            <span className="h-words">
              <b>{t.name}</b>
              {t.sub ? <span className={t.warn ? 'is-warn' : undefined}>{t.sub}</span> : null}
            </span>
            {ordering && onMove ? (
              <span className="h-order">
                <button type="button" className="icon-btn" aria-label={`Move ${t.name} up`} disabled={i === 0} onClick={() => onMove(i, -1)}>
                  <ArrowUp size={22} strokeWidth={2.5} aria-hidden />
                </button>
                <button type="button" className="icon-btn" aria-label={`Move ${t.name} down`} disabled={i === things.length - 1} onClick={() => onMove(i, 1)}>
                  <ArrowDown size={22} strokeWidth={2.5} aria-hidden />
                </button>
              </span>
            ) : (
              <button type="button" className="h-change" aria-label={`Change ${t.name}`} onClick={() => navigate(t.path)}>
                Change
              </button>
            )}
          </li>
        ))}
      </ul>
      {onMove && things.length > 1 ? (
        <button type="button" className="h-link" onClick={() => setOrdering(!ordering)}>
          {ordering ? 'Done' : 'Change the order'}
        </button>
      ) : null}
    </>
  );
}

/** Moves one of a list of things, for `onMove`. */
export function moved<T>(list: readonly T[], index: number, delta: number): T[] {
  const next = [...list];
  const target = index + delta;
  if (target < 0 || target >= next.length) return next;
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** A page with nothing on it yet: what it's for, and an easy one to begin with. The button that adds one goes straight after it. */
export function NothingYet({ icon, shade, children }: { icon: LucideIcon; shade: Shade; children: ReactNode }) {
  return (
    <div className="h-nothing">
      <Lead icon={icon} shade={shade} />
      <p>{children}</p>
    </div>
  );
}

export interface Option {
  id: string;
  label: string;
  sub?: string;
  disabled?: boolean;
}

/** One choice out of a few, each in its own box. */
export function Choices({ label, options, chosen, onChoose }: { label: string; options: Option[]; chosen: string | null; onChoose: (id: string) => void }) {
  return (
    <div className="h-choices" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={o.id === chosen} disabled={o.disabled} onClick={() => onChoose(o.id)}>
          <span className="h-radio" aria-hidden />
          <span className="h-words">
            <b>{o.label}</b>
            {o.sub ? <span>{o.sub}</span> : null}
          </span>
        </button>
      ))}
    </div>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="section-title">{children}</h2>;
}

/** Less-used things, folded away under one line. */
export function More({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) {
  const [first] = useState(open);
  return (
    <details className="fold h-more" open={first}>
      <summary>{title}</summary>
      <div className="edit-fold-body">{children}</div>
    </details>
  );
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
  /** A small photo or number on the left. */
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
        <span className="h-words">
          <b className="edit-fold-title">{title}</b>
          {sub ? <span>{sub}</span> : null}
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

/** The button that takes away the whole thing being edited, once the helper says yes. */
export function RemoveButton({ what, body, onRemove, back }: { what: string; body: ReactNode; onRemove: () => Promise<void>; back: string }) {
  const { navigate } = useNav();
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <>
      <Button variant="danger-line" icon={Trash2} onClick={() => setAsking(true)}>
        Remove {what}
      </Button>
      {failed ? (
        <p className="field-error" role="alert">
          That couldn’t be removed. Please try again.
        </p>
      ) : null}
      {asking ? (
        <ConfirmDialog
          title={`Remove ${what}?`}
          body={<p>{body}</p>}
          confirmLabel="Remove"
          danger
          onCancel={() => setAsking(false)}
          onConfirm={async () => {
            setAsking(false);
            try {
              await onRemove();
              navigate(back, { replace: true });
            } catch {
              setFailed(true);
            }
          }}
        />
      ) : null}
    </>
  );
}

/**
 * Shows exactly what the locked help screen would show, built with the same
 * function and the same components as the real locked view.
 */
export function LockedPreviewModal({ source, onClose }: { source: AppData; onClose: () => void }) {
  const preview = useMemo(() => buildLockedPreview(source), [source]);
  const [screen, setScreen] = useState<LockedScreenId>('help');
  const who = whoIs(source.profile);
  const { guardLeaving } = useNav();
  // The phone's own Back closes this too, instead of leaving the page under it.
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    guardLeaving(() => close.current());
    return () => guardLeaving(null);
  }, [guardLeaving]);
  return (
    <Modal title={`What ${who.name} sees`} onClose={onClose} full hideTitle>
      <div className="preview-banner">
        <Eye size={22} strokeWidth={2.5} aria-hidden />
        <span>
          What {who.name} sees without {who.their} numbers
        </span>
      </div>
      <div className="preview-frame">
        <LockedExperience preview={preview} screen={screen} go={setScreen} previewMode />
      </div>
      <div className="preview-foot">
        <Big icon={ArrowLeft} onClick={onClose} data-autofocus>
          Back to setting up
        </Big>
      </div>
    </Modal>
  );
}
