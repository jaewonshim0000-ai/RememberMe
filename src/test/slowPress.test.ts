import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { allowSlowPresses } from '../lib/slowPress';

let undo: () => void;
let button: HTMLButtonElement;
const clicked = vi.fn();

beforeEach(() => {
  undo = allowSlowPresses();
  document.body.innerHTML = '<button><span>I need help</span></button><p>Words</p>';
  button = document.querySelector('button')!;
  button.getBoundingClientRect = () => ({ left: 0, top: 0, right: 200, bottom: 60 }) as DOMRect;
  button.addEventListener('click', clicked);
  clicked.mockClear();
});
afterEach(() => {
  undo();
});

/** Fires an event at a set time, as a finger would. */
function fire(type: string, at: number, x = 100, y = 30, target: Element = button.firstElementChild!) {
  // jsdom has no pointer events, so these are mouse ones with the finger's details added.
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });
  Object.defineProperties(e, { timeStamp: { value: at }, isPrimary: { value: true }, pointerType: { value: 'touch' } });
  target.dispatchEvent(e);
}

it('presses the button when a slow press ends on it', () => {
  fire('pointerdown', 0);
  fire('pointerup', 1500);
  expect(clicked).toHaveBeenCalledTimes(1);
});

it('presses only once if the phone clicks too, and leaves the next tap alone', () => {
  fire('pointerdown', 0);
  fire('pointerup', 600);
  fire('click', 650);
  expect(clicked).toHaveBeenCalledTimes(1);
  fire('click', 900);
  expect(clicked).toHaveBeenCalledTimes(2);
});

it('leaves a quick tap to the phone', () => {
  fire('pointerdown', 0);
  fire('pointerup', 100);
  expect(clicked).not.toHaveBeenCalled();
  fire('click', 110);
  expect(clicked).toHaveBeenCalledTimes(1);
});

it('does nothing after sliding off, scrolling, or pressing something else', () => {
  fire('pointerdown', 0);
  fire('pointerup', 900, 100, 200);
  fire('pointerdown', 1000);
  fire('pointercancel', 1400);
  fire('pointerup', 2000);
  fire('pointerdown', 3000, 100, 30, document.querySelector('p')!);
  fire('pointerup', 4000);
  button.disabled = true;
  fire('pointerdown', 5000);
  fire('pointerup', 6000);
  expect(clicked).not.toHaveBeenCalled();
});
