const TAPPABLE = 'button, a[href], summary';
/** Anything shorter is an ordinary tap. */
const SLOW_MS = 400;
/** How long after a slow press the phone's own click could still arrive. */
const LATE_MS = 1000;

/**
 * Lets a slow, firm press count as a tap in the iPhone app. An iPhone takes one
 * for a long press and never presses the button, which can happen every time to
 * someone with a tremor. (Android and browsers already press it.) Sliding off
 * the button before letting go still cancels. Returns a function that undoes it.
 */
export function allowSlowPresses(doc: Document = document): () => void {
  let down: { el: HTMLElement; at: number } | null = null;
  let pressed: { el: HTMLElement; at: number } | null = null;

  const onDown = (e: PointerEvent) => {
    const el = (e.target as Element | null)?.closest?.<HTMLElement>(TAPPABLE);
    down = el && e.isPrimary && e.pointerType === 'touch' ? { el, at: e.timeStamp } : null;
  };
  const onUp = (e: PointerEvent) => {
    const press = down;
    down = null;
    if (!press || e.timeStamp - press.at < SLOW_MS || !press.el.isConnected) return;
    const r = press.el.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
    pressed = null;
    press.el.click();
    pressed = { el: press.el, at: e.timeStamp };
  };
  // Scrolling, or the phone taking over the touch.
  const onCancel = () => {
    down = null;
  };
  // The phone clicked it after all: once is enough.
  const onClick = (e: MouseEvent) => {
    if (!pressed) return;
    const { el, at } = pressed;
    pressed = null;
    if (e.timeStamp - at > LATE_MS || !(el === e.target || el.contains(e.target as Node))) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };

  doc.addEventListener('pointerdown', onDown, true);
  doc.addEventListener('pointerup', onUp, true);
  doc.addEventListener('pointercancel', onCancel, true);
  doc.addEventListener('click', onClick, true);
  return () => {
    doc.removeEventListener('pointerdown', onDown, true);
    doc.removeEventListener('pointerup', onUp, true);
    doc.removeEventListener('pointercancel', onCancel, true);
    doc.removeEventListener('click', onClick, true);
  };
}
