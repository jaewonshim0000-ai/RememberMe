import { afterEach, describe, expect, it, vi } from 'vitest';
import { aboutThem, apiUrl, AssistantError, checkConnection, MAX_TURNS, recentTurns, sendChat, type ChatTurn } from '../lib/assistant';
import { defaultAssistant } from '../lib/defaults';
import { demoAppData } from '../lib/seed';

const NOW = new Date(2026, 10, 16, 15, 5);

describe('what Claude is told', () => {
  it('shares only the date and time unless the Helper turned it on', () => {
    const data = { ...demoAppData(), assistant: { ...defaultAssistant(), enabled: true, shareAbout: false } };
    const text = aboutThem(data, NOW);
    expect(text).toMatch(/It is now .*November.*16|It is now .*16.*November/);
    expect(text).not.toContain('Peggy');
    expect(text).not.toContain('Maya');
  });

  it('says the time with am or pm and the part of the day, so Claude never mistakes morning for afternoon', () => {
    const data = demoAppData();
    const at = (h: number, m = 19) => aboutThem(data, new Date(2026, 10, 16, h, m)).split('\n')[0];
    expect(at(5)).toMatch(/^It is now Monday.*16.*, 5:19 am, in the morning\.$/);
    expect(at(17)).toMatch(/, 5:19 pm, in the afternoon\.$/);
    expect(at(21)).toMatch(/, 9:19 pm, in the evening\.$/);
    expect(at(0, 5)).toMatch(/, 12:05 am, in the night\.$/);
    expect(at(23)).toMatch(/, 11:19 pm, in the night\.$/);
    expect(at(12, 0)).toMatch(/, 12:00 pm, in the afternoon\.$/);
  });

  it('gives today’s plan in the same am/pm times', () => {
    const data = demoAppData();
    const text = aboutThem({ ...data, assistant: { ...data.assistant, shareAbout: true } }, NOW);
    const plan = text.split('\n').find((l) => l.startsWith("Today's plan:")) ?? '';
    expect(plan).toMatch(/\d{1,2}:\d{2} (am|pm) /);
    expect(plan).not.toMatch(/\b(1[3-9]|2[0-3]):\d{2}\b/);
  });

  it('shares names, family, home cue and plans, but never numbers or the address', () => {
    const data = demoAppData();
    const text = aboutThem({ ...data, assistant: { ...data.assistant, shareAbout: true } }, NOW);
    expect(text).toContain('Their name: Peggy.');
    expect(text).toContain('Maya (My daughter), the person to call if they need help');
    expect(text).toContain('The Riverside Waltz');
    expect(text).not.toContain('07700');
    expect(text).not.toContain(data.home.address);
  });
});

describe('talking to the server', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('builds addresses from the setting, or the app’s own address when blank', () => {
    expect(apiUrl({ serverUrl: '' }, 'chat')).toBe('/api/chat');
    expect(apiUrl({ serverUrl: ' https://chat.example.com/ ' }, 'chat')).toBe('https://chat.example.com/api/chat');
  });

  it('keeps the latest turns, starting with something the person said', () => {
    const turns: ChatTurn[] = Array.from({ length: MAX_TURNS + 3 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', text: `t${i}` }));
    const recent = recentTurns(turns);
    expect(recent.length).toBeLessThanOrEqual(MAX_TURNS);
    expect(recent[0].role).toBe('user');
    expect(recent[recent.length - 1].text).toBe(`t${MAX_TURNS + 2}`);
  });

  it('sends the access code and returns the reply', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ reply: ' Hello Peggy. ', callSuggested: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const settings = { ...defaultAssistant(), enabled: true, accessCode: 'abc' };
    const r = await sendChat(settings, [{ role: 'user', text: 'Hi' }], 'ctx');
    expect(r).toEqual({ reply: 'Hello Peggy.', callSuggested: true });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/chat');
    expect((init.headers as Record<string, string>)['x-access-code']).toBe('abc');
    expect(JSON.parse(init.body as string)).toEqual({ messages: [{ role: 'user', text: 'Hi' }], context: 'ctx' });
  });

  it('turns failures into clear reasons', async () => {
    const settings = defaultAssistant();
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })));
    await expect(sendChat(settings, [{ role: 'user', text: 'Hi' }], '')).rejects.toMatchObject({ code: 'auth' });
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    await expect(sendChat(settings, [{ role: 'user', text: 'Hi' }], '')).rejects.toBeInstanceOf(AssistantError);
    expect(await checkConnection(settings)).toBe('offline');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, ready: false }), { status: 200 })));
    expect(await checkConnection(settings)).toBe('not-ready');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, ready: true }), { status: 200 })));
    expect(await checkConnection(settings)).toBe('ok');
  });
});
