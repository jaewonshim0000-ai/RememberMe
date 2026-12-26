import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { MemoryBackend } from '../lib/db';
import { writeAll } from '../lib/repo';
import type { Song } from '../lib/types';
import { lookUp, playerNews, playerPage, songName, youTubeId } from '../lib/youtube';
import { FAMILY_PIN, HELPER_PIN, seedFamily } from './family';

const ID = 'dQw4w9WgXcQ';
const reply = (status: number, body: unknown = {}) => vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: status === 200, status, json: () => Promise.resolve(body) })));
afterEach(() => {
  vi.unstubAllGlobals();
  window.location.hash = '';
});

describe('YouTube links', () => {
  it('are read however they were copied or shared', () => {
    for (const link of [
      `https://www.youtube.com/watch?v=${ID}`,
      `https://m.youtube.com/watch?list=PL123&v=${ID}&t=42s`,
      `https://music.youtube.com/watch?v=${ID}&si=abc`,
      `https://youtu.be/${ID}?si=abc`,
      `youtu.be/${ID}`,
      `https://www.youtube.com/shorts/${ID}`,
      `Listen to this! https://youtu.be/${ID} It's lovely`,
    ])
      expect(youTubeId(link), link).toBe(ID);
    for (const other of ['', 'hello', ID, 'https://www.youtube.com/', 'https://youtube.com/@somebody', 'https://youtu.be/short', `https://notyoutube.com/watch?v=${ID}`, `https://vimeo.com/${ID}`])
      expect(youTubeId(other), other).toBeNull();
  });

  it('give the song its name, and say when a video cannot be used', async () => {
    expect(songName('Vera Lynn - We’ll Meet Again (Official Audio)', 'Decca')).toEqual({ artist: 'Vera Lynn', title: 'We’ll Meet Again' });
    expect(songName('Moon River', 'Andy Williams - Topic')).toEqual({ artist: 'Andy Williams', title: 'Moon River' });
    reply(200, { title: 'Moon River', author_name: 'Andy Williams - Topic' });
    expect(await lookUp(ID)).toEqual({ artist: 'Andy Williams', title: 'Moon River' });
    reply(404);
    expect(await lookUp(ID)).toBe('gone');
    reply(401);
    expect(await lookUp(ID)).toBe('blocked');
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('offline'))));
    expect(await lookUp(ID)).toBeNull();
  });

  it('understand what the player says, and keep a strange id inside its address', () => {
    expect(playerNews('{"event":"onReady"}')).toBe('alive');
    expect(playerNews('{"event":"onStateChange","info":1}')).toBe('alive');
    expect(playerNews('{"event":"onStateChange","info":0}')).toBe('ended');
    expect(playerNews('{"event":"infoDelivery","info":{"playerState":0}}')).toBe('ended');
    expect(playerNews('{"event":"onError","info":150}')).toBe('failed');
    for (const other of ['nonsense', undefined, {}, '{}', 'null']) expect(playerNews(other)).toBeNull();
    expect(playerPage('"><script>x</script>')).not.toContain('<script>x');
  });
});

describe('a song from YouTube', () => {
  const open = async (path: string, songs: Song[]) => {
    const backend = new MemoryBackend();
    await writeAll(backend, { ...(await seedFamily(backend)), songs });
    const user = userEvent.setup();
    const { container } = render(<App backend={backend} />);
    await screen.findByRole('heading', { name: 'Hello, Peggy' });
    const type = async (pin: string) => {
      for (const d of pin) await user.click(screen.getByRole('button', { name: d }));
    };
    await type(FAMILY_PIN);
    await screen.findByText(/(Good \w+|rest), Peggy/);
    act(() => {
      window.history.pushState(null, '', `#${path}`);
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    if (path.startsWith('/setup')) {
      await type(HELPER_PIN);
      await user.click(screen.getByRole('button', { name: 'Open' }));
    }
    const says = (info: number, event = 'onStateChange') =>
      act(() => void window.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ event, info }), source: container.querySelector('iframe')!.contentWindow })));
    return { user, backend, container, says };
  };
  const song = (id: string, title: string, order: number, youtube = ID): Song => ({ id, title, artist: '', note: '', photo: null, audio: null, youtube, order });

  it('plays on the Music page, goes on to the next, and stops', async () => {
    const { user, container, says } = await open('/music/a', [song('a', 'Moon River', 0), song('b', 'Que Sera', 1, 'aaaaaaaaaaa')]);
    // Nothing is asked of YouTube's player until Play is tapped.
    expect(await screen.findByRole('heading', { name: 'Moon River' })).toBeInTheDocument();
    expect(container.querySelector('iframe')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Play' }));
    expect(container.querySelector('iframe')?.src).toContain(`youtube-nocookie.com/embed/${ID}?`);
    says(0);
    expect(await screen.findByRole('heading', { name: 'Que Sera' })).toBeInTheDocument();
    expect(container.querySelector('iframe')?.src).toContain('aaaaaaaaaaa');
    await user.click(screen.getByRole('button', { name: 'Stop the music' }));
    expect(container.querySelector('iframe')).toBeNull();
    // Choosing one from the list plays it straight away, as other songs do.
    await user.click(screen.getByRole('button', { name: 'More songs' }));
    await user.click(screen.getByRole('button', { name: /^Moon River/ }));
    expect(await screen.findByRole('button', { name: 'Stop the music' })).toBeInTheDocument();
    says(150, 'onError');
    expect(screen.getByRole('alert')).toHaveTextContent(/can't be reached just now/);
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
  });

  it('is added by pasting its link', async () => {
    reply(200, { title: 'Moon River', author_name: 'Andy Williams - Topic' });
    const { user, backend } = await open('/setup/music/new', []);
    const box = await screen.findByLabelText('Paste a YouTube link');
    fireEvent.change(box, { target: { value: 'my song' } });
    expect(await screen.findByRole('alert')).toHaveTextContent(/isn’t a link to a YouTube video/);
    fireEvent.change(box, { target: { value: `https://youtu.be/${ID}` } });
    expect(await screen.findByRole('button', { name: 'Play it here' })).toBeInTheDocument();
    expect(screen.getByLabelText('Name of the song')).toHaveValue('Moon River');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(async () => expect(await backend.getAll('songs')).toMatchObject([{ title: 'Moon River', artist: 'Andy Williams', youtube: ID, audio: null }]));
    expect(await screen.findByText(/^From YouTube/)).toBeInTheDocument();
  });
});
