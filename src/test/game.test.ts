import { describe, expect, it } from 'vitest';
import { emptyAppData } from '../lib/defaults';
import { buildDeck, fallbackPictures, flipCard, isFaceUp, isFinished, newGame, personalPictures, type GameCard } from '../lib/game';
import { demoAppData } from '../lib/seed';

/** Always picks the first option, so shuffles keep their order. */
const noShuffle = () => 0.999999;

describe('pictures', () => {
  it('uses their own photos with their names and captions, never twice', () => {
    const pics = personalPictures(demoAppData());
    const labels = pics.map((p) => p.label);
    expect(labels).toContain('Peggy');
    expect(labels).toContain('Maya');
    expect(labels).toContain('Whitby beach, 1978');
    expect(new Set(pics.map((p) => p.key)).size).toBe(pics.length);
  });

  it('fills up with bundled pictures when there are too few photos', () => {
    const deck = buildDeck(personalPictures(emptyAppData()), fallbackPictures('/'), 6);
    expect(deck).toHaveLength(6);
    expect(deck.every((c) => c.picture.src?.startsWith('/demo/'))).toBe(true);
  });

  it('deals each picture exactly twice', () => {
    for (const size of [4, 6, 8] as const) {
      const deck = buildDeck(personalPictures(demoAppData()), fallbackPictures('/'), size);
      const counts = new Map<string, number>();
      deck.forEach((c) => counts.set(c.picture.key, (counts.get(c.picture.key) ?? 0) + 1));
      expect(deck).toHaveLength(size);
      expect([...counts.values()].every((n) => n === 2)).toBe(true);
    }
  });
});

describe('playing', () => {
  const pic = (key: string) => ({ key, label: key.toUpperCase() });
  const cards: GameCard[] = ['a', 'b', 'a', 'b'].map((k, i) => ({ id: `${k}${i}`, picture: pic(k) }));

  it('keeps a matching pair face up', () => {
    let s = newGame(cards);
    s = flipCard(s, 0).state;
    const r = flipCard(s, 2);
    expect(r.matched?.label).toBe('A');
    expect(r.state.matched).toEqual([0, 2]);
    expect(r.state.open).toEqual([]);
  });

  it('leaves two different cards up until the next tap turns them back', () => {
    let s = newGame(cards);
    s = flipCard(s, 0).state;
    s = flipCard(s, 1).state;
    expect(s.open).toEqual([0, 1]);
    expect(isFaceUp(s, 1)).toBe(true);
    s = flipCard(s, 3).state;
    expect(s.open).toEqual([3]);
    expect(isFaceUp(s, 0)).toBe(false);
  });

  it('ignores taps on matched or already open cards', () => {
    let s = newGame(cards);
    s = flipCard(s, 0).state;
    expect(flipCard(s, 0).state).toBe(s);
    s = flipCard(s, 2).state;
    expect(flipCard(s, 2).state).toBe(s);
  });

  it('finishes when every pair is found, with no way to lose', () => {
    let s = newGame(buildDeck([], fallbackPictures('/'), 4, noShuffle));
    for (let guard = 0; !isFinished(s) && guard < 100; guard++) {
      const next = s.cards.findIndex((_, i) => !isFaceUp(s, i) || s.open.length === 2);
      const pairIndex = s.open.length === 1 ? s.cards.findIndex((c, i) => i !== s.open[0] && c.picture.key === s.cards[s.open[0]].picture.key) : next;
      s = flipCard(s, pairIndex).state;
    }
    expect(isFinished(s)).toBe(true);
  });
});
