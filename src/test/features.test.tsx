import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { MemoryBackend } from '../lib/db';
import { chatStarters } from '../lib/talk';
import type { Wellbeing } from '../lib/types';
import { FAMILY_PIN, familyData, HELPER_PIN, seedFamily } from './family';

vi.mock('../lib/lockHelp', () => ({
  lockHelpAvailable: () => false,
  isOverLock: () => Promise.resolve(false),
  setLockHelp: () => Promise.resolve(false),
  requestUnlock: () => Promise.resolve(),
}));

async function renderApp() {
  const user = userEvent.setup();
  const backend = new MemoryBackend();
  await seedFamily(backend);
  render(<App backend={backend} />);
  await screen.findByRole('heading', { name: 'Hello, Peggy' });
  return { user, backend };
}

/** Today's heading is the day, or words for the night. */
const TODAY = /^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day$|^It's time to rest/;

async function unlock(user: ReturnType<typeof userEvent.setup>) {
  for (const d of FAMILY_PIN) await user.click(screen.getByRole('button', { name: d }));
  await screen.findByRole('heading', { name: TODAY });
}

/** Straight to a helper page, with the helper PIN. */
async function openSetup(user: ReturnType<typeof userEvent.setup>, path: string) {
  goToHash(path);
  for (const d of HELPER_PIN) await user.click(screen.getByRole('button', { name: d }));
  await user.click(screen.getByRole('button', { name: 'Open' }));
  await waitFor(() => expect(screen.queryByRole('heading', { name: 'Helper PIN' })).not.toBeInTheDocument());
}

function goToHash(path: string) {
  act(() => {
    window.history.pushState(null, '', `#${path}`);
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
}

const wellbeing = (backend: MemoryBackend) => backend.getKV<Wellbeing>('wellbeing') as Promise<Wellbeing>;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('What helps', () => {
  it('"I feel better now" on Enjoy credits the tool used just before', async () => {
    const { user, backend } = await renderApp();
    await unlock(user);
    const before = (await wellbeing(backend)).wins.length;
    goToHash('/enjoy');
    await user.click(await screen.findByRole('button', { name: 'Memories' }));
    await user.click(screen.getByRole('button', { name: 'Back to Enjoy' }));
    await user.click(await screen.findByRole('button', { name: 'I feel better now' }));
    expect(await screen.findByRole('heading', { name: "I'm glad, Peggy." })).toBeInTheDocument();
    await waitFor(async () => expect((await wellbeing(backend)).wins.length).toBe(before + 1));
    const w = await wellbeing(backend);
    expect(w.wins[w.wins.length - 1].tools).toEqual(['memories']);
    await user.click(screen.getByRole('button', { name: 'Back to Today' }));
    expect(screen.getByRole('heading', { name: TODAY })).toBeInTheDocument();
  });

  it('counts what was used before unlock too', async () => {
    const { user, backend } = await renderApp();
    await user.click(screen.getByRole('button', { name: 'I need help' }));
    await user.click(await screen.findByRole('button', { name: /^Home/ }));
    goToHash('/lock');
    await unlock(user);
    goToHash('/enjoy');
    await user.click(await screen.findByRole('button', { name: 'I feel better now' }));
    await waitFor(async () => expect((await wellbeing(backend)).wins.slice(-1)[0].tools).toEqual(['home']));
  });

  it('says what day it is and what comes next, once they feel better', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 10, 14, 10, 20) });
    try {
      const { user } = await renderApp();
      await unlock(user);
      goToHash('/better');
      expect(await screen.findByText("It's Saturday morning. Next, at 10:30: Walk to the park with Sam.")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows the Helper what helped most, the weekly trend and mood notes', async () => {
    const { user } = await renderApp();
    await unlock(user);
    await openSetup(user, '/setup/insights');
    await screen.findByRole('heading', { name: 'Music helps Peggy most' });
    const bars = screen.getByRole('list', { name: 'Times each one had just been used, last 30 days' });
    expect(within(bars).getAllByRole('listitem')).toHaveLength(4);
    expect(within(bars).getAllByRole('listitem')[0]).toHaveTextContent('Music');
    await user.click(screen.getByText('More about the taps'));
    expect(within(screen.getByRole('list', { name: /each week, last 8 weeks/ })).getAllByRole('listitem')[7]).toHaveTextContent(/Week of .*: \d+ times?$/);
    expect(within(screen.getByRole('list', { name: /part of the day/ })).getAllByRole('listitem').map((l) => l.querySelector('.hbar-label')!.textContent)).toEqual(['Morning', 'Afternoon', 'Evening', 'Night']);
    expect(screen.getByText('Her Help page now says “Music has helped before”.')).toBeInTheDocument();
    expect(screen.getByText('Worth checking in')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ask Claude' })).toBeInTheDocument();
  });
});

describe('What helped before', () => {
  it('is offered when they ask for help, but never on the locked screen', async () => {
    const { user } = await renderApp();
    await user.click(screen.getByRole('button', { name: 'I need help' }));
    await screen.findByRole('heading', { name: 'Need a hand, Peggy?' });
    expect(screen.queryByText(/helped before/)).not.toBeInTheDocument();
    goToHash('/lock');
    await unlock(user);
    goToHash('/help');
    await user.click(await screen.findByRole('button', { name: 'Music has helped before' }));
    expect(await screen.findByRole('heading', { name: 'The Riverside Waltz' })).toBeInTheDocument();
  });
});

describe('Photo match', () => {
  it('plays to the end with no way to lose, and remembers a new size', async () => {
    const { user, backend } = await renderApp();
    await unlock(user);
    // Deal in order (no shuffle), so cards 1 and 2 are a pair, then 3 and 4, then 5 and 6.
    vi.spyOn(Math, 'random').mockReturnValue(0.999999);
    goToHash('/play');
    await user.click(await screen.findByRole('button', { name: /^Photo match/ }));
    await screen.findByRole('heading', { name: 'Find two the same' });
    expect(screen.getAllByRole('button', { name: /^Turn over photo/ })).toHaveLength(6);

    // A wrong pair stays up until the next tap.
    await user.click(screen.getByRole('button', { name: 'Turn over photo 1' }));
    await user.click(screen.getByRole('button', { name: 'Turn over photo 3' }));
    expect(screen.queryByRole('button', { name: 'Turn over photo 1' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Turn over photo 5' }));
    expect(screen.getByRole('button', { name: 'Turn over photo 1' })).toBeInTheDocument();

    // Card 5 is up now; card 6 is its pair. Then the other two pairs.
    await user.click(screen.getByRole('button', { name: 'Turn over photo 6' }));
    expect(screen.getByRole('heading', { name: 'You found Sam!' })).toBeInTheDocument();
    for (const i of [1, 2, 3, 4]) {
      await user.click(screen.getByRole('button', { name: `Turn over photo ${i}` }));
    }
    expect(await screen.findByRole('heading', { name: 'You found them all!' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play again' })).toBeInTheDocument();
    // Each of their own photos leads to where it belongs.
    const found = within(screen.getByRole('list', { name: 'The pictures you matched' })).getAllByRole('button');
    expect(found.map((b) => b.textContent)).toEqual(['Peggy', 'Maya', 'Sam']);

    await user.click(screen.getByRole('button', { name: 'More photos' }));
    expect(screen.getAllByRole('button', { name: /^Turn over photo/ })).toHaveLength(8);
    await waitFor(async () => expect((await backend.getKV<{ gameCards: number }>('prefs'))?.gameCards).toBe(8));
  });
});

describe('Sit and watch', () => {
  it('moves through their photos by itself, and stays when asked', async () => {
    const { user } = await renderApp();
    await unlock(user);
    goToHash('/memories/memory-beach?more=1');
    await user.click(await screen.findByRole('button', { name: 'Sit and watch them' }));
    const title = () => document.querySelector('figcaption b')!.textContent;
    vi.useFakeTimers();
    try {
      // Start the clock again under fake timers.
      fireEvent.click(screen.getByRole('button', { name: 'Stay on this photo' }));
      const first = title();
      act(() => void vi.advanceTimersByTime(60_000));
      expect(title()).toBe(first);
      fireEvent.click(screen.getByRole('button', { name: 'Carry on' }));
      act(() => void vi.advanceTimersByTime(12_100));
      expect(title()).not.toBe(first);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('Things to do', () => {
  it('shows the ending of a saying when asked, and hides it again for the next one', async () => {
    const { user } = await renderApp();
    await unlock(user);
    goToHash('/sayings');
    await user.click(await screen.findByRole('button', { name: 'Show me the rest' }));
    const words = () => screen.getByRole('heading', { level: 1 }).textContent!.trim();
    const first = words();
    expect(first).toMatch(/.…\S.*\.$/);
    await user.click(screen.getByRole('button', { name: 'Another one' }));
    expect(words()).toMatch(/…$/);
    expect(first.startsWith(words().slice(0, -1))).toBe(false);
  });

  it('credits breathing when it helps', async () => {
    const { user, backend } = await renderApp();
    await unlock(user);
    goToHash('/play');
    await user.click(await screen.findByRole('button', { name: /^Breathe with me/ }));
    expect(screen.getByRole('heading', { name: 'Breathe in slowly…' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Stop' }));
    await user.click(screen.getByRole('button', { name: 'I feel better now' }));
    await waitFor(async () => expect((await wellbeing(backend)).wins.slice(-1)[0]?.tools).toContain('breathe'));
  });
});

describe('Have a chat', () => {
  it('offers on-device speech after a startup error, then waits for the microphone before listening', async () => {
    const recognizers: Recognition[] = [];
    class Recognition {
      static available = vi.fn(async () => 'downloadable');
      static install = vi.fn(async () => true);
      processLocally = false;
      onstart: (() => void) | null = null;
      onerror: ((error: { error: string }) => void) | null = null;
      onresult: ((event: { results: Array<Array<{ transcript: string }>> }) => void) | null = null;
      onend: (() => void) | null = null;

      constructor() {
        recognizers.push(this);
      }
      start() {}
      stop() { this.onend?.(); }
      abort() {}
    }
    vi.stubGlobal('webkitSpeechRecognition', Recognition);
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      new Response(JSON.stringify({ reply: 'Hello, Peggy.', callSuggested: false })),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { user } = await renderApp();
    await unlock(user);
    goToHash('/chat');

    await user.click(await screen.findByRole('button', { name: 'Tap to talk' }));
    expect(screen.getByText('Starting the microphone…')).toBeInTheDocument();
    expect(screen.queryByText(/^I'm listening/)).not.toBeInTheDocument();
    act(() => recognizers[0].onerror?.({ error: 'network' }));
    expect(await screen.findByText(/speech service couldn’t start/)).toBeInTheDocument();
    expect(screen.getByLabelText("Type what you'd like to say")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Download speech support' }));
    expect(Recognition.install).toHaveBeenCalled();
    await user.click(await screen.findByRole('button', { name: 'Tap to talk' }));
    const recognition = recognizers[1];
    expect(recognition.processLocally).toBe(true);
    act(() => recognition.onstart?.());
    expect(screen.getByText(/^I'm listening/)).toBeInTheDocument();
    act(() => recognition.onresult?.({ results: [[{ transcript: 'Hello there' }]] }));
    expect(fetchMock).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: "I've finished" }));
    expect(await screen.findByText('Hello, Peggy.')).toBeInTheDocument();
    const request = fetchMock.mock.calls.find(([url]) => url.endsWith('/api/chat'));
    expect(JSON.parse(request?.[1]?.body as string).messages).toEqual([{ role: 'user', text: 'Hello there' }]);
  });

  it('cancels a microphone that is still starting, and explains an audio capture error separately', async () => {
    const recognizers: Recognition[] = [];
    class Recognition {
      onerror: ((error: { error: string }) => void) | null = null;
      abort = vi.fn();
      constructor() {
        recognizers.push(this);
      }
      start() {}
    }
    vi.stubGlobal('webkitSpeechRecognition', Recognition);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { user } = await renderApp();
    await unlock(user);
    goToHash('/chat');
    await user.click(await screen.findByRole('button', { name: 'Tap to talk' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(recognizers[0].abort).toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Tap to talk' }));
    act(() => recognizers[1].onerror?.({ error: 'audio-capture' }));
    expect(await screen.findByText(/microphone couldn’t start/)).toBeInTheDocument();
    expect(screen.getByLabelText("Type what you'd like to say")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('types to Claude, shows the reply and a call suggestion, then saves a mood note', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith('/api/chat')) return new Response(JSON.stringify({ reply: 'I am sorry you fell. Shall we call Maya?', callSuggested: true }));
      if (url.endsWith('/api/mood-note')) return new Response(JSON.stringify({ note: 'Had a fall and was upset.', checkIn: true }));
      return new Response('{}', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);
    const { user, backend } = await renderApp();
    await unlock(user);
    goToHash('/enjoy');
    await user.click(await screen.findByRole('button', { name: 'Chat' }));
    await screen.findByRole('heading', { name: "Hello, Peggy. I'm here for a chat." });
    // No voice input in this test browser, so typing is offered straight away.
    await user.type(await screen.findByLabelText("Type what you'd like to say"), 'I fell over');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('I am sorry you fell. Shall we call Maya?')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Call Maya/ })).toBeInTheDocument();

    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.messages).toEqual([{ role: 'user', text: 'I fell over' }]);
    expect(body.context).toContain('Their name: Peggy.');

    // Leaving is all it takes to finish.
    await user.click(screen.getByRole('button', { name: 'Back to Enjoy' }));
    await screen.findByRole('heading', { name: 'What shall we do?' });
    await waitFor(async () => {
      const notes = (await wellbeing(backend)).moodNotes;
      expect(notes[notes.length - 1]).toMatchObject({ note: 'Had a fall and was upset.', checkIn: true });
    });
  });

  it('offers things to say first, which Claude hears as their own words', async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify({ reply: 'Choir is at two.', callSuggested: false })));
    vi.stubGlobal('fetch', fetchMock);
    const { user } = await renderApp();
    await unlock(user);
    goToHash('/chat');
    await user.click(await screen.findByRole('button', { name: "What's happening today?" }));
    expect(await screen.findByText('Choir is at two.')).toBeInTheDocument();
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string).messages).toEqual([{ role: 'user', text: "What's happening today?" }]);
    expect(screen.queryByRole('group', { name: 'Things to say' })).not.toBeInTheDocument();
  });

  it('never names a memory when details are not shared with Claude', () => {
    const data = familyData();
    const now = new Date(2026, 10, 18);
    const titles = data.memories.map((m) => m.title);
    const named = (d: typeof data) => chatStarters(d, now).some((s) => titles.some((t) => s.includes(t)));
    expect(named(data)).toBe(true);
    expect(named({ ...data, assistant: { ...data.assistant, shareAbout: false } })).toBe(false);
  });

  it('says plainly when the server can’t be reached, and offers a call', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    const { user } = await renderApp();
    await unlock(user);
    goToHash('/chat');
    await user.type(await screen.findByLabelText("Type what you'd like to say"), 'Hello');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText(/I can't reach the chat right now/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Call Maya/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('keeps the Call button once a chat has needed it, even when a later message fails', async () => {
    const replies = [
      new Response(JSON.stringify({ reply: 'Shall we call Maya?', callSuggested: true })),
      new Response(JSON.stringify({ reply: 'I am here.', callSuggested: false })),
      new Response('{}', { status: 429 }),
    ];
    vi.stubGlobal('fetch', vi.fn(async () => replies.shift() ?? new Response('{}', { status: 500 })));
    const { user } = await renderApp();
    await unlock(user);
    goToHash('/chat');
    const say = async (text: string) => {
      await user.type(await screen.findByLabelText("Type what you'd like to say"), text);
      await user.click(screen.getByRole('button', { name: 'Send' }));
    };
    await say('I fell over');
    await screen.findByText('Shall we call Maya?');
    await say('Yes');
    await screen.findByText('I am here.');
    expect(screen.getByRole('link', { name: /Call Maya/ })).toBeInTheDocument();
    await say('Hello?');
    await screen.findByText(/The chat is busy/);
    expect(screen.getByRole('link', { name: /Call Maya/ })).toBeInTheDocument();
  });

  it('offers a call when any message fails, since it might have been a call for help', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 502 })));
    const { user } = await renderApp();
    await unlock(user);
    goToHash('/chat');
    await user.type(await screen.findByLabelText("Type what you'd like to say"), 'I fell over');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText(/Something went wrong/);
    expect(screen.getByRole('link', { name: /Call Maya/ })).toBeInTheDocument();
  });

  it('is hidden from Enjoy once the Helper turns it off', async () => {
    const { user } = await renderApp();
    await unlock(user);
    goToHash('/enjoy');
    expect(await screen.findByRole('button', { name: 'Chat' })).toBeInTheDocument();
    await openSetup(user, '/setup/chat');
    const toggle = await screen.findByRole('switch', { name: 'Let Peggy chat' });
    await user.click(toggle);
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));
    goToHash('/enjoy');
    await screen.findByRole('heading', { name: 'What shall we do?' });
    expect(screen.queryByRole('button', { name: 'Chat' })).not.toBeInTheDocument();
  });
});
