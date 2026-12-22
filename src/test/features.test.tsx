import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { MemoryBackend } from '../lib/db';
import { seedSample, type DemoMediaLoader } from '../lib/repo';
import { DEMO_MEDIA, SAMPLE_PIN } from '../lib/seed';
import type { Wellbeing } from '../lib/types';

vi.mock('../lib/lockHelp', () => ({
  lockHelpAvailable: () => false,
  isOverLock: () => Promise.resolve(false),
  setLockHelp: () => Promise.resolve(false),
  requestUnlock: () => Promise.resolve(),
}));

const loader: DemoMediaLoader = async (backend) => {
  const ids = new Set<string>();
  for (const [id, { mime }] of Object.entries(DEMO_MEDIA)) {
    await backend.putMedia({ id, blob: new Blob(['x'], { type: mime }), mime, createdAt: 0 });
    ids.add(id);
  }
  return ids;
};

async function renderSample() {
  const user = userEvent.setup();
  const backend = new MemoryBackend();
  await seedSample(backend, loader);
  render(<App backend={backend} loader={loader} />);
  await screen.findByRole('heading', { name: 'Hello, Peggy' });
  return { user, backend };
}

async function unlock(user: ReturnType<typeof userEvent.setup>) {
  for (const d of SAMPLE_PIN) await user.click(screen.getByRole('button', { name: d }));
  await screen.findByRole('heading', { name: /^(Good (morning|afternoon|evening)|It's night time), Peggy/ });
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
  it('"I feel better now" on Today credits the tool used just before', async () => {
    const { user, backend } = await renderSample();
    await unlock(user);
    const before = (await wellbeing(backend)).wins.length;
    await user.click(screen.getByRole('button', { name: /^Memories/ }));
    await screen.findByRole('heading', { name: 'Memories' });
    await user.click(screen.getByRole('button', { name: 'Back to Today' }));
    await user.click(await screen.findByRole('button', { name: 'I feel better now' }));
    expect(await screen.findByText("That's good to hear, Peggy.")).toBeInTheDocument();
    await waitFor(async () => expect((await wellbeing(backend)).wins.length).toBe(before + 1));
    const w = await wellbeing(backend);
    expect(w.wins[w.wins.length - 1].tools).toEqual(['memories']);
  });

  it('works from the locked help screen, which only adds to the record', async () => {
    const { user, backend } = await renderSample();
    const before = (await wellbeing(backend)).wins.length;
    await user.click(screen.getByRole('button', { name: 'I need help' }));
    await user.click(await screen.findByRole('button', { name: /^Home/ }));
    await user.click(await screen.findByRole('button', { name: 'Back to help' }));
    await user.click(await screen.findByRole('button', { name: 'I feel better now' }));
    // The sample family approved their name for before unlock.
    expect(await screen.findByText("That's good to hear, Peggy.")).toBeInTheDocument();
    await waitFor(async () => expect((await wellbeing(backend)).wins.length).toBe(before + 1));
    const w = await wellbeing(backend);
    expect(w.wins[w.wins.length - 1].tools).toEqual(['home']);
  });

  it('shows the Helper what helped most, the weekly trend and mood notes', async () => {
    const { user } = await renderSample();
    await unlock(user);
    goToHash('/setup/insights');
    await screen.findByRole('heading', { name: 'What helps' });
    const bars = screen.getByRole('list', { name: /last 30 days/ });
    expect(within(bars).getAllByRole('listitem')[0]).toHaveTextContent('Music');
    expect(screen.getByRole('img', { name: /per week, last 8 weeks/ })).toBeInTheDocument();
    expect(screen.getByText('Worth checking in')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ask Claude for a summary' })).toBeInTheDocument();
  });
});

describe('Photo match', () => {
  it('plays to the end with no way to lose, and remembers a new size', async () => {
    const { user, backend } = await renderSample();
    await unlock(user);
    // Deal in order (no shuffle), so cards 1 and 2 are a pair, then 3 and 4, then 5 and 6.
    vi.spyOn(Math, 'random').mockReturnValue(0.999999);
    await user.click(screen.getByRole('button', { name: /^Things to do/ }));
    await user.click(await screen.findByRole('button', { name: /^Photo match/ }));
    await screen.findByRole('heading', { name: 'Photo match' });
    expect(screen.getAllByRole('button', { name: /face down/ })).toHaveLength(6);

    // A wrong pair stays up until the next tap.
    await user.click(screen.getByRole('button', { name: 'Card 1, face down' }));
    await user.click(screen.getByRole('button', { name: 'Card 3, face down' }));
    expect(screen.queryByRole('button', { name: 'Card 1, face down' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Card 5, face down' }));
    expect(screen.getByRole('button', { name: 'Card 1, face down' })).toBeInTheDocument();

    // Card 5 is up now; card 6 is its pair. Then the other two pairs.
    for (const i of [6, 1, 2, 3, 4]) {
      await user.click(screen.getByRole('button', { name: `Card ${i}, face down` }));
    }
    expect(await screen.findByRole('heading', { name: 'You found them all!' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play again' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'More cards' }));
    expect(screen.getAllByRole('button', { name: /face down/ })).toHaveLength(8);
    await waitFor(async () => expect((await backend.getKV<{ gameCards: number }>('prefs'))?.gameCards).toBe(8));
  });
});

describe('Things to do', () => {
  it('shows the ending of a saying when asked, and hides it again for the next one', async () => {
    const { user } = await renderSample();
    await unlock(user);
    goToHash('/sayings');
    await screen.findByRole('heading', { name: 'Finish the saying' });
    const words = () => document.querySelector('.saying')!.textContent!;
    const first = words();
    expect(first).toMatch(/…$/);
    await user.click(screen.getByRole('button', { name: 'Show the ending' }));
    expect(words()).toMatch(/\.$/);
    await user.click(screen.getByRole('button', { name: 'Next saying' }));
    expect(words()).toMatch(/…$/);
    expect(words()).not.toBe(first);
  });

  it('credits breathing when it helps', async () => {
    const { user, backend } = await renderSample();
    await unlock(user);
    await user.click(screen.getByRole('button', { name: /^Things to do/ }));
    await user.click(await screen.findByRole('button', { name: /^Breathe with me/ }));
    expect(screen.getByRole('status')).toHaveTextContent('Get comfortable');
    expect(await screen.findByText('Breathe in', undefined, { timeout: 4000 })).toBeInTheDocument();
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
    const { user } = await renderSample();
    await unlock(user);
    goToHash('/chat');

    await user.click(await screen.findByRole('button', { name: 'Tap and talk' }));
    expect(screen.getByText('Starting microphone…')).toBeInTheDocument();
    expect(screen.queryByText('Listening…')).not.toBeInTheDocument();
    act(() => recognizers[0].onerror?.({ error: 'network' }));
    expect(await screen.findByText(/speech service couldn’t start/)).toBeInTheDocument();
    expect(screen.getByLabelText("Type what you'd like to say")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Download speech support' }));
    expect(Recognition.install).toHaveBeenCalled();
    await user.click(await screen.findByRole('button', { name: 'Tap and talk' }));
    const recognition = recognizers[1];
    expect(recognition.processLocally).toBe(true);
    act(() => recognition.onstart?.());
    expect(screen.getByText('Listening…')).toBeInTheDocument();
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
    const { user } = await renderSample();
    await unlock(user);
    goToHash('/chat');
    await user.click(await screen.findByRole('button', { name: 'Tap and talk' }));
    await user.click(screen.getByRole('button', { name: 'Cancel microphone' }));
    expect(recognizers[0].abort).toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Tap and talk' }));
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
    const { user, backend } = await renderSample();
    await unlock(user);
    await user.click(screen.getByRole('button', { name: /^Have a chat/ }));
    await screen.findByRole('heading', { name: 'Have a chat' });
    // No voice input in this test browser, so typing is offered straight away.
    await user.type(await screen.findByLabelText("Type what you'd like to say"), 'I fell over');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('I am sorry you fell. Shall we call Maya?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Call Maya/ })).toBeInTheDocument();

    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.messages).toEqual([{ role: 'user', text: 'I fell over' }]);
    expect(body.context).toContain('Their name: Peggy.');

    await user.click(screen.getByRole('button', { name: 'Finish chat' }));
    await screen.findByRole('heading', { name: /^(Good (morning|afternoon|evening)|It's night time), Peggy/ });
    await waitFor(async () => {
      const notes = (await wellbeing(backend)).moodNotes;
      expect(notes[notes.length - 1]).toMatchObject({ note: 'Had a fall and was upset.', checkIn: true });
    });
  });

  it('says plainly when the server can’t be reached, and offers a call', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    const { user } = await renderSample();
    await unlock(user);
    goToHash('/chat');
    await user.type(await screen.findByLabelText("Type what you'd like to say"), 'Hello');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText(/I can't reach the chat right now/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Call Maya/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('keeps the Call button once a chat has needed it, even when a later message fails', async () => {
    const replies = [
      new Response(JSON.stringify({ reply: 'Shall we call Maya?', callSuggested: true })),
      new Response(JSON.stringify({ reply: 'I am here.', callSuggested: false })),
      new Response('{}', { status: 429 }),
    ];
    vi.stubGlobal('fetch', vi.fn(async () => replies.shift() ?? new Response('{}', { status: 500 })));
    const { user } = await renderSample();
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
    expect(screen.getByRole('button', { name: /Call Maya/ })).toBeInTheDocument();
    await say('Hello?');
    await screen.findByText(/The chat is busy/);
    expect(screen.getByRole('button', { name: /Call Maya/ })).toBeInTheDocument();
  });

  it('offers a call when any message fails, since it might have been a call for help', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 502 })));
    const { user } = await renderSample();
    await unlock(user);
    goToHash('/chat');
    await user.type(await screen.findByLabelText("Type what you'd like to say"), 'I fell over');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText(/Something went wrong/);
    expect(screen.getByRole('button', { name: /Call Maya/ })).toBeInTheDocument();
  });

  it('is hidden from Today once the Helper turns it off', async () => {
    const { user } = await renderSample();
    await unlock(user);
    expect(screen.getByRole('button', { name: /^Have a chat/ })).toBeInTheDocument();
    goToHash('/setup/chat');
    await user.click(await screen.findByRole('switch', { name: 'Turn on Have a chat' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    goToHash('/today');
    await screen.findByRole('heading', { name: /^(Good (morning|afternoon|evening)|It's night time), Peggy/ });
    expect(screen.queryByRole('button', { name: /^Have a chat/ })).not.toBeInTheDocument();
  });
});
