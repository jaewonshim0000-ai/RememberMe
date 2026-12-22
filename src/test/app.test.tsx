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

async function enterPin(user: ReturnType<typeof userEvent.setup>, digits: string) {
  for (const d of digits) {
    await user.click(screen.getByRole('button', { name: d }));
  }
  // The PIN is checked against a hash, which takes a moment.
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
  await screen.findByRole('heading', { name: 'Choose a helper PIN' });
  await enterPin(user, HELPER_PIN);
  await enterPin(user, HELPER_PIN);
  await user.type(await screen.findByLabelText('Preferred name'), name);
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByRole('heading', { name: 'Choose their PIN' });
  if (pin) {
    await enterPin(user, pin);
    await enterPin(user, pin);
  } else {
    await user.click(screen.getByRole('button', { name: "Don't use a PIN" }));
  }
  await screen.findByRole('heading', { name: 'Home' });
  await user.click(screen.getByRole('button', { name: 'Skip for now' }));
  await screen.findByRole('heading', { name: 'Someone they trust' });
  await user.click(screen.getByRole('button', { name: pin ? 'Skip for now' : 'Skip and finish' }));
  if (pin) {
    await screen.findByRole('heading', { name: 'Before unlock' });
    await user.click(screen.getByRole('button', { name: 'Finish' }));
  }
  await screen.findByRole('heading', { name: new RegExp(`(Good (morning|afternoon|evening)|It's night time), ${name}`) });
}

async function unlockToSetup() {
  const ctx = await renderApp();
  await ctx.user.click(screen.getByRole('button', { name: 'Sample family · PIN 2580' }));
  await ctx.user.click(await screen.findByRole('button', { name: 'Helper setup' }));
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
      expect(screen.getByRole('status')).toHaveTextContent("That PIN didn't match");
      expect(screen.getByRole('img', { name: '0 of 4 numbers entered' })).toBeInTheDocument();
    }
    await enterPin(user, '1111');
    expect(await screen.findByRole('heading', { name: 'Need a hand?' })).toBeInTheDocument();
    expect(screen.getByText(/Having trouble unlocking/)).toBeInTheDocument();
    for (const name of [/^Home/, /^Family/, /^You/, /^Routine/]) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
  });

  it('keeps the count after automatic help and does not reopen it', async () => {
    const { user } = await renderApp();
    for (let i = 0; i < 4; i++) await enterPin(user, '9999');
    await screen.findByRole('heading', { name: 'Need a hand?' });
    await user.click(screen.getByRole('button', { name: 'Try my numbers again' }));
    expect(screen.getByRole('heading', { name: /^Hello(?:, Peggy)?$/ })).toBeInTheDocument();
    await enterPin(user, '9999');
    expect(screen.getByRole('heading', { name: /^Hello(?:, Peggy)?$/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'I need help' })).toBeInTheDocument();
  });

  it('backspace, incomplete entries and opening help do not count', async () => {
    const { user } = await renderApp();
    await enterPin(user, '12');
    await user.click(screen.getByRole('button', { name: 'Delete last number' }));
    expect(screen.getByRole('img', { name: '1 of 4 numbers entered' })).toBeInTheDocument();
    act(() => {
      (document.activeElement as HTMLElement | null)?.blur();
    });
    await user.keyboard('{Enter}');
    expect(screen.getByRole('img', { name: '1 of 4 numbers entered' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Enter all 4 numbers');
    await user.click(screen.getByRole('button', { name: 'I need help' }));
    expect(screen.getByRole('heading', { name: 'Need a hand?' })).toBeInTheDocument();
    expect(screen.queryByText(/Having trouble unlocking/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try my numbers again' }));
    for (let i = 0; i < 3; i++) await enterPin(user, '1111');
    expect(screen.getByRole('heading', { name: /^Hello(?:, Peggy)?$/ })).toBeInTheDocument();
    await enterPin(user, '1111');
    expect(await screen.findByRole('heading', { name: 'Need a hand?' })).toBeInTheDocument();
  });

  it('accepts digits from a physical keyboard', async () => {
    const { user } = await renderApp();
    await user.keyboard('123');
    expect(screen.getByRole('img', { name: '3 of 4 numbers entered' })).toBeInTheDocument();
    await user.keyboard('4');
    await waitFor(() => expect(screen.queryByText(/Checking/)).not.toBeInTheDocument());
    expect(screen.getByRole('status')).toHaveTextContent("That PIN didn't match");
  });

  it('a correct PIN resets the count and opens the daily companion', async () => {
    const { user } = await renderApp();
    await enterPin(user, '1111');
    await enterPin(user, '2222');
    await enterPin(user, SAMPLE_PIN);
    expect(await screen.findByRole('heading', { name: /(Good (morning|afternoon|evening)|It's night time), Peggy/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lock' }));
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
    expect(screen.getByRole('button', { name: "Play Maya's message" })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: "Play Sam's message" })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Call Maya/ }));
    expect(screen.getByRole('heading', { name: 'Calling Maya' })).toBeInTheDocument();
    expect(screen.getByText('This is a demo. No real call is being made.')).toBeInTheDocument();
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
    expect(screen.queryByText(/07700/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'End call' }));
    expect(screen.getByRole('heading', { name: 'Family' })).toBeInTheDocument();
  });

  it('Home shows the cue but never the address', async () => {
    const { user } = await renderApp();
    await user.click(screen.getByRole('button', { name: 'I need help' }));
    await user.click(screen.getByRole('button', { name: /^Home/ }));
    expect(screen.getByText('My front door is blue, with red flowers on each side.')).toBeInTheDocument();
    expect(screen.getByText('Unlock the phone to see the full address in Home.')).toBeInTheDocument();
    expect(screen.queryByText(/Elm Street/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to help' }));
    expect(screen.getByRole('heading', { name: 'Need a hand?' })).toBeInTheDocument();
  });

  it('Routine shows the approved cue and You shows the preferred name', async () => {
    const { user } = await renderApp();
    await user.click(screen.getByRole('button', { name: 'I need help' }));
    await user.click(screen.getByRole('button', { name: /^Routine/ }));
    expect(screen.getByText('Lunch at noon')).toBeInTheDocument();
    // The cue is fixed text that shows all day, so it can't claim to be what's next.
    expect(screen.queryByText('Next up')).not.toBeInTheDocument();
    expect(screen.queryByText('Tea with Maya')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to help' }));
    await user.click(screen.getByRole('button', { name: /^You/ }));
    expect(screen.getByText('Your name is Peggy.')).toBeInTheDocument();
    expect(screen.queryByText(/taught piano/)).not.toBeInTheDocument();
    expect(screen.getByText('A message from Maya')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: "Play Maya's message" }));
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
    expect(screen.queryByText(/it's Sam, your son/)).not.toBeInTheDocument();
  });

  it('opening a private route while locked returns to help without showing it', async () => {
    await renderApp();
    for (const path of ['/home', '/family/contact-maya', '/setup/privacy', '/call/contact-maya', '/today']) {
      goToHash(path);
      expect(screen.getByRole('heading', { name: 'Need a hand?' })).toBeInTheDocument();
      expect(screen.getByText(/That's private until the phone is unlocked/)).toBeInTheDocument();
      expect(screen.queryByText(/Elm Street/)).not.toBeInTheDocument();
      expect(screen.queryByText(/07700/)).not.toBeInTheDocument();
      expect(window.location.hash).toBe('#/help');
    }
  });
});

describe('daily companion', () => {
  async function unlock() {
    const ctx = await renderApp();
    await ctx.user.click(screen.getByRole('button', { name: 'Sample family · PIN 2580' }));
    await screen.findByRole('heading', { name: /Good|night time/ });
    return ctx;
  }

  it('shows the full address only after unlock, and relocking starts fresh', async () => {
    const { user } = await unlock();
    await user.click(screen.getByRole('button', { name: /^Home/ }));
    expect(screen.getByText('14 Elm Street, Riverton RT4 2AB')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open in maps' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to Today' }));
    await user.click(screen.getByRole('button', { name: 'Lock' }));
    expect(screen.getByRole('heading', { name: /^Hello(?:, Peggy)?$/ })).toBeInTheDocument();
    goToHash('/home');
    expect(screen.queryByText(/Elm Street/)).not.toBeInTheDocument();
  });

  it('Family lists numbers and uses demo calls by default', async () => {
    const { user } = await unlock();
    await user.click(screen.getByRole('button', { name: /^Family/ }));
    expect(screen.getByText('07700 900123')).toBeInTheDocument();
    expect(screen.getByText('Priya')).toBeInTheDocument();
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
    await user.click(screen.getByRole('button', { name: /Call Sam/ }));
    expect(screen.getByRole('heading', { name: 'Calling Sam' })).toBeInTheDocument();
    expect(screen.getByText('This is a demo. No real call is being made.')).toBeInTheDocument();
  });

  it('steps through a guided routine and resumes where it was left', async () => {
    const { user } = await unlock();
    await user.click(screen.getByRole('button', { name: /^Routine/ }));
    await user.click(screen.getByRole('button', { name: /Get ready to go out/ }));
    expect(screen.getByText(/Step 1 of 4/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /green raincoat/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next step' }));
    expect(screen.getByText(/Step 2 of 4/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Hear it' }));
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next step' }));
    await user.click(screen.getByRole('button', { name: 'Finish for now' }));
    await user.click(await screen.findByRole('button', { name: /Paused at step 3 of 4/ }));
    expect(screen.getByText('Welcome back. You stopped at step 3 of 4.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Carry on from step 3' }));
    expect(screen.getByText(/Step 3 of 4/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next step' }));
    await user.click(screen.getByRole('button', { name: 'All done' }));
    expect(screen.getByRole('heading', { name: 'All done' })).toBeInTheDocument();
  });

  it('browses memories and plays a recording', async () => {
    const { user } = await unlock();
    goToHash('/memories');
    expect(screen.getByRole('heading', { name: 'Whitby beach, 1978' })).toBeInTheDocument();
    expect(screen.getByText('1 of 4')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Play the story' }));
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next photo' }));
    expect(screen.getByRole('heading', { name: 'My rose garden' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('heading', { name: 'Whitby beach, 1978' })).toBeInTheDocument();
  });

  it('explores memories by person and by heart, and on to the person', async () => {
    const { user } = await unlock();
    goToHash('/memories');
    const which = screen.getByRole('group', { name: 'Which photos' });
    expect(within(which).queryByRole('button', { name: 'Ones I love' })).not.toBeInTheDocument();
    await user.click(within(which).getByRole('button', { name: 'Sam' }));
    expect(screen.getByText('1 of 2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next photo' }));
    expect(screen.getByRole('heading', { name: 'Piano lessons' })).toBeInTheDocument();
    expect(screen.getByText('Which tunes do you love to play?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'I love this one' }));
    await user.click(await within(which).findByRole('button', { name: 'Ones I love' }));
    expect(screen.getByText('1 of 1')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'See Sam' }));
    expect(screen.getByRole('heading', { name: 'Sam' })).toBeInTheDocument();
    expect(screen.getByText('Still plays the piano you gave him.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Whitby beach, 1978' }));
    expect(screen.getByText('1 of 4')).toBeInTheDocument();
  });

  it('a helper can say who is in a photo and add facts about a person', async () => {
    const { user, backend } = await unlock();
    goToHash('/setup/memories/memory-garden');
    await user.click(within(await screen.findByRole('group', { name: 'Who is in it?' })).getByRole('button', { name: 'Priya' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByText('Saved');
    goToHash('/setup/family/contact-priya');
    await user.click(await screen.findByRole('button', { name: 'Add a fact' }));
    await user.type(screen.getByLabelText('Fact 3'), 'Has a dog called Moss.');
    fireEvent.change(screen.getByLabelText('Birthday (optional)'), { target: { value: '1988-05-06' } });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByText('Saved');
    goToHash('/family/contact-priya');
    expect(await screen.findByText('Has a dog called Moss.')).toBeInTheDocument();
    expect(screen.getByText(/^Birthday: /)).not.toHaveTextContent('1988');
    expect(screen.getByRole('button', { name: 'My rose garden' })).toBeInTheDocument();
    expect(JSON.stringify(await backend.getAll('contacts'))).toContain('Moss');
  });

  it('lists favourite music with its memory, and Play picks the song that plays', async () => {
    const { user } = await unlock();
    await user.click(screen.getByRole('button', { name: /Music/ }));
    expect(screen.getByRole('heading', { name: 'Music' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'The Riverside Waltz' })).toBeInTheDocument();
    expect(screen.getByText(/We danced to this at our wedding/)).toBeInTheDocument();
    expect(screen.getByText(/A slow, gentle waltz/)).toBeInTheDocument();
    // The first song started by itself after unlock.
    expect(await screen.findByRole('button', { name: 'Pause: The Riverside Waltz' })).toBeInTheDocument();
    expect(screen.getByText('Playing now')).toBeInTheDocument();
    // Choosing another song switches to it: still one song at a time.
    await user.click(screen.getByRole('button', { name: "Play: Peggy's lullaby" }));
    expect(await screen.findByRole('button', { name: "Pause: Peggy's lullaby" })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play: The Riverside Waltz' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: "Pause: Peggy's lullaby" }));
    expect(screen.getByRole('button', { name: "Play: Peggy's lullaby" })).toBeInTheDocument();
    expect(screen.queryByText('Playing now')).not.toBeInTheDocument();
    const unavailableSong = screen.getByRole('heading', { name: "Sunday hymns at St Mary's" }).closest('li')!;
    expect(within(unavailableSong).getByText('The music for this song hasn’t been added yet.')).toBeInTheDocument();
    expect(within(unavailableSong).queryByRole('button', { name: /Play/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to Today' }));
    expect(screen.getByRole('heading', { name: /Good|night time/ })).toBeInTheDocument();
  });

  it('You gathers every family voice message to remind the person who they are', async () => {
    const { user } = await unlock();
    await user.click(screen.getByRole('button', { name: /^You/ }));
    expect(screen.getByRole('heading', { name: 'Messages from my family' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: "Play Maya's message" })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: "Play Sam's message" })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: "Play Priya's message" })).not.toBeInTheDocument();
    expect(screen.getByText(/it's Sam, your son/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: "Play Sam's message" }));
    expect(screen.getAllByRole('button', { name: 'Stop' })).toHaveLength(1);
  });

  it('persistent Get help opens the four buttons with full views', async () => {
    const { user } = await unlock();
    await user.click(screen.getByRole('button', { name: 'Get help' }));
    expect(screen.getByRole('heading', { name: 'Need a hand?' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Home/ }));
    expect(screen.getByText('14 Elm Street, Riverton RT4 2AB')).toBeInTheDocument();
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
    await screen.findByRole('button', { name: 'Helper setup' });
    return ctx;
  };

  it('says it is night time at 2 am, not "Good morning"', async () => {
    vi.setSystemTime(new Date(2026, 10, 16, 2, 0));
    await unlock();
    expect(screen.getByRole('heading', { name: "It's night time, Peggy" })).toBeInTheDocument();
  });

  it('keeps what has just started on Today, marked Now', async () => {
    vi.setSystemTime(new Date(2026, 10, 16, 12, 10));
    await unlock();
    expect(screen.getByRole('region', { name: 'Now' })).toHaveTextContent('Lunch');
  });

  it('ticks off the plan, and never makes a passed meal look eaten', async () => {
    vi.setSystemTime(new Date(2026, 10, 16, 12, 10));
    const { user } = await unlock();
    await user.click(screen.getByRole('button', { name: "I've done this: Lunch" }));
    expect(await screen.findByRole('region', { name: 'Next up' })).toHaveTextContent('Tea with Maya');
    goToHash('/routine');
    const lunch = await screen.findByRole('button', { name: 'Done: Lunch' });
    expect(lunch).toHaveAttribute('aria-pressed', 'true');
    expect(lunch.closest('li')).toHaveTextContent(/Done at 12:10/);
    // Breakfast's time has passed, but nobody said it was eaten.
    const breakfast = screen.getByRole('button', { name: 'Done: Breakfast' });
    expect(breakfast).toHaveAttribute('aria-pressed', 'false');
    expect(breakfast.closest('li')).not.toHaveTextContent('Done at');
    expect(screen.queryByRole('button', { name: 'Done: Dinner' })).not.toBeInTheDocument();
    await user.click(lunch);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Done: Lunch' })).toHaveAttribute('aria-pressed', 'false'));
  });

  it("mentions a birthday on the day, and says when someone is next here", async () => {
    vi.setSystemTime(new Date(2027, 2, 14, 9, 0));
    const { user } = await unlock();
    await user.click(screen.getByRole('button', { name: /It's Maya's birthday today/ }));
    expect(screen.getByText("It's Maya's birthday today!")).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Next with Maya' })).toHaveTextContent(/Tea with Maya\s*today at/);
  });

  it('does not ask for a finished routine again the same day', async () => {
    vi.setSystemTime(new Date(2026, 10, 16, 10, 5));
    const { user } = await unlock();
    await user.click(screen.getByRole('button', { name: 'Start: Get ready to go out' }));
    for (let i = 0; i < 3; i++) await user.click(screen.getByRole('button', { name: 'Next step' }));
    await user.click(screen.getByRole('button', { name: 'All done' }));
    await user.click(screen.getAllByRole('button', { name: 'Back to Routine' })[0]);
    expect(await screen.findByRole('region', { name: 'Next up' })).toHaveTextContent('10:30');
    expect(screen.queryByRole('button', { name: 'Start: Get ready to go out' })).not.toBeInTheDocument();
  });

  it('shows a plan item only on the days the helper chose', async () => {
    vi.setSystemTime(new Date(2026, 10, 16, 14, 0)); // Monday
    const { user } = await unlock();
    expect(screen.getByRole('region', { name: 'Next up' })).toHaveTextContent('Tea with Maya');
    goToHash('/setup/routine');
    await user.click(await screen.findByText('Every day', { selector: '[aria-label="Days for Tea with Maya: Every day"]' }));
    const days = screen.getByRole('group', { name: 'Days for Tea with Maya' });
    await user.click(within(days).getByRole('button', { name: 'Thursday' }));
    expect(within(days).getByRole('button', { name: 'Every day' })).toHaveAttribute('aria-pressed', 'false');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByText('Saved');
    goToHash('/today');
    expect(await screen.findByRole('region', { name: 'Next up' })).toHaveTextContent('Dinner');
    goToHash('/family');
    vi.setSystemTime(new Date(2026, 10, 19, 14, 0)); // Thursday
    goToHash('/today');
    expect(await screen.findByRole('region', { name: 'Next up' })).toHaveTextContent('Tea with Maya');
  });

  it('keeps a routine to its days, but still lets the person start it on others', async () => {
    vi.setSystemTime(new Date(2026, 10, 16, 9, 30)); // Monday
    const { user } = await unlock();
    goToHash('/setup/routine/routine-go-out');
    await user.click(await screen.findByText('Every day', { selector: 'summary' }));
    await user.click(screen.getByRole('button', { name: 'Tuesday' }));
    await user.click(screen.getByRole('button', { name: 'Wednesday' }));
    await user.click(screen.getByRole('button', { name: 'Tuesday' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByText('Saved');
    goToHash('/setup/routine');
    expect(await screen.findByRole('button', { name: /Get ready to go out.*Wed$/ })).toBeInTheDocument();
    goToHash('/routine');
    expect(await screen.findByRole('region', { name: 'Next up' })).toHaveTextContent('Walk to the park');
    // Its time is for Wednesdays, so it isn't shown on a Monday.
    expect(screen.getByRole('button', { name: /Get ready to go out.*4 steps$/ })).toBeInTheDocument();
  });

  it('starts a routine from the beginning when it was paused on another day', async () => {
    vi.setSystemTime(new Date(2026, 10, 16, 9, 0));
    const { user } = await unlock();
    await user.click(screen.getByRole('button', { name: /^Routine/ }));
    await user.click(screen.getByRole('button', { name: /Get ready to go out.*4 steps/ }));
    await user.click(screen.getByRole('button', { name: 'Next step' }));
    await user.click(screen.getByRole('button', { name: 'Finish for now' }));
    const paused = await screen.findByRole('button', { name: /Paused at step 2 of 4/ });
    vi.setSystemTime(new Date(2026, 10, 17, 9, 0));
    await user.click(paused);
    expect(screen.getByText(/Step 1 of 4/)).toBeInTheDocument();
  });
});

describe('background music', () => {
  async function unlock() {
    const ctx = await renderApp();
    await ctx.user.click(screen.getByRole('button', { name: 'Sample family · PIN 2580' }));
    await screen.findByRole('heading', { name: /Good|night time/ });
    return ctx;
  }

  it('starts by itself after unlock and is controlled from the top-right corner', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play');
    try {
      const { user } = await renderApp();
      expect(screen.queryByRole('button', { name: /Background music/ })).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Sample family · PIN 2580' }));
      const corner = await screen.findByRole('button', { name: 'Background music playing: The Riverside Waltz' });
      expect(corner.nextElementSibling).toBe(screen.getByRole('button', { name: 'Get help' }));
      expect(play.mock.instances.some((el) => (el as unknown as HTMLMediaElement).src.startsWith('blob:'))).toBe(true);

      await user.click(corner);
      const dialog = screen.getByRole('dialog', { name: 'Music' });
      expect(within(dialog).getByText('Now playing')).toBeInTheDocument();
      expect(within(dialog).getByText('The Riverside Waltz')).toBeInTheDocument();
      expect(within(dialog).getByText(/We danced to this at our wedding/)).toBeInTheDocument();
      await user.click(within(dialog).getByRole('button', { name: 'Pause music' }));
      expect(within(dialog).getByRole('button', { name: 'Play music' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Background music paused: The Riverside Waltz' })).toBeInTheDocument();

      await user.click(within(dialog).getByRole('button', { name: 'Next song' }));
      expect(within(dialog).getByText("Peggy's lullaby")).toBeInTheDocument();
      await user.click(within(dialog).getByRole('button', { name: 'Play music' }));
      expect(await screen.findByRole('button', { name: "Background music playing: Peggy's lullaby" })).toBeInTheDocument();

      await user.click(within(dialog).getByRole('button', { name: 'See all songs' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Music' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: "Pause: Peggy's lullaby" })).toBeInTheDocument();
    } finally {
      play.mockRestore();
    }
  });

  it('steps aside for a voice message, and stops while the phone is locked', async () => {
    const { user } = await unlock();
    await screen.findByRole('button', { name: 'Background music playing: The Riverside Waltz' });
    await user.click(screen.getByRole('button', { name: /^You/ }));
    await user.click(screen.getByRole('button', { name: "Play Sam's message" }));
    expect(screen.getByRole('button', { name: 'Background music paused for now: The Riverside Waltz' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Stop' }));
    expect(await screen.findByRole('button', { name: 'Background music playing: The Riverside Waltz' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Back to Today' }));
    await user.click(screen.getByRole('button', { name: 'Lock' }));
    expect(screen.queryByRole('button', { name: /Background music/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'I need help' }));
    await user.click(screen.getByRole('button', { name: /^Family/ }));
    expect(screen.getByText('Maya')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Background music/ })).not.toBeInTheDocument();
    expect(screen.queryByText('The Riverside Waltz')).not.toBeInTheDocument();
    // A message ending while locked doesn't bring the music back.
    await user.click(screen.getByRole('button', { name: "Play Maya's message" }));
    await user.click(screen.getByRole('button', { name: 'Stop' }));

    goToHash('/lock');
    await user.click(screen.getByRole('button', { name: 'Sample family · PIN 2580' }));
    expect(await screen.findByRole('button', { name: 'Background music playing: The Riverside Waltz' })).toBeInTheDocument();
  });

  it('a pause lasts for the visit, and a helper can turn background music off', async () => {
    const { user } = await unlock();
    await user.click(await screen.findByRole('button', { name: /Background music playing/ }));
    await user.click(screen.getByRole('button', { name: 'Pause music' }));
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: 'Lock' }));
    await user.click(screen.getByRole('button', { name: 'Sample family · PIN 2580' }));
    expect(await screen.findByRole('button', { name: 'Background music paused: The Riverside Waltz' })).toBeInTheDocument();

    // Play again, then a helper turns background music off: it stops at once and stays off.
    await user.click(screen.getByRole('button', { name: /Background music paused/ }));
    await user.click(screen.getByRole('button', { name: 'Play music' }));
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await screen.findByRole('button', { name: /Background music playing/ });
    await user.click(screen.getByRole('button', { name: 'Helper setup' }));
    await user.click(screen.getByRole('button', { name: /^Music/ }));
    const toggle = screen.getByRole('switch', { name: 'Play music in the background' });
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    await user.click(toggle);
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));
    expect(screen.getByRole('button', { name: /Background music paused/ })).toBeInTheDocument();
    goToHash('/today');
    await user.click(screen.getByRole('button', { name: 'Lock' }));
    await user.click(screen.getByRole('button', { name: 'Sample family · PIN 2580' }));
    await screen.findByRole('heading', { name: /Good|night time/ });
    expect(screen.getByRole('button', { name: /Background music paused/ })).toBeInTheDocument();
  });
});

describe('setup and consent', () => {
  it('stopping an item removes it from the locked view immediately', async () => {
    const { user } = await unlockToSetup();
    await user.click(screen.getByRole('button', { name: /Before unlock/ }));
    const labels = ['Maya voice message', 'landmark cue', 'Maya name', 'relationship', 'Maya photo', 'a call button'];
    const toggles = labels.map((label) => screen.getByRole('switch', { name: `Show before unlock: ${label}` }));
    for (const toggle of toggles) expect(toggle).toHaveAttribute('aria-checked', 'true');
    act(() => {
      for (const toggle of toggles) fireEvent.click(toggle);
    });
    await waitFor(() => {
      for (const toggle of toggles) expect(toggle).toHaveAttribute('aria-checked', 'false');
    });

    goToHash('/today');
    await user.click(screen.getByRole('button', { name: 'Lock' }));
    await user.click(screen.getByRole('button', { name: 'I need help' }));
    await user.click(screen.getByRole('button', { name: /^Home/ }));
    expect(screen.queryByText(/My front door is blue/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to help' }));
    await user.click(screen.getByRole('button', { name: /^Family/ }));
    expect(screen.getByText(/No one has been chosen to show here yet/)).toBeInTheDocument();
    expect(screen.queryByText('Maya')).not.toBeInTheDocument();
  });

  it('new switches start off, and preview shows the draft before saving', async () => {
    const { user } = await unlockToSetup();
    await user.click(screen.getByRole('button', { name: /About you/ }));
    const voiceSwitch = screen.getByRole('switch', { name: /Show before unlock: voice message/ });
    expect(voiceSwitch).toHaveAttribute('aria-checked', 'false');
    await user.click(voiceSwitch);
    expect(voiceSwitch).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('You have changes that are not saved yet.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Preview locked view' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /^You/ }));
    expect(within(dialog).getByRole('button', { name: 'Play my message' })).toBeInTheDocument();
    // The preview looks exactly like the locked screen: no music button.
    expect(within(dialog).queryByRole('button', { name: /Background music/ })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));

    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
  });

  it('adding a person keeps every Show before unlock switch off', async () => {
    const { user } = await unlockToSetup();
    await user.click(screen.getByRole('button', { name: /^Family/ }));
    await user.click(screen.getByRole('button', { name: 'Add a person' }));
    await user.type(screen.getByLabelText('Name'), 'Ruth');
    await user.type(screen.getByLabelText('Phone number'), '07700 900999');
    for (const sw of screen.getAllByRole('switch', { name: /Show before unlock/ })) {
      expect(sw).toHaveAttribute('aria-checked', 'false');
    }
    expect(screen.getByRole('switch', { name: "Show before unlock: Ruth's voice message" })).toBeDisabled();
    expect(screen.getByText('A voice message from Ruth')).toBeInTheDocument();
    expect(screen.getByText(/Hi, it’s Ruth\. You’re Peggy, and you’re safe\./)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Relationship'), 'My niece');
    expect(screen.getByText(/Hi, it’s Ruth, your niece\. You’re Peggy/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to Family setup' }));
    expect(screen.getByText('Ruth')).toBeInTheDocument();
  });

  it('a helper can add a favourite song', async () => {
    const { user } = await unlockToSetup();
    await user.click(screen.getByRole('button', { name: /^Music/ }));
    await user.click(screen.getByRole('button', { name: 'Add a song' }));
    await user.type(screen.getByLabelText('Song name'), 'Blue Skies Over Riverton');
    await user.type(screen.getByLabelText('The memory it brings back (optional)'), 'Our first holiday.');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    goToHash('/music');
    expect(screen.getByRole('heading', { name: 'Blue Skies Over Riverton' })).toBeInTheDocument();
    expect(screen.getByText('Our first holiday.')).toBeInTheDocument();
  });

  it('erase everything returns to Welcome with nothing kept', async () => {
    const { user, backend } = await unlockToSetup();
    await user.click(screen.getByRole('button', { name: /Settings and reset/ }));
    await user.click(screen.getByRole('button', { name: 'Erase everything' }));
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
    await screen.findByRole('heading', { name: /Good|night time/ });

    setVisibility('hidden');
    vi.setSystemTime(Date.now() + 60_000);
    setVisibility('visible');
    expect(screen.getByRole('heading', { name: /Good|night time/ })).toBeInTheDocument();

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
    await user.click(screen.getByRole('button', { name: /Music/ }));
    expect(screen.getByText('No favourite music has been added yet. A helper can add songs in Helper setup.')).toBeInTheDocument();
    goToHash('/today');
    await user.click(screen.getByRole('button', { name: 'Lock' }));
    expect(screen.queryByRole('button', { name: 'Sample family · PIN 2580' })).not.toBeInTheDocument();
    await enterPin(user, '2580');
    expect(screen.getByRole('status')).toHaveTextContent("That PIN didn't match");
    await enterPin(user, '1357');
    expect(await screen.findByRole('heading', { name: /(Good .*|It's night time), Ada/ })).toBeInTheDocument();
  });

  it('without a PIN, opens straight to Today, now, next time and after time away', async () => {
    const { user, backend } = await renderFresh();
    await quickSetup(user, { pin: null });
    expect(screen.queryByRole('button', { name: 'Lock' })).not.toBeInTheDocument();
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      setVisibility('hidden');
      vi.setSystemTime(Date.now() + 6 * 60_000);
      setVisibility('visible');
      expect(screen.getByRole('heading', { name: /(Good .*|It's night time), Ada/ })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
      Reflect.deleteProperty(document, 'visibilityState');
    }
    cleanup();
    render(<App backend={backend} loader={loader} />);
    expect(await screen.findByRole('heading', { name: /(Good .*|It's night time), Ada/ })).toBeInTheDocument();
  });

  it('resumes at the same step after closing the app', async () => {
    const { user, backend } = await renderFresh();
    await user.click(screen.getByRole('button', { name: 'Set up for someone' }));
    await enterPin(user, HELPER_PIN);
    await enterPin(user, HELPER_PIN);
    await user.type(await screen.findByLabelText('Preferred name'), 'Ada');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('heading', { name: 'Choose their PIN' });
    cleanup();
    render(<App backend={backend} loader={loader} />);
    expect(await screen.findByRole('heading', { name: 'Choose their PIN' })).toBeInTheDocument();
    expect(screen.getByText('Step 3 of 6')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByLabelText('Preferred name')).toHaveValue('Ada');
  });

  it('asks for a number for a named trusted person, and Back then Next never adds them twice', async () => {
    const { user, backend } = await renderFresh();
    await user.click(screen.getByRole('button', { name: 'Set up for someone' }));
    await enterPin(user, HELPER_PIN);
    await enterPin(user, HELPER_PIN);
    await user.type(await screen.findByLabelText('Preferred name'), 'Ada');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('heading', { name: 'Choose their PIN' });
    await enterPin(user, '1357');
    await enterPin(user, '1357');
    await user.click(await screen.findByRole('button', { name: 'Skip for now' }));
    await user.type(await screen.findByLabelText('Name'), 'Maya');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Add a phone number');
    await user.type(screen.getByLabelText('Phone number'), '07700900123');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('heading', { name: 'Before unlock' });
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByLabelText('Name')).toHaveValue('Maya');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('heading', { name: 'Before unlock' });
    await user.click(screen.getByRole('switch', { name: "Maya's name" }));
    await user.click(screen.getByRole('button', { name: 'Finish' }));
    await screen.findByRole('heading', { name: /(Good .*|It's night time), Ada/ });
    expect(await backend.getAll('contacts')).toHaveLength(1);
    expect((await backend.getKV<{ contact: { id: string; name: boolean } }>('approvals'))?.contact.name).toBe(true);
    // A number typed without spaces is shown spaced, so it's easier to read.
    goToHash('/family');
    expect(screen.getByText('07700 900123')).toBeInTheDocument();

    // Calling is real: the button hands the number to the phone's dialer, never a demo screen.
    const [maya] = await backend.getAll<{ id: string }>('contacts');
    goToHash(`/call/${maya.id}`);
    expect(screen.queryByText(/This is a demo/)).not.toBeInTheDocument();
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
    expect(await screen.findByRole('heading', { name: /(Good .*|It's night time), Peggy/ })).toBeInTheDocument();
  });
});

describe('helper gate', () => {
  afterEach(() => vi.useRealTimers());

  it('asks for the helper PIN, waits after 5 wrong tries, then stays open for 10 minutes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const { user } = await renderFresh();
    await quickSetup(user);
    await user.click(screen.getByRole('button', { name: 'Helper setup' }));
    expect(screen.getByRole('heading', { name: 'Enter the helper PIN' })).toBeInTheDocument();
    for (let i = 0; i < 4; i++) await enterPin(user, '111111');
    expect(screen.getByRole('status')).toHaveTextContent("That isn't the helper PIN.");
    await enterPin(user, '111111');
    expect(screen.getByText(/Try again in 30 seconds/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '2' })).toBeDisabled();

    vi.setSystemTime(Date.now() + 30_000);
    await waitFor(() => expect(screen.getByRole('button', { name: '2' })).toBeEnabled(), { timeout: 2500 });
    await enterPin(user, HELPER_PIN);
    expect(await screen.findByRole('heading', { name: 'Helper setup' })).toBeInTheDocument();

    // Moving between setup pages doesn't ask again.
    goToHash('/setup/settings');
    expect(screen.getByRole('heading', { name: 'Settings and reset' })).toBeInTheDocument();
    goToHash('/setup');
    expect(screen.getByRole('heading', { name: 'Helper setup' })).toBeInTheDocument();

    vi.setSystemTime(Date.now() + 10 * 60_000);
    // The next tap in Helper setup finds the window closed and shows the gate.
    await user.click(screen.getByRole('button', { name: 'Back to Today' }));
    expect(screen.getByRole('heading', { name: 'Enter the helper PIN' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('heading', { name: /Good|night time/ })).toBeInTheDocument();
  });

  it("asks for the helper PIN every time someone comes from the person's screens", async () => {
    const { user } = await renderFresh();
    await quickSetup(user);
    await user.click(screen.getByRole('button', { name: 'Helper setup' }));
    await enterPin(user, HELPER_PIN);
    expect(await screen.findByRole('heading', { name: 'Helper setup' })).toBeInTheDocument();
    // Leaving for Today closes Helper setup, so coming straight back asks again.
    await user.click(screen.getByRole('button', { name: 'Back to Today' }));
    await user.click(screen.getByRole('button', { name: 'Helper setup' }));
    expect(screen.getByRole('heading', { name: 'Enter the helper PIN' })).toBeInTheDocument();
    // The same when leaving by typing an address.
    await enterPin(user, HELPER_PIN);
    await screen.findByRole('heading', { name: 'Helper setup' });
    goToHash('/music');
    goToHash('/setup');
    expect(screen.getByRole('heading', { name: 'Enter the helper PIN' })).toBeInTheDocument();
  });

  it('Cancel returns to Today without opening setup', async () => {
    const { user } = await renderFresh();
    await quickSetup(user);
    await user.click(screen.getByRole('button', { name: 'Helper setup' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('heading', { name: /Good|night time/ })).toBeInTheDocument();
  });

  it('a forgotten helper PIN can only lead to erasing, after two confirmations', async () => {
    const { user, backend } = await renderFresh();
    await quickSetup(user);
    await user.click(screen.getByRole('button', { name: 'Helper setup' }));
    await user.click(screen.getByRole('button', { name: 'Forgot the helper PIN?' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Erase everything' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Erase everything' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Yes, erase everything' }));
    expect(await screen.findByRole('heading', { name: 'RememberMe' })).toBeInTheDocument();
    expect((await backend.getKV<{ preferredName: string }>('profile'))?.preferredName).toBe('');
  });

  it('the sample family skips the gate', async () => {
    const { user } = await renderApp();
    await user.click(screen.getByRole('button', { name: 'Sample family · PIN 2580' }));
    await user.click(await screen.findByRole('button', { name: 'Helper setup' }));
    expect(screen.getByRole('heading', { name: 'Helper setup' })).toBeInTheDocument();
  });
});

describe('PIN settings', () => {
  async function toSettings(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('button', { name: 'Helper setup' }));
    await enterPin(user, HELPER_PIN);
    await user.click(await screen.findByRole('button', { name: /Settings and reset/ }));
  }

  it('changes their PIN only when both entries match', async () => {
    const { user } = await renderFresh();
    await quickSetup(user);
    await toSettings(user);
    await user.click(screen.getByRole('button', { name: 'Change their PIN' }));
    const dialog = screen.getByRole('dialog');
    await enterPin(user, '1111');
    await enterPin(user, '2222');
    expect(within(dialog).getByRole('status')).toHaveTextContent("Those didn't match");
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    goToHash('/today');
    await user.click(screen.getByRole('button', { name: 'Lock' }));
    await enterPin(user, '1357');
    expect(await screen.findByRole('heading', { name: /Good|night time/ })).toBeInTheDocument();

    await toSettings(user);
    await user.click(screen.getByRole('button', { name: 'Change their PIN' }));
    await enterPin(user, '9999');
    await enterPin(user, '9999');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    goToHash('/today');
    await user.click(screen.getByRole('button', { name: 'Lock' }));
    await enterPin(user, '1357');
    expect(screen.getByRole('status')).toHaveTextContent("That PIN didn't match");
    await enterPin(user, '9999');
    expect(await screen.findByRole('heading', { name: /Good|night time/ })).toBeInTheDocument();
  });

  it('turning the PIN off removes the Lock button', async () => {
    const { user } = await renderFresh();
    await quickSetup(user);
    await toSettings(user);
    await user.click(screen.getByRole('switch', { name: 'Ask for a PIN to open RememberMe' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Turn off the PIN' }));
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Ask for a PIN to open RememberMe' })).toHaveAttribute('aria-checked', 'false'));
    goToHash('/today');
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
      await user.click(screen.getByRole('button', { name: 'Helper setup' }));
      await enterPin(user, HELPER_PIN);
      expect(await screen.findByText(/No backup yet/)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /Settings and reset/ }));
      expect(screen.getByText('Last backup: never')).toBeInTheDocument();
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
      expect(screen.queryByText('Last backup: never')).not.toBeInTheDocument();
      cleanup();

      // A new phone.
      const { user: user2 } = await renderFresh(new MemoryBackend());
      await user2.click(screen.getByRole('button', { name: 'Restore from a backup' }));
      const restore = screen.getByRole('dialog');
      await user2.upload(within(restore).getByLabelText('Backup file'), new File([saved!], 'RememberMe-backup.fpbackup'));
      await user2.type(within(restore).getByLabelText('Backup password'), 'wrong-password');
      await user2.click(within(restore).getByRole('button', { name: 'Restore' }));
      expect(await within(restore).findByText("That password didn't open this backup.", {}, { timeout: 4000 })).toBeInTheDocument();
      await user2.clear(within(restore).getByLabelText('Backup password'));
      await user2.type(within(restore).getByLabelText('Backup password'), 'riverton-2026');
      await user2.click(within(restore).getByRole('button', { name: 'Restore' }));
      expect(await screen.findByRole('heading', { name: /^Hello(?:, Peggy)?$/ }, { timeout: 4000 })).toBeInTheDocument();
      await enterPin(user2, '1357');
      expect(await screen.findByRole('heading', { name: /(Good .*|It's night time), Ada/ })).toBeInTheDocument();
    } finally {
      createUrl.mockRestore();
      click.mockRestore();
    }
  });

  it('the sample family offers no backup', async () => {
    const { user } = await unlockToSetup();
    expect(screen.queryByText(/No backup yet/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Settings and reset/ }));
    expect(screen.queryByRole('button', { name: 'Save a backup' })).not.toBeInTheDocument();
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
    expect(screen.queryByText(/Nothing here is real/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sample family · PIN 2580' }));
    await screen.findByRole('heading', { name: /Good|night time/ });
    expect(screen.getByText('Sample family. Nothing here is real.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Set up for real' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove the sample family' }));
    expect(await screen.findByRole('heading', { name: 'Choose a helper PIN' })).toBeInTheDocument();
    expect(await backend.getAll('contacts')).toEqual([]);
  });

  it('Settings no longer offers demo calls or the demo profile', async () => {
    const { user } = await unlockToSetup();
    await user.click(screen.getByRole('button', { name: /Settings and reset/ }));
    expect(screen.queryByText(/Demo call \(recommended/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Restore the demo profile/ })).not.toBeInTheDocument();
  });

  it('Before unlock says when the lock is off', async () => {
    const { user } = await renderFresh();
    await quickSetup(user, { pin: null });
    await user.click(screen.getByRole('button', { name: 'Helper setup' }));
    await enterPin(user, HELPER_PIN);
    await user.click(await screen.findByRole('button', { name: /Before unlock/ }));
    expect(screen.getByText(/The lock is off, so nothing here is used right now/)).toBeInTheDocument();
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
    await user.click(screen.getByRole('button', { name: 'Helper setup' }));
    await enterPin(user, HELPER_PIN);
    await user.click(await screen.findByRole('button', { name: /Settings and reset/ }));
    await user.click(screen.getByRole('button', { name: 'Restore a backup' }));
    const dialog = screen.getByRole('dialog');
    await user.upload(within(dialog).getByLabelText('Backup file'), new File([file], 'b.fpbackup'));
    await user.type(within(dialog).getByLabelText('Backup password'), 'riverton-2026');
    await user.click(within(dialog).getByRole('button', { name: 'Restore' }));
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
      await user.click(screen.getByRole('button', { name: 'Helper setup' }));
      await enterPin(user, HELPER_PIN);
      await user.click(await screen.findByRole('button', { name: /Settings and reset/ }));
      vi.setSystemTime(Date.now() + 10 * 60_000);
      await user.click(screen.getByRole('button', { name: 'Change helper PIN' }));
      expect(screen.getByRole('heading', { name: 'Enter the helper PIN' })).toBeInTheDocument();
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
    for (const tile of [/^Home/, /^Family/, /^You/, /^Memories/, /^Music/, /^Routine/]) {
      goToHash('/today');
      await user.click(screen.getByRole('button', { name: tile }));
      expect(screen.queryByRole('button', { name: /in Helper setup/ })).not.toBeInTheDocument();
    }
    // On Routine: "nothing planned" is said once, in Next up.
    expect(screen.getAllByText('Nothing is planned for today.')).toHaveLength(1);
    expect(screen.getByText('A helper can plan the day in Helper setup.')).toBeInTheDocument();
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
    goToHash('/memories');
    await user.click(await screen.findByRole('button', { name: 'Tell a story about this' }));
    await user.click(await screen.findByRole('button', { name: "I've finished" }));
    expect(await screen.findByText('Your story is saved here.')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /^Your story from/ })).toBeInTheDocument();
    expect(track.stop).toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Tell a story about this' }));
    await screen.findByRole('button', { name: "I've finished" });
    await user.click(screen.getByRole('button', { name: 'Next photo' }));
    await waitFor(async () => expect(await storiesOf(backend, 'memory-beach')).toHaveLength(2));
    expect(await storiesOf(backend, 'memory-garden')).toHaveLength(0);
    // The recordings are kept, not swept away as unused, and go into backups.
    const snapshot = await loadAppData(backend);
    const { media } = await collectBackup(backend, snapshot);
    for (const s of await storiesOf(backend, 'memory-beach')) expect(media.map((m) => m.id)).toContain(s.audio.id);

    goToHash('/setup/memories/memory-beach');
    await user.click((await screen.findAllByRole('button', { name: /^Remove story from/ }))[0]);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByText('Saved');
    expect(await storiesOf(backend, 'memory-beach')).toHaveLength(1);
  });

  it('says how to allow the microphone when the browser blocks it', async () => {
    const getUserMedia = vi.fn().mockRejectedValue(new DOMException('Permission denied', 'NotAllowedError'));
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
    vi.stubGlobal('MediaRecorder', class {});
    const { user } = await renderFresh();
    await quickSetup(user);
    await user.click(screen.getByRole('button', { name: 'Helper setup' }));
    await enterPin(user, HELPER_PIN);
    await user.click(await screen.findByRole('button', { name: /About you/ }));
    await user.click(screen.getByRole('button', { name: 'Record' }));
    expect(await screen.findByText(/Allow the microphone for this site in the browser's settings/)).toBeInTheDocument();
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
    await user.click(screen.getByRole('button', { name: 'Helper setup' }));
    await enterPin(user, HELPER_PIN);
    await user.click(await screen.findByRole('button', { name: /Settings and reset/ }));
    const toggle = () => screen.getByRole('switch', { name: 'Get help from the lock screen' });
    // Notifications were refused right after setup, so it is off, with a note saying why.
    await waitFor(() => expect(toggle()).toHaveAttribute('aria-checked', 'false'));
    expect(screen.getByText(/allow notifications for RememberMe in the phone's settings/)).toBeInTheDocument();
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
    expect(await screen.findByRole('heading', { name: 'Need a hand?' })).toBeInTheDocument();
    for (const path of ['/today', '/lock', '/setup', '/family']) {
      goToHash(path);
      expect(screen.queryByRole('heading', { name: /Good|night time/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: /^Hello(?:, Peggy)?$/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Helper setup' })).not.toBeInTheDocument();
    }
    goToHash('/help');
    await user.click(screen.getByRole('button', { name: 'Try my numbers again' }));
    expect(lockHelp.requestUnlock).toHaveBeenCalled();
  });
});

describe("today's note", () => {
  afterEach(() => vi.useRealTimers());

  async function openRoutineSetup(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: 'Helper setup' }));
    await enterPin(user, HELPER_PIN);
    await user.click(await screen.findByRole('button', { name: /^Routine/ }));
  }

  it('shows on Today, before unlock only when allowed, and goes away at its time', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 14, 9, 0));
    const note = "You're at the dentist. Maya will drive you home.";
    const { user } = await renderFresh();
    await quickSetup(user);
    await openRoutineSetup(user);
    await user.type(screen.getByLabelText('A note for today'), note);
    fireEvent.change(screen.getByLabelText('Show until'), { target: { value: '11:30' } });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(screen.queryByText('Saving…')).not.toBeInTheDocument());

    goToHash('/today');
    expect(await screen.findByText(note)).toBeInTheDocument();
    // Not shown before unlock until the helper allows it.
    await user.click(screen.getByRole('button', { name: 'Lock' }));
    await user.click(screen.getByRole('button', { name: 'I need help' }));
    expect(screen.queryByText(note)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try my numbers again' }));
    await enterPin(user, '1357');
    await openRoutineSetup(user);
    await user.click(screen.getByRole('switch', { name: 'Show before unlock: note for today' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(screen.queryByText('Saving…')).not.toBeInTheDocument());
    goToHash('/today');
    await user.click(await screen.findByRole('button', { name: 'Lock' }));
    await user.click(screen.getByRole('button', { name: 'I need help' }));
    expect(screen.getByText(note)).toBeInTheDocument();

    // At 11:30 it has ended.
    vi.setSystemTime(new Date(2026, 10, 14, 11, 30));
    goToHash('/help/home');
    goToHash('/help');
    expect(screen.queryByText(note)).not.toBeInTheDocument();
  });

  it('stays ended when the Routine page is saved again later', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 14, 9, 0));
    const { user } = await renderFresh();
    await quickSetup(user);
    await openRoutineSetup(user);
    await user.type(screen.getByLabelText('A note for today'), 'Maya is coming at 11.');
    fireEvent.change(screen.getByLabelText('Show until'), { target: { value: '11:30' } });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(screen.queryByText('Saving…')).not.toBeInTheDocument());

    // At noon the helper edits something else on the page and saves.
    vi.setSystemTime(new Date(2026, 10, 14, 12, 0));
    // Hours later the helper window has closed, so the helper PIN is asked again.
    goToHash('/setup/routine');
    await enterPin(user, HELPER_PIN);
    expect(await screen.findByText(/This note ended at/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Reminder for the locked screen'), 'Lunch at noon');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(screen.queryByText('Saving…')).not.toBeInTheDocument());
    goToHash('/today');
    expect(await screen.findByRole('heading', { name: /Good|night time/ })).toBeInTheDocument();
    expect(screen.queryByText('Maya is coming at 11.')).not.toBeInTheDocument();
  });
});

describe('"I need…" board', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('opens from Today and shows a need full screen', async () => {
    const { user } = await renderFresh();
    await quickSetup(user);
    await user.click(screen.getByRole('button', { name: /I need/ }));
    expect(screen.getByRole('heading', { name: 'I need…' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: "I'm cold" }));
    expect(screen.getByRole('heading', { name: "I'm cold" })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to the pictures' }));
    expect(screen.getByRole('button', { name: 'I need the toilet' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to Today' }));
    expect(screen.getByRole('heading', { name: /Good|night time/ })).toBeInTheDocument();
  });

  it('plays and replays need phrases from locked help, and stops on returning to the pictures', async () => {
    const { user } = await renderFresh();
    await quickSetup(user);
    await user.click(screen.getByRole('button', { name: 'Lock' }));
    await user.click(screen.getByRole('button', { name: 'I need help' }));
    await user.click(screen.getByRole('button', { name: /I need/ }));
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play');
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause');
    await user.click(screen.getByRole('button', { name: "It's too loud" }));
    expect(screen.getByRole('heading', { name: "It's too loud" })).toBeInTheDocument();
    expect(screen.getByText('Could you make it a little quieter, please?')).toBeInTheDocument();
    const clip = play.mock.instances[0] as unknown as HTMLAudioElement;
    expect(clip.src).toMatch(/\/needs\/loud\.mp3$/);
    expect(screen.getByRole('button', { name: 'Stop speaking' })).toBeInTheDocument();
    fireEvent.ended(clip);
    await user.click(screen.getByRole('button', { name: 'Say it again' }));
    const replay = play.mock.instances[1] as unknown as HTMLAudioElement;
    expect(replay.src).toBe(clip.src);
    await user.click(screen.getByRole('button', { name: 'Back to the pictures' }));
    expect(pause.mock.instances).toContain(replay);
    await user.click(screen.getByRole('button', { name: 'Back to help' }));
    expect(screen.getByRole('heading', { name: 'Need a hand?' })).toBeInTheDocument();
    // Still locked.
    goToHash('/today');
    expect(screen.queryByRole('heading', { name: /Good|night time/ })).not.toBeInTheDocument();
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

    await user.click(screen.getByRole('button', { name: "I'm thirsty" }));
    await waitFor(() =>
      expect(speak).toHaveBeenCalledWith(expect.objectContaining({
        text: "I'm thirsty. Could I have a drink, please?",
        lang: 'en-GB',
      })),
    );
    const utterance = speak.mock.calls[0][0] as SpeechSynthesisUtterance;
    act(() => utterance.onerror?.({} as SpeechSynthesisErrorEvent));
    expect(screen.getByRole('status')).toHaveTextContent('You can show someone this screen.');
    expect(screen.getByRole('button', { name: 'Say it again' })).toBeInTheDocument();
  });

  it('keeps the need visible with sound off', async () => {
    const { user } = await unlockToSetup();
    goToHash('/setup/settings');
    const toggle = screen.getByRole('switch', { name: 'Show Read aloud buttons' });
    await user.click(toggle);
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));
    goToHash('/needs?from=today');
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play');
    await user.click(screen.getByRole('button', { name: "I'm hungry" }));
    expect(screen.getByRole('heading', { name: "I'm hungry" })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Say it again|Stop speaking/ })).not.toBeInTheDocument();
    expect(play).not.toHaveBeenCalled();
  });
});

describe('"Help me tell someone" card', () => {
  const DEFAULT = "I'm having trouble finding my way. Could you please help me?";

  it('shares nothing personal until the helper chooses, and works while locked', async () => {
    const { user } = await renderFresh();
    await quickSetup(user);
    await user.click(screen.getByRole('button', { name: 'Lock' }));
    await user.click(screen.getByRole('button', { name: 'I need help' }));
    await user.click(screen.getByRole('button', { name: 'Show someone a message' }));
    expect(screen.getByText(DEFAULT)).toBeInTheDocument();
    expect(screen.queryByText(/My name is/)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Call/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('heading', { name: 'Need a hand?' })).toBeInTheDocument();

    // The helper adds a message and the name.
    await user.click(screen.getByRole('button', { name: 'Try my numbers again' }));
    await enterPin(user, '1357');
    await user.click(await screen.findByRole('button', { name: 'Helper setup' }));
    await enterPin(user, HELPER_PIN);
    await user.click(await screen.findByRole('button', { name: /^Help card/ }));
    // Nobody to call yet, so that switch can't be turned on.
    expect(screen.getByRole('switch', { name: 'Who to call' })).toBeDisabled();
    await user.type(screen.getByLabelText('Message'), 'I live nearby and I am lost.');
    await user.click(screen.getByRole('switch', { name: 'Their name' }));
    expect(screen.getByText('My name is Ada.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(screen.queryByText('Saving…')).not.toBeInTheDocument());

    // Before unlock lists it.
    goToHash('/setup/privacy');
    expect(screen.getByRole('switch', { name: 'Show before unlock: Help card: their name' })).toHaveAttribute('aria-checked', 'true');

    goToHash('/today');
    await user.click(await screen.findByRole('button', { name: 'Lock' }));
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
    expect(screen.getByText('Please call Maya.')).toBeInTheDocument();
  });

  it('Stop showing everything also clears the card message', async () => {
    const { user, backend } = await unlockToSetup();
    await user.click(screen.getByRole('button', { name: /^Help card/ }));
    await user.type(screen.getByLabelText('Message'), 'Please help me find Maya.');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(screen.queryByText('Saving…')).not.toBeInTheDocument());
    goToHash('/setup/privacy');
    await user.click(screen.getByRole('button', { name: 'Stop showing everything' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Stop showing everything' }));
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
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(screen.queryByText('Saving…')).not.toBeInTheDocument());
  }

  it("turns a card item off when its value is cleared, so a new value isn't shared", async () => {
    const { user } = await unlockToSetup();
    await user.click(screen.getByRole('button', { name: /^Help card/ }));
    await user.click(screen.getByRole('switch', { name: 'Home address' }));
    await saveAndWait(user);
    goToHash('/setup/home');
    await user.clear(screen.getByLabelText('Full address'));
    await saveAndWait(user);
    await user.type(screen.getByLabelText('Full address'), '3 Oak Road');
    await saveAndWait(user);
    goToHash('/card');
    expect(screen.getByRole('heading', { name: DEFAULT_HELP_MESSAGE })).toBeInTheDocument();
    expect(screen.queryByText(/I live at/)).not.toBeInTheDocument();
  });

  it('the Home page no longer promises the address never shows before unlock', async () => {
    const { user } = await unlockToSetup();
    await user.click(screen.getByRole('button', { name: /^Home/ }));
    expect(screen.queryByText(/never shown before unlock/)).not.toBeInTheDocument();
    expect(screen.getByText(/only on the help card/)).toBeInTheDocument();
  });

  it('lists a custom card message on the Before unlock page', async () => {
    const { user } = await renderFresh();
    await quickSetup(user);
    await user.click(screen.getByRole('button', { name: 'Helper setup' }));
    await enterPin(user, HELPER_PIN);
    await user.click(await screen.findByRole('button', { name: /^Help card/ }));
    await user.type(screen.getByLabelText('Message'), 'Call Maya on 07700 900123');
    await saveAndWait(user);
    goToHash('/setup/privacy');
    const message = screen.getByRole('switch', { name: 'Show before unlock: Help card: your message' });
    expect(message).toHaveAttribute('aria-checked', 'true');
    expect(screen.queryByText(/Nothing is shown before unlock/)).not.toBeInTheDocument();
    await user.click(message);
    await waitFor(() => expect(screen.getByText(/Nothing is shown before unlock/)).toBeInTheDocument());
  });
});
