import { Capacitor } from '@capacitor/core';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { encodeBackup } from '../lib/backup';
import { MemoryBackend } from '../lib/db';
import { DEFAULT_HELP_MESSAGE } from '../lib/preview';
import { collectBackup, loadAppData, seedSample, type DemoMediaLoader } from '../lib/repo';
import { DEMO_MEDIA, SAMPLE_PIN } from '../lib/seed';
import type { MediaRecord } from '../lib/types';

// The Android lock-screen plugin. By default it behaves like a browser (not available).
const lockHelp = vi.hoisted(() => ({
  available: false,
  overLock: false,
  grant: true,
  setLockHelp: vi.fn(),
  requestUnlock: vi.fn(),
}));
vi.mock('../lib/lockHelp', () => ({
  lockHelpAvailable: () => lockHelp.available,
  isOverLock: () => Promise.resolve(lockHelp.overLock),
  setLockHelp: (enabled: boolean) => {
    lockHelp.setLockHelp(enabled);
    return Promise.resolve(enabled && lockHelp.grant);
  },
  requestUnlock: () => {
    lockHelp.requestUnlock();
    return Promise.resolve();
  },
  // Help after wrong phone PINs has its own tests (phoneLockWatch.test.tsx).
  phoneLockWatch: () => Promise.resolve(null),
  startPhoneLockWatch: () => Promise.resolve(),
  stopPhoneLockWatch: () => Promise.resolve(),
  openFullScreenSettings: () => Promise.resolve(),
}));

const loader: DemoMediaLoader = async (backend) => {
  const ids = new Set<string>();
  for (const [id, { mime }] of Object.entries(DEMO_MEDIA)) {
    await backend.putMedia({ id, blob: new Blob(['x'], { type: mime }), mime, createdAt: 0 });
    ids.add(id);
  }
  return ids;
};

async function renderApp() {
  const user = userEvent.setup();
  const backend = new MemoryBackend();
  await seedSample(backend, loader);
  render(<App backend={backend} loader={loader} />);
  await screen.findByRole('heading', { name: 'Hello, Peggy' });
  return { user, backend };
}

/** Today's heading is the day, or words for the night. */
const TODAY = /^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day$|^It's time to rest/;
const greeting = (name: string) => new RegExp(`(Good (morning|afternoon|evening)|It's time to rest), ${name}`);

/** Lock and Helper setup are both at the foot of You. */
async function lockNow(user: ReturnType<typeof userEvent.setup>) {
  goToHash('/you');
  await user.click(await screen.findByRole('button', { name: 'Lock' }));
}
async function openHelper(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole('button', { name: /^Help/ });
  goToHash('/you');
  await user.click(await screen.findByRole('button', { name: 'For my helper' }));
}

async function enterPin(user: ReturnType<typeof userEvent.setup>, digits: string) {
  for (const d of digits) {
    await user.click(screen.getByRole('button', { name: d }));
  }
  // The PIN is checked against a hash, which takes a moment.
  await waitFor(() => expect(screen.queryByText(/Checking/)).not.toBeInTheDocument());
}

/** The helper PIN pad has its own Open button. */
async function openGate(user: ReturnType<typeof userEvent.setup>, pin = HELPER_PIN) {
  await enterPin(user, pin);
  await user.click(screen.getByRole('button', { name: 'Open' }));
  await waitFor(() => expect(screen.queryByText(/Checking/)).not.toBeInTheDocument());
}

function goToHash(path: string) {
  act(() => {
    window.history.pushState(null, '', `#${path}`);
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
}

async function renderFresh(backend: MemoryBackend = new MemoryBackend()) {
  const user = userEvent.setup();
  render(<App backend={backend} loader={loader} />);
  await screen.findByRole('heading', { name: 'RememberMe' });
  return { user, backend };
}

const HELPER_PIN = '246810';

/** Runs the first-run wizard: helper PIN, name, their PIN (or none), skip home and contact. */
async function quickSetup(
  user: ReturnType<typeof userEvent.setup>,
  { pin = '1357', name = 'Ada' }: { pin?: string | null; name?: string } = {},
) {
  await user.click(screen.getByRole('button', { name: 'Set up for someone' }));
  await screen.findByRole('heading', { name: 'First, choose your helper PIN' });
  await enterPin(user, HELPER_PIN);
  await enterPin(user, HELPER_PIN);
  await user.type(await screen.findByLabelText('The name they like to be called'), name);
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByRole('heading', { name: `Choose ${name}’s 4 numbers` });
  if (pin) {
    await enterPin(user, pin);
    await enterPin(user, pin);
  } else {
    await user.click(screen.getByRole('button', { name: 'Open without numbers' }));
  }
  await screen.findByRole('heading', { name: `Where does ${name} live?` });
  await user.click(screen.getByRole('button', { name: 'Skip for now' }));
  await screen.findByRole('heading', { name: `Who should ${name} call if they need help?` });
  await user.click(screen.getByRole('button', { name: pin ? 'Skip for now' : 'Skip and finish' }));
  if (pin) {
    await screen.findByRole('heading', { name: 'What shows without their numbers?' });
    await user.click(screen.getByRole('button', { name: 'Finish' }));
  }
  await screen.findByRole('heading', { name: `${name}’s phone is ready` });
  await user.click(screen.getByRole('button', { name: `Give the phone to ${name}` }));
  await screen.findByRole('heading', { name: TODAY });
  expect(screen.getByText(greeting(name))).toBeInTheDocument();
}

async function unlockToSetup() {
  const ctx = await renderApp();
  await ctx.user.click(screen.getByRole('button', { name: 'Sample family · PIN 2580' }));
  await openHelper(ctx.user);
  return ctx;
}

function setVisibility(state: 'hidden' | 'visible') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

describe('simulated lock screen', () => {
  it('offers the sample PIN in sample mode, with no demo banner', async () => {
    await renderApp();
    expect(screen.queryByText('Demo phone lock screen')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sample family · PIN 2580' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'I need help' })).toBeInTheDocument();
  });

  it('three wrong PINs keep the keypad; the fourth opens help', async () => {
    const { user } = await renderApp();
    for (let i = 1; i <= 3; i++) {
      await enterPin(user, '1111');
      expect(screen.getByRole('heading', { name: /^Hello(?:, Peggy)?$/ })).toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('Those numbers were not right');
      expect(screen.getByRole('img', { name: '0 of 4 numbers typed' })).toBeInTheDocument();
    }
    await enterPin(user, '1111');
    expect(await screen.findByRole('heading', { name: /^Need a hand/ })).toBeInTheDocument();
    expect(screen.getByText(/Having trouble with your numbers/)).toBeInTheDocument();
    for (const name of [/^Home/, /^Family/, /^You/, /^My day/]) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
  });

  it('keeps the count after automatic help and does not reopen it', async () => {
    const { user } = await renderApp();
    for (let i = 0; i < 4; i++) await enterPin(user, '9999');
    await screen.findByRole('heading', { name: /^Need a hand/ });
    await user.click(screen.getByRole('button', { name: 'Try my numbers again' }));
    expect(screen.getByRole('heading', { name: /^Hello(?:, Peggy)?$/ })).toBeInTheDocument();
    await enterPin(user, '9999');
    expect(screen.getByRole('heading', { name: /^Hello(?:, Peggy)?$/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'I need help' })).toBeInTheDocument();
  });

  it('backspace, incomplete entries and opening help do not count', async () => {
    const { user } = await renderApp();
    await enterPin(user, '12');
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('img', { name: '1 of 4 numbers typed' })).toBeInTheDocument();
    act(() => {
      (document.activeElement as HTMLElement | null)?.blur();
    });
    await user.keyboard('{Enter}');
    expect(screen.getByRole('img', { name: '1 of 4 numbers typed' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Enter all 4 numbers');
    await user.click(screen.getByRole('button', { name: 'I need help' }));
    expect(screen.getByRole('heading', { name: /^Need a hand/ })).toBeInTheDocument();
    expect(screen.queryByText(/Having trouble with your numbers/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try my numbers again' }));
    for (let i = 0; i < 3; i++) await enterPin(user, '1111');
    expect(screen.getByRole('heading', { name: /^Hello(?:, Peggy)?$/ })).toBeInTheDocument();
    await enterPin(user, '1111');
    expect(await screen.findByRole('heading', { name: /^Need a hand/ })).toBeInTheDocument();
  });

  it('accepts digits from a physical keyboard', async () => {
    const { user } = await renderApp();
    await user.keyboard('123');
    expect(screen.getByRole('img', { name: '3 of 4 numbers typed' })).toBeInTheDocument();
    await user.keyboard('4');
    await waitFor(() => expect(screen.queryByText(/Checking/)).not.toBeInTheDocument());
    expect(screen.getByRole('status')).toHaveTextContent('Those numbers were not right');
  });

  it('a correct PIN resets the count and opens the daily companion', async () => {
    const { user } = await renderApp();
    await enterPin(user, '1111');
    await enterPin(user, '2222');
    await enterPin(user, SAMPLE_PIN);
    expect(await screen.findByRole('heading', { name: TODAY })).toBeInTheDocument();
    expect(screen.getByText(greeting('Peggy'))).toBeInTheDocument();
    await lockNow(user);
    for (let i = 0; i < 3; i++) await enterPin(user, '1111');
    expect(screen.getByRole('heading', { name: /^Hello(?:, Peggy)?$/ })).toBeInTheDocument();
  });
});

describe('locked help views', () => {
  it('Family shows the approved contact and a demo call that never dials', async () => {
    const { user } = await renderApp();
    await user.click(screen.getByRole('button', { name: 'I need help' }));
    await user.click(screen.getByRole('button', { name: /^Family/ }));
    expect(screen.getByText('Maya')).toBeInTheDocument();
    expect(screen.getByText(/My daughter/)).toBeInTheDocument();
    expect(screen.queryByText(/07700/)).not.toBeInTheDocument();
    expect(screen.queryByText('Sam')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: "Hear Maya's message" })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: "Hear Sam's message" })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Call Maya/ }));
    expect(screen.getByText('Calling…')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Maya' })).toBeInTheDocument();
    expect(screen.getByText('Sample family: no real call is being made.')).toBeInTheDocument();
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
    expect(screen.queryByText(/07700/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Stop calling' }));
    expect(screen.getByRole('heading', { name: /^Need a hand/ })).toBeInTheDocument();
  });

  it('Home shows the cue but never the address', async () => {
    const { user } = await renderApp();
    await user.click(screen.getByRole('button', { name: 'I need help' }));
    await user.click(screen.getByRole('button', { name: /^Home/ }));
    expect(screen.getByText('My front door is blue, with red flowers on each side.')).toBeInTheDocument();
    expect(screen.getByText('The address shows after your numbers.')).toBeInTheDocument();
    expect(screen.queryByText(/Elm Street/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to help' }));
    expect(screen.getByRole('heading', { name: /^Need a hand/ })).toBeInTheDocument();
  });

  it('My day shows the approved cue and You shows the preferred name', async () => {
    const { user } = await renderApp();
    await user.click(screen.getByRole('button', { name: 'I need help' }));
    await user.click(screen.getByRole('button', { name: /^My day/ }));
    expect(screen.getByText('Lunch at noon')).toBeInTheDocument();
    // The cue is fixed text that shows all day, so it can't claim to be what's next.
    expect(screen.queryByText(/^Next/)).not.toBeInTheDocument();
    expect(screen.queryByText('Tea with Maya')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to help' }));
    await user.click(screen.getByRole('button', { name: /^You/ }));
    expect(screen.getByRole('heading', { name: "You're Peggy" })).toBeInTheDocument();
    expect(screen.queryByText(/taught piano/)).not.toBeInTheDocument();
    // Their own recorded message isn't allowed before unlock in the sample family.
    expect(screen.queryByRole('button', { name: 'Hear my message' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to help' }));
    await user.click(screen.getByRole('button', { name: /^Family/ }));
    await user.click(screen.getByRole('button', { name: "Hear Maya's message" }));
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
    expect(screen.getByText(/it's Maya, your daughter/)).toBeInTheDocument();
    expect(screen.queryByText(/it's Sam, your son/)).not.toBeInTheDocument();
  });

  it('opening a private route while locked returns to help without showing it', async () => {
    await renderApp();
    for (const path of ['/home', '/family/contact-maya', '/setup/privacy', '/call/contact-maya', '/today']) {
      goToHash(path);
      expect(screen.getByRole('heading', { name: /^Need a hand/ })).toBeInTheDocument();
      expect(screen.getByText(/That stays private until you type your numbers/)).toBeInTheDocument();
      expect(screen.queryByText(/Elm Street/)).not.toBeInTheDocument();
      expect(screen.queryByText(/07700/)).not.toBeInTheDocument();
      expect(window.location.hash).toBe('#/help');
    }
  });
});

describe('daily companion', () => {
  // Music doesn't start by itself at night, so these run in the daytime.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 10, 18, 11, 0) });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  async function unlock() {
    const ctx = await renderApp();
    await ctx.user.click(screen.getByRole('button', { name: 'Sample family · PIN 2580' }));
    await screen.findByRole('heading', { name: TODAY });
    return ctx;
  }

  it('shows the full address only after unlock, and relocking starts fresh', async () => {
    const { user } = await unlock();
    await user.click(screen.getByRole('button', { name: /^Home/ }));
    expect(screen.getByText('14 Elm Street')).toBeInTheDocument();
    expect(screen.getByText('Riverton, RT4 2AB')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'More about home' }));
    expect(screen.getByRole('button', { name: 'See it on a map' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Today' }));
    // Lock and the way to the helper's pages are both on You.
    await user.click(screen.getByRole('button', { name: /^You/ }));
    expect(screen.getByRole('button', { name: 'For my helper' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lock' }));
    expect(screen.getByRole('heading', { name: /^Hello(?:, Peggy)?$/ })).toBeInTheDocument();
    goToHash('/home');
    expect(screen.queryByText(/Elm Street/)).not.toBeInTheDocument();
  });

  it('keeps Today, Enjoy and Help at the foot of every page', async () => {
    const { user } = await unlock();
    const bar = () => within(screen.getByRole('navigation', { name: 'Main' }));
    expect(bar().getByRole('button', { name: 'Today' })).toHaveAttribute('aria-current', 'page');
    await user.click(bar().getByRole('button', { name: /^Enjoy/ }));
    expect(screen.getByRole('heading', { name: 'What shall we do?' })).toBeInTheDocument();
    for (const [tile, heading] of [
      ['Memories', /./],
      ['Music', 'The Riverside Waltz'],
      ['Play', 'Things to do'],
      ['Chat', /here for a chat/],
    ] as const) {
      await user.click(screen.getByRole('button', { name: tile }));
      expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
      expect(bar().getByRole('button', { name: /^Enjoy/ })).toHaveAttribute('aria-current', 'page');
      await user.click(screen.getByRole('button', { name: 'Back to Enjoy' }));
    }
    await user.click(bar().getByRole('button', { name: 'Help' }));
    expect(screen.getByRole('heading', { name: /^Need a hand/ })).toBeInTheDocument();
    await user.click(bar().getByRole('button', { name: 'Today' }));
    expect(screen.getByRole('heading', { name: TODAY })).toBeInTheDocument();
  });

  it('Family leads to each person, and uses demo calls for the sample family', async () => {
    const { user } = await unlock();
    await user.click(screen.getByRole('button', { name: /^Family/ }));
    expect(screen.getByText('Priya')).toBeInTheDocument();
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
    await user.click(screen.getByRole('button', { name: /^Sam/ }));
    await user.click(screen.getByRole('button', { name: 'More about Sam' }));
    expect(screen.getByText(/^Phone: 07700 900\d+$/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to Sam' }));
    await user.click(screen.getByRole('button', { name: /Call Sam/ }));
    expect(screen.getByText('Calling…')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Sam' })).toBeInTheDocument();
    expect(screen.getByText('Sample family: no real call is being made.')).toBeInTheDocument();
  });

  it('steps through a guided routine and resumes where it was left', async () => {
    const { user } = await unlock();
    const at = (n: number) => expect(document.querySelector('.step-of')).toHaveTextContent(`Step ${n} of 4`);
    goToHash('/routine/routine-go-out?from=today');
    at(1);
    expect(await screen.findByRole('heading', { name: 'Put on your green raincoat.' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'I have my coat' }));
    at(2);
    expect(screen.getByRole('heading', { name: 'Pick up your keys.' })).toBeInTheDocument();
    expect(screen.getByText('They are in the blue bowl on the hall table.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Listen' }));
    expect(screen.getAllByRole('button', { name: 'Stop' })).toHaveLength(2); // the sound, and the way out
    await user.click(screen.getByRole('button', { name: 'I have my keys' }));
    await user.click(screen.getByRole('button', { name: 'Go back' }));
    at(2);
    await user.click(screen.getByRole('button', { name: 'I have my keys' }));
    await user.click(screen.getByRole('button', { name: 'Stop' }));
    expect(await screen.findByRole('heading', { name: TODAY })).toBeInTheDocument();
    goToHash('/routine?from=today&more=1');
    await user.click(await screen.findByRole('button', { name: /You stopped at step 3 of 4/ }));
    expect(screen.getByText('Welcome back. You stopped at step 3 of 4.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Carry on' }));
    at(3);
    await user.click(screen.getByRole('button', { name: 'I have my bag' }));
    await user.click(screen.getByRole('button', { name: "I've closed the door" }));
    expect(screen.getByRole('heading', { name: 'All done, Peggy.' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to Today' }));
    expect(screen.getByRole('heading', { name: TODAY })).toBeInTheDocument();
  });

  it('browses memories and plays a recording', async () => {
    const { user } = await unlock();
    goToHash('/memories');
    expect(screen.getByRole('heading', { name: 'Whitby beach, 1978' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: "Hear Maya's story" }));
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
    expect(screen.getByText(/a seagull swooped down/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next photo' }));
    expect(screen.getByRole('heading', { name: 'My rose garden' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Before' }));
    expect(screen.getByRole('heading', { name: 'Whitby beach, 1978' })).toBeInTheDocument();
    // There is no first or last: Before goes round to the end.
    await user.click(screen.getByRole('button', { name: 'Before' }));
    expect(screen.getByRole('heading', { name: 'Biscuit' })).toBeInTheDocument();
  });

  it('explores memories by person and by heart, and on to the person', async () => {
    const { user } = await unlock();
    goToHash('/memories/memory-piano?more=1');
    const which = await screen.findByRole('group', { name: 'Which photos' });
    const titles = () => Array.from(document.querySelectorAll('.photo-grid button'), (b) => b.textContent);
    expect(titles()).toHaveLength(4);
    expect(within(which).queryByRole('button', { name: 'Ones I love' })).not.toBeInTheDocument();
    await user.click(within(which).getByRole('button', { name: 'Sam' }));
    expect(titles()).toEqual(['Whitby beach, 1978', 'Piano lessons']);
    expect(screen.getByText('Which tunes do you love to play?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'I love this' }));
    await user.click(await within(which).findByRole('button', { name: 'Ones I love' }));
    expect(titles()).toEqual(['Piano lessons']);
    await user.click(screen.getByRole('button', { name: 'See Sam' }));
    expect(screen.getByRole('heading', { name: 'Sam' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'More about Sam' }));
    expect(screen.getByText('Still plays the piano you gave him.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Whitby beach, 1978' }));
    expect(screen.getByRole('heading', { name: 'Whitby beach, 1978' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next photo' })).toBeInTheDocument();
  });

  it('goes straight to a photo from its small picture', async () => {
    const { user } = await unlock();
    goToHash('/memories');
    await user.click(await screen.findByRole('button', { name: 'More photos' }));
    await user.click(screen.getByRole('button', { name: 'Piano lessons' }));
    expect(screen.getByRole('heading', { name: 'Piano lessons' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next photo' })).toBeInTheDocument();
  });

  it('a helper can say who is in a photo and add facts about a person', async () => {
    const { user, backend } = await unlock();
    goToHash('/setup/memories/memory-garden');
    await user.click(within(await screen.findByRole('group', { name: 'Who is in it?' })).getByRole('button', { name: 'Priya' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved');
    goToHash('/setup/family/contact-priya');
    await user.click(await screen.findByText('More about Priya'));
    await user.click(screen.getByRole('button', { name: 'Add a fact' }));
    await user.type(screen.getByLabelText('Fact 3'), 'Has a dog called Moss.');
    fireEvent.change(screen.getByLabelText('Birthday'), { target: { value: '1988-05-06' } });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved');
    goToHash('/family/contact-priya?from=today&more=1');
    expect(await screen.findByText('Has a dog called Moss.')).toBeInTheDocument();
    expect(screen.getByText(/^Birthday: /)).not.toHaveTextContent('1988');
    expect(screen.getByRole('button', { name: 'My rose garden' })).toBeInTheDocument();
    expect(JSON.stringify(await backend.getAll('contacts'))).toContain('Moss');
  });

  it('shows the song that is playing with its memory, and choosing another switches to it', async () => {
    const { user } = await unlock();
    await user.click(screen.getByRole('button', { name: /^Enjoy/ }));
    await user.click(screen.getByRole('button', { name: 'Music' }));
    // The first song started by itself after unlock.
    expect(screen.getByRole('heading', { name: 'The Riverside Waltz' })).toBeInTheDocument();
    expect(screen.getByText(/We danced to this at our wedding/)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Stop the music' })).toBeInTheDocument();
    // Choosing another song switches to it: still one song at a time.
    await user.click(screen.getByRole('button', { name: 'More songs' }));
    await user.click(screen.getByRole('button', { name: /^Peggy's lullaby/ }));
    expect(await screen.findByRole('heading', { name: "Peggy's lullaby" })).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Stop the music' }));
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /music is playing/ })).not.toBeInTheDocument();
    // A song without its music says so, and offers no button that does nothing.
    await user.click(screen.getByRole('button', { name: 'More songs' }));
    await user.click(screen.getByRole('button', { name: /^Sunday hymns/ }));
    expect(screen.getByText("The music for this song hasn't been added yet.")).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Play' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to Enjoy' }));
    expect(screen.getByRole('heading', { name: 'What shall we do?' })).toBeInTheDocument();
  });

  it('plays by mood, until a song is picked', async () => {
    const { user } = await unlock();
    goToHash('/music');
    expect(await screen.findByRole('button', { name: 'Stop the music' })).toBeInTheDocument();
    const calm = () => screen.getByRole('button', { name: 'Calm' });
    await user.click(calm());
    expect(await screen.findByRole('heading', { name: "Peggy's lullaby" })).toBeInTheDocument();
    expect(calm()).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Stop the music' }));
    expect(calm()).toHaveAttribute('aria-pressed', 'false');
    await user.click(calm());
    await user.click(screen.getByRole('button', { name: 'More songs' }));
    await user.click(screen.getByRole('button', { name: /^The Riverside Waltz/ }));
    expect(await screen.findByRole('heading', { name: 'The Riverside Waltz' })).toBeInTheDocument();
    expect(calm()).toHaveAttribute('aria-pressed', 'false');
  });

  it('shows the words to sing along, and links songs with people both ways', async () => {
    const { user } = await unlock();
    goToHash('/music/song-waltz');
    expect(await screen.findByRole('heading', { name: 'The Riverside Waltz' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sing along' })).not.toBeInTheDocument();
    goToHash('/music/song-lullaby');
    await user.click(await screen.findByRole('button', { name: 'Sing along' }));
    expect(screen.getByRole('heading', { name: "Peggy's lullaby" })).toBeInTheDocument();
    expect(screen.getByText(/The gulls are all sleeping/)).toBeInTheDocument();
    // Another song is still playing, so both choices are there.
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stop the other music' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'See Maya' }));
    await user.click(screen.getByRole('button', { name: 'More about Maya' }));
    expect(screen.getByRole('heading', { name: 'A song with Maya' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Peggy's lullaby/ }));
    expect(screen.getByRole('button', { name: 'Sing along' })).toBeInTheDocument();
  });

  it('finds a thing from Home, and shows how to use it', async () => {
    const { user } = await unlock();
    await user.click(screen.getByRole('button', { name: /^Home/ }));
    await user.click(screen.getByRole('button', { name: 'Where is my…?' }));
    const things = within(screen.getByRole('group', { name: 'Where is my…?' }));
    expect(things.getAllByRole('button').map((b) => b.textContent)).toEqual(['Blue mug', 'Tea bags', 'Milk', 'Glasses']);
    await user.click(things.getByRole('button', { name: 'Tea bags' }));
    expect(things.getByRole('button', { name: 'Tea bags' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('In the red tin next to the kettle.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Make a cup of tea' }));
    expect(screen.getByRole('heading', { name: /Fill the kettle/ })).toBeInTheDocument();
    goToHash('/home/places/space-kitchen/hs-milk');
    expect(await screen.findByText('In the fridge door, on the right.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Make a cup of tea' })).not.toBeInTheDocument();
    goToHash('/home?from=today&more=1');
    expect(await screen.findByText("I've lived here since 1968.")).toBeInTheDocument();
  });

  it('a helper can move a highlight on the photo, or change their mind', async () => {
    const { user, backend } = await unlock();
    goToHash('/setup/home/space-kitchen');
    const spot = async () => (await backend.getKV<{ spaces: Array<{ hotspots: Array<{ id: string; x: number; y: number }> }> }>('home'))!.spaces[0].hotspots.find((h) => h.id === 'hs-tea');
    await user.click(await screen.findByRole('button', { name: '2: Tea bags' }));
    // Only the one that was tapped is open.
    expect(Array.from(document.querySelectorAll('.edit-fold[open] .edit-fold-title'), (t) => t.textContent)).toEqual(['Tea bags']);
    const photo = document.querySelector<HTMLElement>('.hotspot-wrap')!;
    vi.spyOn(photo, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 200, height: 100 } as DOMRect);

    await user.click(within(document.querySelector<HTMLElement>('.edit-fold[open]')!).getByRole('button', { name: 'Move it on the photo' }));
    expect(screen.getByText('Now tap the photo where “Tea bags” is.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Leave it where it is' }));
    expect(screen.queryByText(/^Now tap the photo/)).not.toBeInTheDocument();

    await user.click(within(document.querySelector<HTMLElement>('.edit-fold[open]')!).getByRole('button', { name: 'Move it on the photo' }));
    fireEvent.click(photo, { clientX: 100, clientY: 20 });
    expect(screen.queryByText(/^Now tap the photo/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved');
    expect(await spot()).toMatchObject({ x: 50, y: 20 });
    // Nothing was added by that tap.
    goToHash('/setup/home/space-kitchen');
    await screen.findByRole('button', { name: '2: Tea bags' });
    expect(document.querySelectorAll('.hotspot')).toHaveLength(4);
  });

  it('opens what a helper has just added, and keeps the rest folded', async () => {
    const { user } = await unlock();
    goToHash('/setup/routine/routine-go-out');
    await user.click(await screen.findByRole('button', { name: 'Add a step' }));
    const open = () => Array.from(document.querySelectorAll('.edit-fold[open] .edit-fold-title'), (t) => t.textContent);
    expect(open()).toEqual(['A new step']);
    await user.type(within(document.querySelector<HTMLElement>('.edit-fold[open]')!).getByLabelText('What to do'), 'Lock the door.');
    expect(open()).toEqual(['Lock the door.']);
    await user.click(screen.getByRole('button', { name: 'Move step 5 up' }));
    expect(Array.from(document.querySelectorAll('.edit-fold-title'), (t) => t.textContent)[3]).toBe('Lock the door.');
    expect(open()).toEqual(['Lock the door.']);
  });

  it('tells their life story a chapter at a time, and a helper can add to it', async () => {
    const { user } = await unlock();
    goToHash('/setup/you');
    await user.click(await screen.findByRole('button', { name: 'Add to her life story' }));
    await user.click(await screen.findByRole('button', { name: 'Remove chapter 2' }));
    await user.click(screen.getByRole('button', { name: 'Move chapter 3 up' }));
    await user.click(screen.getByRole('button', { name: 'Add a chapter' }));
    await user.type(screen.getAllByLabelText('What is it about?')[3], 'Grandchildren');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved');
    // Saving the name and photo doesn't undo the story.
    goToHash('/setup/you/name');
    fireEvent.change(await screen.findByLabelText('Her birthday'), { target: { value: '1938-06-01' } });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved');
    goToHash('/you');
    await user.click(await screen.findByRole('button', { name: 'My life story' }));
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      seen.push(screen.getByRole('heading', { level: 1 }).textContent!);
      await user.click(screen.getByRole('button', { name: 'Next' }));
    }
    expect(seen).toEqual(['Growing up by the sea', 'My rose garden', 'Thirty years of piano lessons', 'Grandchildren']);
    // After the last one it starts again.
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Growing up by the sea');
  });

  it('shows the photos they love on You', async () => {
    const { user } = await unlock();
    goToHash('/you?from=today&more=1');
    expect(await screen.findByRole('heading', { name: 'More about me' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Photos I love' })).not.toBeInTheDocument();
    goToHash('/memories/memory-cat?more=1');
    await user.click(await screen.findByRole('button', { name: 'I love this' }));
    await screen.findByRole('button', { name: 'Ones I love' });
    goToHash('/you?from=today&more=1');
    expect(await screen.findByRole('heading', { name: 'Photos I love' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Biscuit' })).toBeInTheDocument();
  });

  it('You gathers every family voice message to remind the person who they are', async () => {
    const { user } = await unlock();
    await user.click(screen.getByRole('button', { name: /^You/ }));
    expect(screen.getByRole('heading', { name: "I'm Peggy" })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'More about me' }));
    expect(screen.getByRole('heading', { name: 'Messages from my family' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: "Hear Maya's message" })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: "Hear Priya's message" })).not.toBeInTheDocument();
    // The words come up with the sound.
    expect(screen.queryByText(/it's Sam, your son/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: "Hear Sam's message" }));
    expect(screen.getByText(/it's Sam, your son/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Stop' })).toHaveLength(1);
  });

  it('Help opens the four buttons with full views', async () => {
    const { user } = await unlock();
    await user.click(screen.getByRole('button', { name: 'Help' }));
    expect(screen.getByRole('heading', { name: 'Need a hand, Peggy?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Call Maya' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Home/ }));
    expect(screen.getByText('14 Elm Street')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Back to help' })).toBeInTheDocument();
  });
});

describe('through the day', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const unlock = async () => {
    const ctx = await renderApp();
    await ctx.user.click(screen.getByRole('button', { name: 'Sample family · PIN 2580' }));
    await screen.findByRole('heading', { name: TODAY });
    return ctx;
  };

  it('says it is night time at 2 am, not "Good morning"', async () => {
    vi.setSystemTime(new Date(2026, 10, 16, 2, 0));
    await unlock();
    expect(screen.getByRole('heading', { name: "It's time to rest, Peggy." })).toBeInTheDocument();
    expect(screen.queryByText(/Good morning/)).not.toBeInTheDocument();
  });

  it('comforts someone up in the night, in the words a helper chose, and leaves the plan for the morning', async () => {
    vi.setSystemTime(new Date(2026, 10, 18, 2, 10));
    const { user } = await unlock();
    expect(screen.getByText(/most people are asleep/)).toBeInTheDocument();
    expect(screen.getByText('2:10')).toBeInTheDocument();
    expect(screen.queryByText(/Breakfast/)).not.toBeInTheDocument();
    // Nothing plays until asked.
    await user.click(screen.getByRole('button', { name: 'Play calm music' }));
    await user.click(await screen.findByRole('button', { name: 'Stop the music' }));
    await user.click(screen.getByRole('button', { name: 'Breathe with me' }));
    await user.click(screen.getByRole('button', { name: 'Stop' }));
    expect(screen.getByRole('button', { name: 'Help' })).toBeInTheDocument();
    goToHash('/setup/routine/night');
    await user.type(await screen.findByLabelText('Your words'), 'Maya will ring after breakfast.');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved');
    goToHash('/today');
    expect(await screen.findByText('Maya will ring after breakfast.')).toBeInTheDocument();
    goToHash('/you');
    vi.setSystemTime(new Date(2026, 10, 18, 9, 0));
    goToHash('/today');
    expect(await screen.findByText('Good morning, Peggy')).toBeInTheDocument();
    expect(screen.queryByText('Maya will ring after breakfast.')).not.toBeInTheDocument();
  });

  it('keeps what has just started on Today, marked Now', async () => {
    vi.setSystemTime(new Date(2026, 10, 16, 12, 10));
    await unlock();
    expect(screen.getByRole('region', { name: 'Now' })).toHaveTextContent('Lunch');
  });

  it('ticks off the plan, and never makes a passed meal look eaten', async () => {
    vi.setSystemTime(new Date(2026, 10, 16, 15, 10));
    const { user } = await unlock();
    await user.click(within(screen.getByRole('region', { name: 'Now' })).getByRole('button', { name: "I've done this" }));
    expect(await screen.findByRole('region', { name: 'Next' })).toHaveTextContent('Dinner');
    await user.click(screen.getByRole('button', { name: 'My day' }));
    const tea = await screen.findByRole('button', { name: 'Done: Tea with Maya' });
    expect(tea).toHaveAttribute('aria-pressed', 'true');
    // Lunch's time has passed, but nobody said it was eaten.
    const lunch = screen.getByRole('button', { name: 'Done: Lunch' });
    expect(lunch).toHaveAttribute('aria-pressed', 'false');
    expect(lunch).not.toHaveTextContent('Done');
    // What hasn't come yet can't be ticked by accident.
    expect(screen.queryByRole('button', { name: 'Done: Dinner' })).not.toBeInTheDocument();
    await user.click(tea);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Done: Tea with Maya' })).toHaveAttribute('aria-pressed', 'false'));
  });

  it('offers the steps to get ready for what comes next, until they are done', async () => {
    vi.setSystemTime(new Date(2026, 10, 16, 10, 5));
    const { user } = await unlock();
    expect(screen.getByRole('region', { name: 'Next' })).toHaveTextContent('Next, at 10:30Walk to the park with Sam');
    await user.click(screen.getByRole('button', { name: 'Get ready' }));
    for (const done of ['I have my coat', 'I have my keys', 'I have my bag', "I've closed the door"]) await user.click(await screen.findByRole('button', { name: done }));
    expect(screen.getByText(/^Next, at 10:30/)).toHaveTextContent('Walk to the park with Sam');
    await user.click(screen.getByRole('button', { name: 'Back to Today' }));
    // The walk is still next, but there's nothing left to get ready.
    expect(await screen.findByRole('region', { name: 'Next' })).toHaveTextContent('Walk to the park with Sam');
    expect(screen.queryByRole('button', { name: 'Get ready' })).not.toBeInTheDocument();
  });

  it('a helper chooses the steps to get ready, and the words on their buttons', async () => {
    vi.setSystemTime(new Date(2026, 10, 16, 14, 0));
    const { user } = await unlock();
    expect(screen.queryByRole('button', { name: 'Get ready' })).not.toBeInTheDocument();
    goToHash('/setup/routine');
    await user.click(await screen.findByRole('button', { name: 'Change Tea with Maya' }));
    await user.click(await screen.findByText('How long, and getting ready'));
    await user.selectOptions(screen.getByLabelText('Steps to get ready first'), 'Make a cup of tea');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved');
    goToHash('/setup/routine/routine-tea');
    await user.type((await screen.findAllByLabelText('Words on the button when it’s done'))[0], 'The kettle is on');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved');
    goToHash('/today');
    await user.click(await screen.findByRole('button', { name: 'Get ready' }));
    expect(await screen.findByRole('button', { name: 'The kettle is on' })).toBeInTheDocument();
  });

  it("mentions a birthday on the day, and says when someone is next here", async () => {
    vi.setSystemTime(new Date(2027, 2, 14, 9, 0));
    const { user } = await unlock();
    await user.click(screen.getByRole('button', { name: /It's Maya's birthday today/ }));
    expect(screen.getByText("It's Maya's birthday today!")).toBeInTheDocument();
    expect(screen.getByText('Tea with Maya today, at 3:00')).toBeInTheDocument();
  });

  it('shows who the next thing is with, how long it goes on, and what is happening tomorrow', async () => {
    vi.setSystemTime(new Date(2026, 10, 18, 14, 50)); // a Wednesday
    const { user } = await unlock();
    const card = screen.getByRole('region', { name: 'Next' });
    expect(card).toHaveTextContent('Tea with Maya');
    expect(card.querySelector('img')).toBeInTheDocument();
    goToHash('/setup/routine');
    await user.click(await screen.findByRole('button', { name: 'Change Tea with Maya' }));
    await user.click(await screen.findByText('How long, and getting ready'));
    await user.selectOptions(screen.getByLabelText('How long?'), 'About 2 hours');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved');
    vi.setSystemTime(new Date(2026, 10, 18, 16, 30));
    goToHash('/today');
    expect(await screen.findByRole('region', { name: 'Now' })).toHaveTextContent('Tea with Maya');
    goToHash('/routine');
    await user.click(await screen.findByRole('button', { name: 'More about my day' }));
    const tomorrow = screen.getByRole('heading', { name: 'Tomorrow is Thursday' }).parentElement!;
    expect(tomorrow).toHaveTextContent('Breakfast');
    expect(within(tomorrow).queryByRole('button')).not.toBeInTheDocument();
  });

  it('wishes them a happy birthday on the day only', async () => {
    vi.setSystemTime(new Date(2027, 5, 1, 9, 0));
    const { user } = await unlock();
    goToHash('/setup/you/name');
    fireEvent.change(await screen.findByLabelText('Her birthday'), { target: { value: '1938-06-01' } });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved');
    goToHash('/today');
    expect(await screen.findByText('Happy birthday, Peggy')).toBeInTheDocument();
    goToHash('/you');
    vi.setSystemTime(new Date(2027, 5, 2, 9, 0));
    goToHash('/today');
    expect(await screen.findByText('Good morning, Peggy')).toBeInTheDocument();
  });

  it('does not ask for a finished routine again the same day', async () => {
    vi.setSystemTime(new Date(2026, 10, 16, 12, 45));
    const { user } = await unlock();
    goToHash('/setup/routine/routine-tea');
    fireEvent.change(await screen.findByLabelText('What time?'), { target: { value: '13:00' } });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved');
    goToHash('/today');
    await user.click(await screen.findByRole('button', { name: 'Start' }));
    for (let i = 0; i < 5; i++) await user.click(screen.getByRole('button', { name: "I've done this" }));
    await user.click(screen.getByRole('button', { name: 'Back to Today' }));
    expect(await screen.findByRole('region', { name: 'Next' })).toHaveTextContent('Tea with Maya');
    expect(screen.queryByRole('button', { name: 'Start' })).not.toBeInTheDocument();
  });

  it('shows a plan item only on the days the helper chose', async () => {
    vi.setSystemTime(new Date(2026, 10, 16, 14, 0)); // Monday
    const { user } = await unlock();
    expect(screen.getByRole('region', { name: 'Next' })).toHaveTextContent('Tea with Maya');
    goToHash('/setup/routine');
    await user.click(await screen.findByRole('button', { name: 'Change Tea with Maya' }));
    const days = await screen.findByRole('group', { name: 'Days for Tea with Maya' });
    await user.click(within(days).getByRole('button', { name: 'Choose days' }));
    await user.click(screen.getByRole('button', { name: 'Thursday' }));
    expect(within(days).getByRole('button', { name: 'Every day' })).toHaveAttribute('aria-pressed', 'false');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved');
    expect(screen.getByText('Thursdays')).toBeInTheDocument();
    goToHash('/today');
    expect(await screen.findByRole('region', { name: 'Next' })).toHaveTextContent('Dinner');
    goToHash('/family');
    vi.setSystemTime(new Date(2026, 10, 19, 14, 0)); // Thursday
    goToHash('/today');
    expect(await screen.findByRole('region', { name: 'Next' })).toHaveTextContent('Tea with Maya');
  });

  it('keeps a routine to its days, but still lets the person start it on others', async () => {
    vi.setSystemTime(new Date(2026, 10, 16, 9, 30)); // Monday
    const { user } = await unlock();
    goToHash('/setup/routine/routine-go-out');
    fireEvent.change(await screen.findByLabelText('What time?'), { target: { value: '10:00' } });
    await user.click(await screen.findByRole('button', { name: 'Choose days' }));
    await user.click(screen.getByRole('button', { name: 'Tuesday' }));
    await user.click(screen.getByRole('button', { name: 'Wednesday' }));
    await user.click(screen.getByRole('button', { name: 'Tuesday' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved');
    expect(screen.getByText('Wednesdays, 4 steps')).toBeInTheDocument();
    // Its time is for Wednesdays, so it isn't in Monday's plan.
    goToHash('/routine');
    await user.click(await screen.findByRole('button', { name: 'More about my day' }));
    expect(screen.queryByText('10:00')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Get ready to go out/ }));
    expect(await screen.findByRole('heading', { name: 'Put on your green raincoat.' })).toBeInTheDocument();
  });

  it('starts a routine from the beginning when it was paused on another day', async () => {
    vi.setSystemTime(new Date(2026, 10, 16, 9, 0));
    const { user } = await unlock();
    goToHash('/routine/routine-go-out?from=today');
    await user.click(await screen.findByRole('button', { name: 'I have my coat' }));
    await user.click(screen.getByRole('button', { name: 'Stop' }));
    expect(await screen.findByRole('button', { name: 'Carry on' })).toBeInTheDocument();
    vi.setSystemTime(new Date(2026, 10, 17, 9, 0));
    goToHash('/routine/routine-go-out?from=today');
    expect(await screen.findByRole('heading', { name: 'Put on your green raincoat.' })).toBeInTheDocument();
  });
});

describe('background music', () => {
  // It never starts by itself at night, so these run in the daytime.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 10, 18, 11, 0) });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  async function unlock() {
    const ctx = await renderApp();
    await ctx.user.click(screen.getByRole('button', { name: 'Sample family · PIN 2580' }));
    await screen.findByRole('heading', { name: TODAY });
    return ctx;
  }

  it('starts by itself after unlock, shows on Enjoy, and stops from Music', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play');
    try {
      const { user } = await renderApp();
      expect(play).not.toHaveBeenCalled();
      await user.click(screen.getByRole('button', { name: 'Sample family · PIN 2580' }));
      const enjoy = await screen.findByRole('button', { name: /^Enjoy.*music is playing/ });
      expect(play.mock.instances.some((el) => (el as unknown as HTMLMediaElement).src.startsWith('blob:'))).toBe(true);
      await user.click(enjoy);
      await user.click(screen.getByRole('button', { name: 'Music' }));
      expect(screen.getByRole('heading', { name: 'The Riverside Waltz' })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Stop the music' }));
      expect(screen.queryByRole('button', { name: /music is playing/ })).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Play' }));
      expect(await screen.findByRole('button', { name: /music is playing/ })).toBeInTheDocument();
    } finally {
      play.mockRestore();
    }
  });

  it('steps aside for a voice message, and stops while the phone is locked', async () => {
    const { user } = await unlock();
    await screen.findByRole('button', { name: /music is playing/ });
    goToHash('/family/contact-sam');
    await user.click(await screen.findByRole('button', { name: "Hear Sam's message" }));
    expect(screen.queryByRole('button', { name: /music is playing/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Stop' }));
    expect(await screen.findByRole('button', { name: /music is playing/ })).toBeInTheDocument();

    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause');
    await lockNow(user);
    expect(pause).toHaveBeenCalled();
    pause.mockRestore();
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play');
    await user.click(screen.getByRole('button', { name: 'I need help' }));
    await user.click(screen.getByRole('button', { name: /^Family/ }));
    expect(screen.queryByText('The Riverside Waltz')).not.toBeInTheDocument();
    // A message ending while locked doesn't bring the music back: only the message has played.
    await user.click(screen.getByRole('button', { name: "Hear Maya's message" }));
    await user.click(screen.getByRole('button', { name: 'Stop' }));
    expect(play).toHaveBeenCalledTimes(1);
    play.mockRestore();

    goToHash('/lock');
    await user.click(screen.getByRole('button', { name: 'Sample family · PIN 2580' }));
    expect(await screen.findByRole('button', { name: /music is playing/ })).toBeInTheDocument();
  });

  it('stopping lasts for the visit, and a helper can turn background music off', async () => {
    const { user } = await unlock();
    await screen.findByRole('button', { name: /music is playing/ });
    goToHash('/music');
    await user.click(await screen.findByRole('button', { name: 'Stop the music' }));
    await lockNow(user);
    await user.click(screen.getByRole('button', { name: 'Sample family · PIN 2580' }));
    await screen.findByRole('heading', { name: TODAY });
    expect(screen.queryByRole('button', { name: /music is playing/ })).not.toBeInTheDocument();

    // Play again, then a helper turns background music off: it stops at once and stays off.
    goToHash('/music');
    await user.click(await screen.findByRole('button', { name: 'Play' }));
    await screen.findByRole('button', { name: /music is playing/ });
    await openHelper(user);
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    await user.click(screen.getByRole('button', { name: /^Words and sound/ }));
    const toggle = screen.getByRole('switch', { name: 'Start music by itself' });
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    await user.click(toggle);
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));
    goToHash('/today');
    await screen.findByRole('heading', { name: TODAY });
    expect(screen.queryByRole('button', { name: /music is playing/ })).not.toBeInTheDocument();
    await lockNow(user);
    await user.click(screen.getByRole('button', { name: 'Sample family · PIN 2580' }));
    await screen.findByRole('heading', { name: TODAY });
    expect(screen.queryByRole('button', { name: /music is playing/ })).not.toBeInTheDocument();
  });
});

describe('setup and consent', () => {
  it('stopping an item removes it from the locked view immediately', async () => {
    const { user } = await unlockToSetup();
    goToHash('/setup/privacy/each');
    const toggles = ['Home', 'Maya', 'Maya’s message'].map((name) => screen.getByRole('switch', { name }));
    for (const toggle of toggles) expect(toggle).toHaveAttribute('aria-checked', 'true');
    act(() => {
      for (const toggle of toggles) fireEvent.click(toggle);
    });
    await waitFor(() => {
      for (const toggle of toggles) expect(toggle).toHaveAttribute('aria-checked', 'false');
    });

    goToHash('/today');
    await lockNow(user);
    await user.click(screen.getByRole('button', { name: 'I need help' }));
    await user.click(screen.getByRole('button', { name: /^Home/ }));
    expect(screen.queryByText(/My front door is blue/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to help' }));
    await user.click(screen.getByRole('button', { name: /^Family/ }));
    expect(screen.getByText('Your family shows after your numbers.')).toBeInTheDocument();
    expect(screen.queryByText('Maya')).not.toBeInTheDocument();
  });

  it("asks before the phone's own Back button loses unsaved changes", async () => {
    const { user } = await unlockToSetup();
    goToHash('/setup/you');
    await user.click(await screen.findByRole('button', { name: 'Change Name and photo' }));
    const name = await screen.findByLabelText('The name she likes to be called');
    await user.type(name, ' Ann');
    act(() => window.history.back());
    await user.click(await screen.findByRole('button', { name: 'Stay here' }));
    expect(screen.getByLabelText('The name she likes to be called')).toHaveValue('Peggy Ann');
    act(() => window.history.back());
    await user.click(await screen.findByRole('button', { name: 'Leave without saving' }));
    expect(await screen.findByRole('heading', { name: 'About Peggy' })).toBeInTheDocument();
    // With nothing unsaved, Back just goes back.
    await user.click(screen.getByRole('button', { name: 'Change Name and photo' }));
    await screen.findByLabelText('The name she likes to be called');
    act(() => window.history.back());
    expect(await screen.findByRole('heading', { name: 'About Peggy' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('a switch takes effect at once, and "See what Peggy sees" is exactly the locked screen', async () => {
    const { user } = await unlockToSetup();
    goToHash('/setup/privacy/each');
    const voiceSwitch = screen.getByRole('switch', { name: 'Her own message' });
    expect(voiceSwitch).toHaveAttribute('aria-checked', 'false');
    await user.click(voiceSwitch);
    await waitFor(() => expect(voiceSwitch).toHaveAttribute('aria-checked', 'true'));

    await user.click(screen.getByRole('button', { name: 'See what Peggy sees' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /^You/ }));
    expect(within(dialog).getByRole('button', { name: 'Hear my message' })).toBeInTheDocument();
    // The preview looks exactly like the locked screen: nothing leads into the app.
    expect(within(dialog).queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
  });

  it('adding a person shares nothing about them', async () => {
    const { user, backend } = await unlockToSetup();
    const before = await backend.getKV('approvals');
    await user.click(screen.getByRole('button', { name: 'Add a person' }));
    await user.type(screen.getByLabelText('Name'), 'Ruth');
    await user.type(screen.getByLabelText('Phone number'), '07700 900999');
    expect(screen.getByText('A message in Ruth’s voice')).toBeInTheDocument();
    expect(screen.getByText(/Hi, it’s Ruth\. You’re Peggy, and you’re safe\./)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Who they are to Peggy'), 'My niece');
    expect(screen.getByText(/Hi, it’s Ruth, your niece\. You’re Peggy/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    expect(screen.getByText('Ruth')).toBeInTheDocument();
    expect(await backend.getKV('approvals')).toEqual(before);
  });

  it('a helper can add a favourite song', async () => {
    const { user } = await unlockToSetup();
    await user.click(screen.getByRole('button', { name: 'Pages' }));
    await user.click(screen.getByRole('button', { name: /^Music/ }));
    await user.click(screen.getByRole('button', { name: 'Add a song' }));
    await user.type(screen.getByLabelText('Name of the song'), 'Blue Skies Over Riverton');
    await user.type(screen.getByLabelText('The memory it brings back'), 'Our first holiday.');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    goToHash('/music?more=1');
    await user.click(screen.getByRole('button', { name: /^Blue Skies Over Riverton/ }));
    expect(screen.getByRole('heading', { name: 'Blue Skies Over Riverton' })).toBeInTheDocument();
    expect(screen.getByText('Our first holiday.')).toBeInTheDocument();
  });

  it('erase everything returns to Welcome with nothing kept', async () => {
    const { user, backend } = await unlockToSetup();
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    await user.click(screen.getByRole('button', { name: 'New phone, or start again' }));
    await user.click(screen.getByRole('button', { name: 'Erase everything…' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Erase everything' }));
    expect(await screen.findByRole('heading', { name: 'RememberMe' })).toBeInTheDocument();
    expect(await backend.getAll('contacts')).toEqual([]);
    goToHash('/today');
    expect(screen.getByRole('heading', { name: 'RememberMe' })).toBeInTheDocument();
  });
});

describe('locking again', () => {
  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(document, 'visibilityState');
  });

  it('locks after 5 minutes in the background, but not after 1', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const { user } = await renderApp();
    await user.click(screen.getByRole('button', { name: 'Sample family · PIN 2580' }));
    await screen.findByRole('heading', { name: TODAY });

    setVisibility('hidden');
    vi.setSystemTime(Date.now() + 60_000);
    setVisibility('visible');
    expect(screen.getByRole('heading', { name: TODAY })).toBeInTheDocument();

    setVisibility('hidden');
    vi.setSystemTime(Date.now() + 5 * 60_000);
    setVisibility('visible');
    expect(await screen.findByRole('heading', { name: /^Hello(?:, Peggy)?$/ })).toBeInTheDocument();
  });
});

describe('first run', () => {
  it('sets up from blank, then locks with their own PIN', async () => {
    const { user } = await renderFresh();
    await quickSetup(user);
    expect(screen.getByText(/All set/)).toBeInTheDocument();
    goToHash('/music');
    expect(screen.getByRole('heading', { name: 'No songs yet' })).toBeInTheDocument();
    goToHash('/today');
    await lockNow(user);
    expect(screen.queryByRole('button', { name: 'Sample family · PIN 2580' })).not.toBeInTheDocument();
    await enterPin(user, '2580');
    expect(screen.getByRole('status')).toHaveTextContent('Those numbers were not right');
    await enterPin(user, '1357');
    expect(await screen.findByRole('heading', { name: TODAY })).toBeInTheDocument();
  });

  it('without a PIN, opens straight to Today, now, next time and after time away', async () => {
    const { user, backend } = await renderFresh();
    await quickSetup(user, { pin: null });
    goToHash('/you');
    expect(screen.getByRole('button', { name: 'For my helper' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Lock' })).not.toBeInTheDocument();
    goToHash('/today');
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      setVisibility('hidden');
      vi.setSystemTime(Date.now() + 6 * 60_000);
      setVisibility('visible');
      expect(screen.getByRole('heading', { name: TODAY })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
      Reflect.deleteProperty(document, 'visibilityState');
    }
    cleanup();
    render(<App backend={backend} loader={loader} />);
    expect(await screen.findByRole('heading', { name: TODAY })).toBeInTheDocument();
  });

  it('resumes at the same step after closing the app', async () => {
    const { user, backend } = await renderFresh();
    await user.click(screen.getByRole('button', { name: 'Set up for someone' }));
    await enterPin(user, HELPER_PIN);
    await enterPin(user, HELPER_PIN);
    await user.type(await screen.findByLabelText('The name they like to be called'), 'Ada');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('heading', { name: 'Choose Ada’s 4 numbers' });
    cleanup();
    render(<App backend={backend} loader={loader} />);
    expect(await screen.findByRole('heading', { name: 'Choose Ada’s 4 numbers' })).toBeInTheDocument();
    expect(screen.getByText('Step 3 of 6')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByLabelText('The name they like to be called')).toHaveValue('Ada');
  });

  it('asks for a number for a named trusted person, and Back then Next never adds them twice', async () => {
    const { user, backend } = await renderFresh();
    await user.click(screen.getByRole('button', { name: 'Set up for someone' }));
    await enterPin(user, HELPER_PIN);
    await enterPin(user, HELPER_PIN);
    await user.type(await screen.findByLabelText('The name they like to be called'), 'Ada');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('heading', { name: 'Choose Ada’s 4 numbers' });
    await enterPin(user, '1357');
    await enterPin(user, '1357');
    await user.click(await screen.findByRole('button', { name: 'Skip for now' }));
    await user.type(await screen.findByLabelText('Name'), 'Maya');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Add a phone number');
    await user.type(screen.getByLabelText('Phone number'), '07700900123');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('heading', { name: 'What shows without their numbers?' });
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByLabelText('Name')).toHaveValue('Maya');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('heading', { name: 'What shows without their numbers?' });
    expect(screen.getByRole('switch', { name: 'Maya' })).toHaveAttribute('aria-checked', 'false');
    await user.click(screen.getByRole('switch', { name: 'Maya' }));
    await user.click(screen.getByRole('button', { name: 'Finish' }));
    expect(await screen.findByText('Without their numbers, they can call Maya.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Give the phone to Ada' }));
    await screen.findByRole('heading', { name: TODAY });
    expect(await backend.getAll('contacts')).toHaveLength(1);
    expect((await backend.getKV<{ contact: { id: string; name: boolean } }>('approvals'))?.contact.name).toBe(true);
    // A number typed without spaces is shown spaced, so it's easier to read.
    const [maya] = await backend.getAll<{ id: string }>('contacts');
    goToHash(`/family/${maya.id}?from=today&more=1`);
    expect(screen.getByText('Phone: 07700 900123')).toBeInTheDocument();

    // Calling is real: the button hands the number to the phone's dialer, never a demo screen.
    goToHash(`/call/${maya.id}`);
    expect(screen.queryByText(/no real call/)).not.toBeInTheDocument();
    const call = screen.getByRole('link', { name: 'Call Maya' });
    expect(call).toHaveAttribute('href', 'tel:07700900123');
    // On a tablet or computer nothing may happen, so the number to dial is shown.
    // (The test browser can't follow tel: links, so the navigation itself is skipped.)
    call.addEventListener('click', (e) => e.preventDefault());
    await user.click(call);
    expect(screen.getByText(/If no call started, dial 07700 900123 from a phone/)).toBeInTheDocument();
  });

  it('opens the sample family from Welcome', async () => {
    const { user } = await renderFresh();
    await user.click(screen.getByRole('button', { name: 'Look around first' }));
    await user.click(await screen.findByRole('button', { name: 'Sample family · PIN 2580' }));
    expect(await screen.findByRole('heading', { name: TODAY })).toBeInTheDocument();
  });
});

describe('helper gate', () => {
  afterEach(() => vi.useRealTimers());

  it('can be reached by tapping, by day and by night', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    for (const [hour, taps] of [
      [11, [/^You/]],
      [23, ['Help', /^You/]],
    ] as const) {
      vi.setSystemTime(new Date(2026, 10, 18, hour, 0));
      const { user } = await renderFresh();
      await quickSetup(user);
      expect(screen.getByText(/All set/)).toBeInTheDocument();
      for (const name of [...taps, 'For my helper']) await user.click(screen.getByRole('button', { name }));
      expect(screen.getByRole('heading', { name: 'Helper PIN' })).toBeInTheDocument();
      cleanup();
      window.location.hash = '';
    }
  });

  it('asks for the helper PIN, waits after 5 wrong tries, then stays open for 10 minutes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const { user } = await renderFresh();
    await quickSetup(user);
    await openHelper(user);
    expect(screen.getByRole('heading', { name: 'Helper PIN' })).toBeInTheDocument();
    for (let i = 0; i < 4; i++) await openGate(user, '111111');
    expect(screen.getByRole('status')).toHaveTextContent('That isn’t the helper PIN.');
    await openGate(user, '111111');
    expect(screen.getByText(/Try again in 30 seconds/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '2' })).toBeDisabled();

    vi.setSystemTime(Date.now() + 30_000);
    await waitFor(() => expect(screen.getByRole('button', { name: '2' })).toBeEnabled(), { timeout: 2500 });
    await openGate(user);
    expect(await screen.findByRole('heading', { name: 'Ada’s phone' })).toBeInTheDocument();

    // Moving between setup pages doesn't ask again.
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Overview' }));
    expect(screen.getByRole('heading', { name: 'Ada’s phone' })).toBeInTheDocument();

    vi.setSystemTime(Date.now() + 10 * 60_000);
    // The next tap in Helper setup finds the window closed and shows the gate.
    await user.click(screen.getByRole('button', { name: 'Pages' }));
    expect(screen.getByRole('heading', { name: 'Helper PIN' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to Ada' }));
    expect(screen.getByRole('button', { name: 'For my helper' })).toBeInTheDocument();
  });

  it("asks for the helper PIN every time someone comes from the person's screens", async () => {
    const { user } = await renderFresh();
    await quickSetup(user);
    await openHelper(user);
    await openGate(user);
    expect(await screen.findByRole('heading', { name: 'Ada’s phone' })).toBeInTheDocument();
    // Leaving for Today closes Helper setup, so coming straight back asks again.
    await user.click(screen.getByRole('button', { name: 'Back to Ada' }));
    await openHelper(user);
    expect(screen.getByRole('heading', { name: 'Helper PIN' })).toBeInTheDocument();
    // The same when leaving by typing an address.
    await openGate(user);
    await screen.findByRole('heading', { name: 'Ada’s phone' });
    goToHash('/music');
    goToHash('/setup');
    expect(screen.getByRole('heading', { name: 'Helper PIN' })).toBeInTheDocument();
  });

  it('goes back to You without opening setup', async () => {
    const { user } = await renderFresh();
    await quickSetup(user);
    await openHelper(user);
    await user.click(screen.getByRole('button', { name: 'Back to Ada' }));
    expect(screen.getByRole('button', { name: 'For my helper' })).toBeInTheDocument();
  });

  it('a forgotten helper PIN leads only to a backup, or to erasing after two confirmations', async () => {
    const { user, backend } = await renderFresh();
    await quickSetup(user);
    await openHelper(user);
    await user.click(screen.getByRole('button', { name: 'Forgot the helper PIN?' }));
    expect(within(screen.getByRole('dialog')).getAllByRole('button').map((b) => b.textContent)).toEqual(['Open a saved backup', 'Erase everything', 'Cancel']);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Erase everything' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Erase everything' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Yes, erase everything' }));
    expect(await screen.findByRole('heading', { name: 'RememberMe' })).toBeInTheDocument();
    expect((await backend.getKV<{ preferredName: string }>('profile'))?.preferredName).toBe('');
  });

  it('the sample family skips the gate', async () => {
    const { user } = await renderApp();
    await user.click(screen.getByRole('button', { name: 'Sample family · PIN 2580' }));
    await openHelper(user);
    expect(screen.getByRole('heading', { name: 'Peggy’s phone' })).toBeInTheDocument();
  });
});

describe('PIN settings', () => {
  async function toSettings(user: ReturnType<typeof userEvent.setup>) {
    await openHelper(user);
    await openGate(user);
    await user.click(await screen.findByRole('button', { name: 'Settings' }));
    await user.click(screen.getByRole('button', { name: /^Opening the app/ }));
  }

  it('changes their PIN only when both entries match', async () => {
    const { user } = await renderFresh();
    await quickSetup(user);
    await toSettings(user);
    await user.click(screen.getByRole('button', { name: 'Change their numbers' }));
    const dialog = screen.getByRole('dialog');
    await enterPin(user, '1111');
    await enterPin(user, '2222');
    expect(within(dialog).getByRole('status')).toHaveTextContent("Those didn't match");
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    goToHash('/today');
    await lockNow(user);
    await enterPin(user, '1357');
    expect(await screen.findByRole('heading', { name: TODAY })).toBeInTheDocument();

    await toSettings(user);
    await user.click(screen.getByRole('button', { name: 'Change their numbers' }));
    await enterPin(user, '9999');
    await enterPin(user, '9999');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    goToHash('/today');
    await lockNow(user);
    await enterPin(user, '1357');
    expect(screen.getByRole('status')).toHaveTextContent('Those numbers were not right');
    await enterPin(user, '9999');
    expect(await screen.findByRole('heading', { name: TODAY })).toBeInTheDocument();
  });

  it('turning the PIN off removes the Lock button', async () => {
    const { user } = await renderFresh();
    await quickSetup(user);
    await toSettings(user);
    await user.click(screen.getByRole('radio', { name: /^Straight to Today/ }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Open straight to Today' }));
    await waitFor(() => expect(screen.getByRole('radio', { name: /^Straight to Today/ })).toBeChecked());
    goToHash('/you');
    expect(screen.getByRole('button', { name: 'For my helper' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Lock' })).not.toBeInTheDocument();
  });
});

describe('backup and restore', () => {
  it('saves a password-protected backup and restores it on a new phone', async () => {
    let saved = null as Blob | null;
    const realCreate = URL.createObjectURL;
    const createUrl = vi.spyOn(URL, 'createObjectURL').mockImplementation((obj) => {
      if (obj instanceof Blob && obj.type === 'application/octet-stream') saved = obj;
      return realCreate(obj);
    });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    try {
      const { user } = await renderFresh();
      await quickSetup(user);
      await openHelper(user);
      await openGate(user);
      expect(await screen.findByText('Everything is on this phone only.')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Settings' }));
      await user.click(screen.getByRole('button', { name: /^Backup and your PIN.*None yet/ }));
      expect(screen.getByRole('heading', { name: 'None yet' })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Save a backup' }));
      const dialog = screen.getByRole('dialog');
      await user.type(within(dialog).getByLabelText('Password'), 'short');
      await user.type(within(dialog).getByLabelText('Type it again'), 'short');
      await user.click(within(dialog).getByRole('button', { name: 'Save backup' }));
      expect(within(dialog).getByRole('alert')).toHaveTextContent('at least 8 characters');
      await user.clear(within(dialog).getByLabelText('Password'));
      await user.clear(within(dialog).getByLabelText('Type it again'));
      await user.type(within(dialog).getByLabelText('Password'), 'riverton-2026');
      await user.type(within(dialog).getByLabelText('Type it again'), 'riverton-2026');
      await user.click(within(dialog).getByRole('button', { name: 'Save backup' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), { timeout: 4000 });
      expect(saved).not.toBeNull();
      expect(click).toHaveBeenCalled();
      expect(screen.queryByRole('heading', { name: 'None yet' })).not.toBeInTheDocument();
      cleanup();

      // A new phone.
      const { user: user2 } = await renderFresh(new MemoryBackend());
      await user2.click(screen.getByRole('button', { name: 'Bring back a backup' }));
      const restore = screen.getByRole('dialog');
      await user2.upload(within(restore).getByLabelText('Backup file'), new File([saved!], 'RememberMe-backup.fpbackup'));
      await user2.type(within(restore).getByLabelText('Its password'), 'wrong-password');
      await user2.click(within(restore).getByRole('button', { name: 'Open it' }));
      expect(await within(restore).findByText("That password didn't open this backup.", {}, { timeout: 4000 })).toBeInTheDocument();
      await user2.clear(within(restore).getByLabelText('Its password'));
      await user2.type(within(restore).getByLabelText('Its password'), 'riverton-2026');
      await user2.click(within(restore).getByRole('button', { name: 'Open it' }));
      expect(await screen.findByRole('heading', { name: /^Hello(?:, Peggy)?$/ }, { timeout: 4000 })).toBeInTheDocument();
      await enterPin(user2, '1357');
      expect(await screen.findByRole('heading', { name: TODAY })).toBeInTheDocument();
    } finally {
      createUrl.mockRestore();
      click.mockRestore();
    }
  });

  it('the sample family offers no backup', async () => {
    await unlockToSetup();
    expect(screen.queryByRole('button', { name: 'Save a backup' })).not.toBeInTheDocument();
    for (const path of ['/setup/backup', '/setup/again']) {
      goToHash(path);
      await screen.findByRole('button', { name: 'Back to Settings' });
      expect(screen.queryByRole('button', { name: 'Save a backup' })).not.toBeInTheDocument();
    }
  });
});

describe('real-use presentation', () => {
  it('shows no presenter notes or demo phone frame', async () => {
    await renderFresh();
    expect(screen.queryByText('Working prototype')).not.toBeInTheDocument();
    expect(screen.queryByText('Demo phone')).not.toBeInTheDocument();
  });

  it('marks the sample family on unlocked screens; Set up for real clears it', async () => {
    const { user, backend } = await renderApp();
    expect(screen.queryByText('Made-up sample family')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sample family · PIN 2580' }));
    await screen.findByRole('heading', { name: TODAY });
    expect(screen.getByText('Made-up sample family')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Set up for real' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove the sample family' }));
    expect(await screen.findByRole('heading', { name: 'First, choose your helper PIN' })).toBeInTheDocument();
    expect(await backend.getAll('contacts')).toEqual([]);
  });

  it('Settings no longer offers demo calls or the demo profile', async () => {
    await unlockToSetup();
    goToHash('/setup/reminders');
    expect(await screen.findByRole('heading', { name: 'Reminders and calls' })).toBeInTheDocument();
    expect(screen.queryByText(/Demo call \(recommended/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Restore the demo profile/ })).not.toBeInTheDocument();
  });

  it('What shows without the numbers says when there are none', async () => {
    const { user } = await renderFresh();
    await quickSetup(user, { pin: null });
    await openHelper(user);
    await openGate(user);
    await user.click(await screen.findByRole('button', { name: 'Settings' }));
    await user.click(screen.getByRole('button', { name: /^Without their numbers/ }));
    expect(screen.getByText(/opens without numbers, so this isn’t used now/)).toBeInTheDocument();
  });
});

describe('review fixes', () => {
  it('a restore that fails partway shows what is really saved, not the old profile', async () => {
    class FlakyMedia extends MemoryBackend {
      failMedia = false;
      async putMedia(record: MediaRecord): Promise<void> {
        if (this.failMedia) throw new Error('No space left');
        return super.putMedia(record);
      }
    }
    // A backup that holds photos and recordings, made from the sample family.
    const source = new MemoryBackend();
    const sample = await seedSample(source, loader);
    const file = await encodeBackup(await collectBackup(source, sample), 'riverton-2026');

    const backend = new FlakyMedia();
    const { user } = await renderFresh(backend);
    await quickSetup(user);
    await openHelper(user);
    await openGate(user);
    await user.click(await screen.findByRole('button', { name: 'Settings' }));
    await user.click(screen.getByRole('button', { name: 'New phone, or start again' }));
    await user.click(screen.getByRole('button', { name: 'Open a saved backup' }));
    const dialog = screen.getByRole('dialog');
    await user.upload(within(dialog).getByLabelText('Backup file'), new File([file], 'b.fpbackup'));
    await user.type(within(dialog).getByLabelText('Its password'), 'riverton-2026');
    await user.click(within(dialog).getByRole('button', { name: 'Open it' }));
    backend.failMedia = true;
    await user.click(await screen.findByRole('button', { name: 'Replace with backup' }, { timeout: 4000 }));
    // Storage was cleared before the failure, so the app must not keep showing Ada.
    expect(await screen.findByRole('heading', { name: 'RememberMe' }, { timeout: 4000 })).toBeInTheDocument();
  });

  it('the helper window closes after 10 minutes even without leaving the page', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const { user } = await renderFresh();
      await quickSetup(user);
      await openHelper(user);
      await openGate(user);
      await user.click(await screen.findByRole('button', { name: 'Settings' }));
      await user.click(screen.getByRole('button', { name: /^Backup and your PIN/ }));
      vi.setSystemTime(Date.now() + 10 * 60_000);
      await user.click(screen.getByRole('button', { name: /^Your helper PIN/ }));
      expect(screen.getByRole('heading', { name: 'Helper PIN' })).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('person-facing empty screens', () => {
  it('point to a helper instead of sending the person into Helper setup, and say each thing once', async () => {
    const { user } = await renderFresh();
    await quickSetup(user);
    for (const path of ['/home', '/home/places', '/family', '/memories', '/music', '/routine']) {
      goToHash(path);
      expect(await screen.findByText(/A helper can .* in Helper setup\./)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /helper/i })).not.toBeInTheDocument();
    }
    // On My day, "nothing planned" is said once.
    expect(screen.getAllByText(/nothing.*planned/i)).toHaveLength(1);
    for (const path of ['/show', '/you/story']) {
      goToHash(path);
      expect(await screen.findByText(/in Helper setup\./)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /helper/i })).not.toBeInTheDocument();
    }
  });
});

describe('recording', () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'mediaDevices');
    vi.unstubAllGlobals();
  });

  /** A microphone that hands over one chunk when stopped. */
  function fakeMicrophone() {
    const track = { stop: vi.fn() };
    const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [track] });
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
    vi.stubGlobal(
      'MediaRecorder',
      class {
        state = 'inactive';
        mimeType = 'audio/webm';
        ondataavailable: ((e: { data: Blob }) => void) | null = null;
        onstop: (() => void) | null = null;
        start() {
          this.state = 'recording';
        }
        stop() {
          this.state = 'inactive';
          queueMicrotask(() => {
            this.ondataavailable?.({ data: new Blob(['story'], { type: 'audio/webm' }) });
            this.onstop?.();
          });
        }
      },
    );
    return track;
  }
  type Saved = { id: string; stories?: Array<{ audio: { id: string } }> };
  const storiesOf = async (backend: MemoryBackend, id: string) => (await backend.getAll<Saved>('memories')).find((m) => m.id === id)?.stories ?? [];

  it('keeps a story told about a photo, even when they move on partway, and a helper can remove it', async () => {
    const track = fakeMicrophone();
    const { user, backend } = await unlockToSetup();
    goToHash('/memories/memory-beach?more=1');
    await user.click(await screen.findByRole('button', { name: 'Tell a story about this' }));
    await user.click(await screen.findByRole('button', { name: "I've finished" }));
    expect(await screen.findByRole('button', { name: /^My story from/ })).toBeInTheDocument();
    expect(track.stop).toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Tell a story about this' }));
    await screen.findByRole('button', { name: "I've finished" });
    await user.click(screen.getByRole('button', { name: 'My rose garden' }));
    await waitFor(async () => expect(await storiesOf(backend, 'memory-beach')).toHaveLength(2));
    expect(await storiesOf(backend, 'memory-garden')).toHaveLength(0);
    // The recordings are kept, not swept away as unused, and go into backups.
    const snapshot = await loadAppData(backend);
    const { media } = await collectBackup(backend, snapshot);
    for (const s of await storiesOf(backend, 'memory-beach')) expect(media.map((m) => m.id)).toContain(s.audio.id);

    goToHash('/setup/memories/memory-beach');
    await user.click((await screen.findAllByRole('button', { name: /^Remove story from/ }))[0]);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved');
    expect(await storiesOf(backend, 'memory-beach')).toHaveLength(1);
  });

  it('keeps what the person adds to their life story', async () => {
    fakeMicrophone();
    const { user, backend } = await unlockToSetup();
    goToHash('/you/story');
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Tell my story' }));
    await user.click(await screen.findByRole('button', { name: "I've finished" }));
    await user.click(await screen.findByRole('button', { name: "Stories I've told" }));
    expect(await screen.findByRole('button', { name: /^My story from/ })).toBeInTheDocument();
    const { profile } = await loadAppData(backend);
    expect(profile.chapters!.map((c) => c.stories?.length ?? 0)).toEqual([0, 1, 0, 0]);
    expect(await backend.getMedia(profile.chapters![1].stories![0].audio.id)).toBeTruthy();
  });

  it('says how to allow the microphone when the browser blocks it', async () => {
    const getUserMedia = vi.fn().mockRejectedValue(new DOMException('Permission denied', 'NotAllowedError'));
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
    vi.stubGlobal('MediaRecorder', class {});
    const { user } = await renderFresh();
    await quickSetup(user);
    await openHelper(user);
    await openGate(user);
    await user.click(await screen.findByRole('button', { name: 'Pages' }));
    await user.click(screen.getByRole('button', { name: /^About Ada/ }));
    await user.click(screen.getByRole('button', { name: 'Change Their own message' }));
    await user.click(screen.getByRole('button', { name: 'Record it' }));
    expect(await screen.findByText(/Allow the microphone for this site in the browser's settings/)).toBeInTheDocument();
  });
});

describe('when the phone won’t unlock (iPhone)', () => {
  it('shows the helper Apple’s own ways round it, on an iPhone only', async () => {
    const { user } = await unlockToSetup();
    await user.click(await screen.findByRole('button', { name: 'Settings' }));
    const row = () => screen.queryByRole('button', { name: /^If the iPhone won’t unlock/ });
    expect(row()).not.toBeInTheDocument();
    const platform = vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('ios');
    try {
      await user.click(screen.getByRole('button', { name: 'Overview' }));
      await user.click(screen.getByRole('button', { name: 'Settings' }));
      await user.click(row()!);
      expect(await screen.findByRole('heading', { name: 'If the iPhone won’t unlock' })).toBeInTheDocument();
      expect(screen.getByText(/4 wrong tries open help/)).toBeInTheDocument();
      expect(screen.getByText(/add Maya\.$/)).toBeInTheDocument();
    } finally {
      platform.mockRestore();
    }
  });
});

describe('lock-screen help (Android)', () => {
  afterEach(() => {
    Object.assign(lockHelp, { available: false, overLock: false, grant: true });
    lockHelp.setLockHelp.mockClear();
    lockHelp.requestUnlock.mockClear();
  });

  it('turns on for a real profile once setup finishes', async () => {
    lockHelp.available = true;
    const { user } = await renderFresh();
    await quickSetup(user);
    await waitFor(() => expect(lockHelp.setLockHelp).toHaveBeenLastCalledWith(true));
  });

  it('stays off for the sample family', async () => {
    lockHelp.available = true;
    await renderApp();
    await waitFor(() => expect(lockHelp.setLockHelp).toHaveBeenCalledWith(false));
    expect(lockHelp.setLockHelp).not.toHaveBeenCalledWith(true);
  });

  it('can be switched off, and turns itself back off if notifications are refused', async () => {
    lockHelp.available = true;
    lockHelp.grant = false;
    const { user } = await renderFresh();
    await quickSetup(user);
    await openHelper(user);
    await openGate(user);
    await user.click(await screen.findByRole('button', { name: 'Settings' }));
    await user.click(screen.getByRole('button', { name: /^Opening the app/ }));
    const toggle = () => screen.getByRole('switch', { name: 'Show “Tap for help”' });
    // Notifications were refused right after setup, so it is off, and says why once it's tried again.
    await waitFor(() => expect(toggle()).toHaveAttribute('aria-checked', 'false'));
    await user.click(toggle());
    expect(await screen.findByText(/allow notifications for RememberMe in the phone’s settings/)).toBeInTheDocument();
    expect(toggle()).toHaveAttribute('aria-checked', 'false');
    lockHelp.grant = true;
    await user.click(toggle());
    await waitFor(() => expect(toggle()).toHaveAttribute('aria-checked', 'true'));
    expect(lockHelp.setLockHelp).toHaveBeenLastCalledWith(true);
    await user.click(toggle());
    await waitFor(() => expect(lockHelp.setLockHelp).toHaveBeenLastCalledWith(false));
  });

  it('over the lock screen, shows only help, even when the in-app lock is off', async () => {
    const { user, backend } = await renderFresh();
    await quickSetup(user, { pin: null });
    cleanup();
    lockHelp.overLock = true;
    render(<App backend={backend} loader={loader} />);
    expect(await screen.findByRole('heading', { name: /^Need a hand/ })).toBeInTheDocument();
    for (const path of ['/today', '/lock', '/setup', '/family']) {
      goToHash(path);
      expect(screen.queryByRole('heading', { name: TODAY })).not.toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: /^Hello(?:, Peggy)?$/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: /’s phone$|^Helper PIN$/ })).not.toBeInTheDocument();
    }
    goToHash('/help');
    await user.click(screen.getByRole('button', { name: 'Try my numbers again' }));
    expect(lockHelp.requestUnlock).toHaveBeenCalled();
  });
});

describe("today's note", () => {
  afterEach(() => vi.useRealTimers());

  async function openNote(user: ReturnType<typeof userEvent.setup>) {
    await openHelper(user);
    await openGate(user);
    await user.click(await screen.findByRole('button', { name: 'Leave a note for today' }));
  }

  it('shows on Today, before unlock only when allowed, and goes away at its time', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 14, 9, 0));
    const note = "You're at the dentist. Maya will drive you home.";
    const { user } = await renderFresh();
    await quickSetup(user);
    await openNote(user);
    await user.type(screen.getByLabelText('Your note'), note);
    // It mentions no time, so it lasts the day until the helper chooses one.
    expect(screen.getByRole('radio', { name: 'The end of today' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: /^A time you choose/ }));
    fireEvent.change(screen.getByLabelText('What time?'), { target: { value: '11:30' } });
    expect(screen.getByRole('radio', { name: /^11:30 this morning/ })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Leave the note' }));
    await screen.findByText('Saved');

    goToHash('/today');
    expect(await screen.findByText(note)).toBeInTheDocument();
    // Not shown before unlock until the helper allows it.
    await lockNow(user);
    await user.click(screen.getByRole('button', { name: 'I need help' }));
    expect(screen.queryByText(note)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try my numbers again' }));
    await enterPin(user, '1357');
    await openNote(user);
    await user.click(screen.getByRole('switch', { name: 'Show it without their numbers' }));
    await user.click(screen.getByRole('button', { name: 'Save the note' }));
    await screen.findByText('Saved');
    goToHash('/today');
    await lockNow(user);
    await user.click(screen.getByRole('button', { name: 'I need help' }));
    expect(screen.getByText(note)).toBeInTheDocument();

    // At 11:30 it has ended.
    vi.setSystemTime(new Date(2026, 10, 14, 11, 30));
    goToHash('/help/home');
    goToHash('/help');
    expect(screen.queryByText(note)).not.toBeInTheDocument();
  });

  it('ends at the time it mentions, and stays ended when something else is saved later', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 14, 9, 0));
    const { user } = await renderFresh();
    await quickSetup(user);
    await openNote(user);
    await user.type(screen.getByLabelText('Your note'), 'Maya is coming at 11:30.');
    expect(screen.getByRole('radio', { name: /^11:30 this morning/ })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Leave the note' }));
    await screen.findByText('Saved');
    goToHash('/today');
    expect(await screen.findByText('Maya is coming at 11:30.')).toBeInTheDocument();

    // At noon the helper changes something else about the day.
    vi.setSystemTime(new Date(2026, 10, 14, 12, 0));
    goToHash('/setup/note');
    await openGate(user);
    // The old note is gone, and a new one starts empty.
    expect(await screen.findByLabelText('Your note')).toHaveValue('');
    goToHash('/setup/routine/reminder');
    await user.type(await screen.findByLabelText('The reminder'), 'Lunch at noon');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved');
    goToHash('/today');
    expect(await screen.findByRole('heading', { name: TODAY })).toBeInTheDocument();
    expect(screen.queryByText('Maya is coming at 11:30.')).not.toBeInTheDocument();
  });
});

describe('"I need…" board', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('opens from Help and shows a need full screen', async () => {
    const { user } = await renderFresh();
    await quickSetup(user);
    await user.click(screen.getByRole('button', { name: 'Help' }));
    await user.click(screen.getByRole('button', { name: /I need/ }));
    expect(screen.getByRole('heading', { name: 'I need…' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: "I'm cold" }));
    expect(screen.getByRole('heading', { name: "I'm cold" })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('button', { name: 'Toilet' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to help' }));
    expect(screen.getByRole('heading', { name: /^Need a hand/ })).toBeInTheDocument();
  });

  it('plays and replays need phrases from locked help, and stops on returning to the pictures', async () => {
    const { user } = await renderFresh();
    await quickSetup(user);
    await lockNow(user);
    await user.click(screen.getByRole('button', { name: 'I need help' }));
    await user.click(screen.getByRole('button', { name: /I need/ }));
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play');
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause');
    await user.click(screen.getByRole('button', { name: 'Too loud' }));
    expect(screen.getByRole('heading', { name: "It's too loud" })).toBeInTheDocument();
    expect(screen.getByText('Could you make it a little quieter, please?')).toBeInTheDocument();
    const clip = play.mock.instances[0] as unknown as HTMLAudioElement;
    expect(clip.src).toMatch(/\/needs\/loud\.mp3$/);
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
    fireEvent.ended(clip);
    await user.click(screen.getByRole('button', { name: 'Say it aloud' }));
    const replay = play.mock.instances[1] as unknown as HTMLAudioElement;
    expect(replay.src).toBe(clip.src);
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(pause.mock.instances).toContain(replay);
    await user.click(screen.getByRole('button', { name: 'Back to help' }));
    expect(screen.getByRole('heading', { name: /^Need a hand/ })).toBeInTheDocument();
    // Still locked.
    goToHash('/today');
    expect(screen.queryByRole('heading', { name: TODAY })).not.toBeInTheDocument();
  });

  it('uses device speech for the full request if its recording fails', async () => {
    const { user } = await renderApp();
    goToHash('/needs?from=help');
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(new Error('Audio unavailable'));
    class Utterance {
      constructor(readonly text: string) {}
    }
    const speak = vi.fn();
    vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
    vi.stubGlobal('speechSynthesis', { cancel: vi.fn(), speak });

    await user.click(screen.getByRole('button', { name: 'Thirsty' }));
    await waitFor(() =>
      expect(speak).toHaveBeenCalledWith(expect.objectContaining({
        text: "I'm thirsty. Could I have a drink, please?",
        lang: 'en-GB',
      })),
    );
    const utterance = speak.mock.calls[0][0] as SpeechSynthesisUtterance;
    act(() => utterance.onerror?.({} as SpeechSynthesisErrorEvent));
    expect(screen.getByRole('status')).toHaveTextContent('You can show someone this page.');
    expect(screen.getByRole('button', { name: 'Say it aloud' })).toBeInTheDocument();
  });

  it('offers a call for pain, worry and help, but not for every need', async () => {
    const { user } = await renderApp();
    // Locked: the sample family lets Maya be called before unlock.
    goToHash('/needs?from=help');
    await user.click(screen.getByRole('button', { name: "I'm cold" }));
    expect(screen.queryByRole('button', { name: /^Call/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: 'In pain' }));
    await user.click(screen.getByRole('button', { name: 'Call Maya' }));
    expect(screen.getByText('Calling…')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Maya' })).toBeInTheDocument();
  });

  it('while locked, offers no call unless a helper has allowed one', async () => {
    const { user } = await unlockToSetup();
    goToHash('/setup/privacy');
    await user.click(await screen.findByRole('radio', { name: /^Nothing personal/ }));
    await waitFor(() => expect(screen.getByRole('radio', { name: /^Nothing personal/ })).toBeChecked());
    goToHash('/needs?from=today');
    await user.click(screen.getByRole('button', { name: 'Please help me' }));
    expect(screen.getByRole('button', { name: 'Call Maya' })).toBeInTheDocument();
    goToHash('/today');
    await lockNow(user);
    goToHash('/needs?from=help');
    await user.click(screen.getByRole('button', { name: 'Please help me' }));
    expect(screen.queryByRole('button', { name: /^Call/ })).not.toBeInTheDocument();
  });

  it('offers their own buttons and says them aloud, but only after unlock', async () => {
    const { user } = await renderApp();
    goToHash('/needs?from=help');
    expect(screen.queryByRole('button', { name: "I'd like my glasses" })).not.toBeInTheDocument();
    goToHash('/needs/own-0?from=help');
    expect(screen.queryByText("I'd like my glasses")).not.toBeInTheDocument();
    goToHash('/lock');
    await enterPin(user, '2580');
    await screen.findByRole('heading', { name: TODAY });
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(readonly text: string) {} });
    const speak = vi.fn();
    vi.stubGlobal('speechSynthesis', { cancel: vi.fn(), speak });
    goToHash('/needs?from=today');
    await user.click(await screen.findByRole('button', { name: 'More things I need' }));
    await user.click(screen.getByRole('button', { name: "I'd like my glasses" }));
    expect(screen.getByRole('heading', { name: "I'd like my glasses" })).toBeInTheDocument();
    expect(speak).toHaveBeenCalledWith(expect.objectContaining({ text: "I'd like my glasses." }));
    // The phone's Back button returns to the pictures.
    act(() => window.history.back());
    expect(await screen.findByRole('heading', { name: 'I need…' })).toBeInTheDocument();
  });

  it('keeps the need visible with sound off', async () => {
    const { user } = await unlockToSetup();
    goToHash('/setup/words');
    const toggle = screen.getByRole('switch', { name: 'Read aloud buttons' });
    await user.click(toggle);
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));
    goToHash('/needs?from=today');
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play');
    await user.click(screen.getByRole('button', { name: 'Hungry' }));
    expect(screen.getByRole('heading', { name: "I'm hungry" })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Say it aloud|Stop/ })).not.toBeInTheDocument();
    expect(play).not.toHaveBeenCalled();
  });
});

describe('"Help me tell someone" card', () => {
  const DEFAULT = "I'm having trouble finding my way. Could you please help me?";

  it('shares nothing personal until the helper chooses, and works while locked', async () => {
    const { user } = await renderFresh();
    await quickSetup(user);
    await lockNow(user);
    await user.click(screen.getByRole('button', { name: 'I need help' }));
    await user.click(screen.getByRole('button', { name: 'Show someone a message' }));
    expect(screen.getByText(DEFAULT)).toBeInTheDocument();
    expect(screen.queryByText(/My name is/)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Call/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('heading', { name: /^Need a hand/ })).toBeInTheDocument();

    // The helper adds a message and the name.
    await user.click(screen.getByRole('button', { name: 'Try my numbers again' }));
    await enterPin(user, '1357');
    await openHelper(user);
    await openGate(user);
    goToHash('/setup/card');
    await user.type(screen.getByLabelText('The words'), 'I live nearby and I am lost.');
    expect(screen.queryByText('My name is Ada.')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved');
    goToHash('/setup/privacy/each');
    // Nobody to call yet, so only the name can be turned on.
    expect(screen.getAllByRole('switch')).toHaveLength(1);
    await user.click(screen.getByRole('switch', { name: 'Ada' }));
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Ada' })).toHaveAttribute('aria-checked', 'true'));

    goToHash('/today');
    await lockNow(user);
    await user.click(screen.getByRole('button', { name: 'I need help' }));
    await user.click(screen.getByRole('button', { name: 'Show someone a message' }));
    expect(screen.getByText('I live nearby and I am lost.')).toBeInTheDocument();
    expect(screen.getByText('My name is Ada.')).toBeInTheDocument();
  });

  it('asks a stranger to call the trusted person (sample family)', async () => {
    const { user } = await renderApp();
    await user.click(screen.getByRole('button', { name: 'I need help' }));
    await user.click(screen.getByRole('button', { name: 'Show someone a message' }));
    expect(screen.getByText('My name is Peggy.')).toBeInTheDocument();
    // Her relationship shows because it is allowed before unlock.
    expect(screen.getByText(/^Please call/)).toHaveTextContent('Please call my daughter Maya');
  });

  it('Nothing personal also clears the message a helper wrote, once they say yes', async () => {
    const { user, backend } = await unlockToSetup();
    goToHash('/setup/card');
    await user.type(screen.getByLabelText('The words'), 'Please help me find Maya.');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved');
    goToHash('/setup/privacy');
    await user.click(screen.getByRole('radio', { name: /^Nothing personal/ }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Show nothing personal' }));
    await waitFor(async () =>
      expect((await backend.getKV<{ helpCard: { message: string; name: boolean } }>('approvals'))?.helpCard).toEqual({
        message: '',
        name: false,
        contact: false,
        address: false,
      }),
    );
  });
});

describe('help card privacy (review fixes)', () => {
  async function saveAndWait(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Saved');
  }

  it("turns a card item off when its value is cleared, so a new value isn't shared", async () => {
    const { user } = await unlockToSetup();
    goToHash('/setup/privacy/each');
    await user.click(screen.getByRole('switch', { name: 'Address' }));
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Address' })).toHaveAttribute('aria-checked', 'true'));
    goToHash('/setup/home/address');
    await user.clear(screen.getByLabelText('The full address'));
    await saveAndWait(user);
    await user.click(screen.getByRole('button', { name: 'Change Address' }));
    await user.type(screen.getByLabelText('The full address'), '3 Oak Road');
    await saveAndWait(user);
    goToHash('/card');
    expect(screen.getByRole('heading', { name: DEFAULT_HELP_MESSAGE })).toBeInTheDocument();
    expect(screen.queryByText(/I live at/)).not.toBeInTheDocument();
  });

  it('says truthfully whether the address shows', async () => {
    const { user } = await unlockToSetup();
    goToHash('/setup/privacy');
    expect(screen.getByText(/Her address stays hidden/)).toBeInTheDocument();
    goToHash('/setup/privacy/each');
    await user.click(screen.getByRole('switch', { name: 'Address' }));
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Address' })).toHaveAttribute('aria-checked', 'true'));
    goToHash('/setup/privacy');
    expect(await screen.findByText(/Her address shows on her help message/)).toBeInTheDocument();
  });

  it('never calls it "nothing personal" while a message the helper wrote shows', async () => {
    const { user } = await renderFresh();
    await quickSetup(user);
    await openHelper(user);
    await openGate(user);
    goToHash('/setup/privacy');
    const nothing = () => screen.getByRole('radio', { name: /^Nothing personal/ });
    expect(nothing()).toBeChecked();
    goToHash('/setup/card');
    await user.type(screen.getByLabelText('The words'), 'Call Maya on 07700 900123');
    await saveAndWait(user);
    goToHash('/setup/privacy/each');
    expect(screen.getByText('Their help message always shows, in the words you wrote.')).toBeInTheDocument();
    goToHash('/setup/privacy');
    expect(nothing()).not.toBeChecked();
    await user.click(nothing());
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Show nothing personal' }));
    await waitFor(() => expect(nothing()).toBeChecked());
  });
});
