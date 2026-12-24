import { describe, expect, it } from 'vitest';
import { emptyWellbeing } from '../lib/defaults';
import { parseRoute } from '../lib/router';
import { sampleWellbeing } from '../lib/seed';
import type { Wellbeing } from '../lib/types';
import {
  addUse,
  addWin,
  byPartOfDay,
  creditedTools,
  DAY,
  helpedBefore,
  helpedMost,
  mostTapsCome,
  MINUTE,
  ON_THEIR_OWN,
  prune,
  summaryPayload,
  toolForRoute,
  weekly,
} from '../lib/wellbeing';

const T = new Date(2026, 10, 16, 15, 0).getTime();

describe('logging tool use', () => {
  it('logs a tool once per minute', () => {
    let w = addUse(emptyWellbeing(), 'music', T);
    w = addUse(w, 'music', T + 30_000);
    expect(w.uses).toHaveLength(1);
    w = addUse(w, 'music', T + 61_000);
    w = addUse(w, 'family', T + 62_000);
    expect(w.uses.map((u) => u.tool)).toEqual(['music', 'music', 'family']);
  });

  it('maps screens to tools, including the locked help tiles', () => {
    expect(toolForRoute(parseRoute('/music'))).toBe('music');
    expect(toolForRoute(parseRoute('/family/contact-maya'))).toBe('family');
    expect(toolForRoute(parseRoute('/help/home'))).toBe('home');
    expect(toolForRoute(parseRoute('/help/call'))).toBe('call');
    expect(toolForRoute(parseRoute('/game'))).toBe('game');
    expect(toolForRoute(parseRoute('/chat'))).toBe('chat');
    expect(toolForRoute(parseRoute('/today'))).toBeNull();
    expect(toolForRoute(parseRoute('/help'))).toBeNull();
    expect(toolForRoute(parseRoute('/setup/insights'))).toBeNull();
  });
});

describe('"I feel better now"', () => {
  it('credits the tools used in the last 30 minutes', () => {
    let w = addUse(emptyWellbeing(), 'home', T - 45 * MINUTE);
    w = addUse(w, 'music', T - 20 * MINUTE);
    w = addUse(w, 'voice', T - 5 * MINUTE);
    const { win } = addWin(w, T, 'win-1');
    expect(win?.tools.sort()).toEqual(['music', 'voice']);
  });

  it('only counts tools used since the previous success', () => {
    let w = addUse(emptyWellbeing(), 'music', T - 20 * MINUTE);
    w = addWin(w, T - 10 * MINUTE, 'win-1').wellbeing;
    w = addUse(w, 'game', T - 5 * MINUTE);
    expect(creditedTools(w, T)).toEqual(['game']);
  });

  it('records "on their own" when nothing was used', () => {
    const { win } = addWin(emptyWellbeing(), T, 'win-1');
    expect(win?.tools).toEqual([]);
    const w = addWin(emptyWellbeing(), T, 'win-1').wellbeing;
    expect(helpedMost(w, T + 1).counts).toEqual([{ key: ON_THEIR_OWN, count: 1 }]);
  });

  it('ignores a second tap within two minutes', () => {
    const first = addWin(emptyWellbeing(), T, 'win-1').wellbeing;
    const second = addWin(first, T + MINUTE, 'win-2');
    expect(second.win).toBeNull();
    expect(second.wellbeing).toBe(first);
    expect(addWin(first, T + 3 * MINUTE, 'win-3').wellbeing.wins).toHaveLength(2);
  });

  it('drops entries older than 180 days', () => {
    const old: Wellbeing = {
      ...emptyWellbeing(),
      uses: [{ at: T - 200 * DAY, tool: 'music' }],
      wins: [{ id: 'old', at: T - 181 * DAY, tools: [] }],
      moodNotes: [{ id: 'm', at: T - 190 * DAY, note: 'x', checkIn: false }],
    };
    expect(prune(old, T)).toMatchObject({ uses: [], wins: [], moodNotes: [] });
  });
});

describe('charts', () => {
  const w: Wellbeing = {
    ...emptyWellbeing(),
    wins: [
      { id: '1', at: T - 1 * DAY, tools: ['music', 'voice'] },
      { id: '2', at: T - 2 * DAY, tools: ['music'] },
      { id: '3', at: T - 9 * DAY, tools: [] },
      { id: '4', at: T - 40 * DAY, tools: ['home'] },
    ],
  };

  it('counts what helped most in the last 30 days, most first', () => {
    const r = helpedMost(w, T, 30);
    expect(r.total).toBe(3);
    expect(r.counts).toEqual([
      { key: 'music', count: 2 },
      { key: 'voice', count: 1 },
      { key: ON_THEIR_OWN, count: 1 },
    ]);
  });

  it('buckets successes into weeks ending today, with the top tools', () => {
    const r = weekly(w, T, 8, 3);
    expect(r.buckets).toHaveLength(8);
    expect(r.buckets.map((b) => b.total)).toEqual([0, 0, 1, 0, 0, 0, 1, 2]);
    expect(r.buckets[7].byTool).toEqual({ music: 2, voice: 1 });
    // Ties are in label order: "Family voice message" before "Home".
    expect(r.top).toEqual(['music', 'voice', 'home']);
  });

  it('builds a summary request with times and tools only', () => {
    const payload = summaryPayload({ ...w, moodNotes: [{ id: 'm', at: T - DAY, note: 'Calm.', checkIn: false }] }, T);
    expect(payload.wins).toHaveLength(4);
    expect(payload.moodNotes).toEqual([{ at: T - DAY, note: 'Calm.', checkIn: false }]);
    expect(JSON.stringify(payload)).not.toMatch(/"id"/);
  });

  it('gives the sample family eight weeks of history', () => {
    const s = sampleWellbeing(T);
    expect(s.wins.length).toBeGreaterThan(30);
    expect(helpedMost(s, T).counts[0].key).toBe('music');
    expect(s.moodNotes.some((n) => n.checkIn)).toBe(true);
    // Every week of the chart has data, and the family and voice message lines don't sit on top of each other.
    const { buckets } = weekly(s, T, 8, 3);
    expect(buckets.every((b) => b.total > 0)).toBe(true);
    expect(buckets.map((b) => b.byTool.family ?? 0)).not.toEqual(buckets.map((b) => b.byTool.voice ?? 0));
  });
});

describe('when most taps come', () => {
  const taps = (...hours: number[]): Wellbeing => ({
    ...emptyWellbeing(),
    wins: hours.map((h, i) => ({ id: `w${i}`, at: new Date(2026, 10, 10, h, 30).getTime(), tools: [] })),
  });

  it('names the latest hour with more than half after it', () => {
    expect(mostTapsCome(taps(9, 16, 16, 17, 18), T)).toEqual({ after: 16, part: 'afternoon', count: 4, total: 5 });
    expect(mostTapsCome(taps(9, 9, 10, 11, 20), T)).toEqual({ after: null, part: 'morning', count: 4, total: 5 });
  });

  it('says nothing about a few taps, an even spread, or long ago', () => {
    expect(mostTapsCome(taps(16, 16, 16, 16), T)).toBeNull();
    expect(mostTapsCome(taps(2, 3, 9, 10, 15, 20), T)).toBeNull();
    expect(mostTapsCome(taps(16, 16, 16, 16, 16), T + 40 * DAY)).toBeNull();
  });
});

describe('offering what helped before', () => {
  const win = (tools: Wellbeing['wins'][number]['tools'], daysAgo: number, hour = 15) => {
    const d = new Date(T - daysAgo * DAY);
    d.setHours(hour, 0, 0, 0);
    return { id: `${tools}${daysAgo}${hour}`, at: d.getTime(), tools };
  };
  const w = (wins: Wellbeing['wins']): Wellbeing => ({ ...emptyWellbeing(), wins });

  it('needs three times in 30 days, and skips what cannot be offered', () => {
    expect(helpedBefore(w([win(['music'], 1), win(['music'], 2)]), T, true)).toBeNull();
    expect(helpedBefore(w([1, 2, 40].map((d) => win(['music'], d))), T, true)).toBeNull();
    expect(helpedBefore(w([1, 2, 3].map((d) => win(['music'], d))), T, true)).toEqual({ tool: 'music', path: '/music' });
    // On their own, the board and a chat that's off come first here, but none can be offered.
    const mixed = w([...[1, 2, 3, 4].flatMap((d) => [win([], d, 9), win(['needs', 'chat'], d, 10)]), ...[1, 2, 3].map((d) => win(['voice'], d))]);
    expect(helpedBefore(mixed, T, false)).toEqual({ tool: 'voice', path: '/you?more=1' });
    expect(helpedBefore(mixed, T, true)?.tool).toBe('chat');
  });

  it('counts taps in each part of the day', () => {
    expect(byPartOfDay(w([win([], 1, 9), win([], 2, 17), win([], 3, 16), win([], 4, 23), win([], 40, 9)]), T).map((p) => p.count)).toEqual([1, 2, 0, 1]);
  });
});
