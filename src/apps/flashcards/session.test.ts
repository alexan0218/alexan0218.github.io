import { describe, expect, it } from 'vitest';
import { parseDeck } from './deck';
import { review, type CardState } from './schedule';
import { duePool, pickSession, sizeOptions } from './session';

const at = (d: number, h = 10) => new Date(2026, 11, d, h).getTime();
const sub = (status: string, at: number) => ({ id: `${at}`, at, status, code: '' });
/** 10 problems with a mistake (lc-1 … lc-10) and 2 solved first try (lc-11, lc-12). */
const deck = parseDeck({
  problems: [
    ...Array.from({ length: 10 }, (_, i) => ({ id: `lc-${i + 1}`, number: i + 1, title: `P${i + 1}`, submissions: [sub('Wrong Answer', 1), sub('Accepted', 2)] })),
    ...[11, 12].map((n) => ({ id: `lc-${n}`, number: n, title: `P${n}`, submissions: [sub('Accepted', 1)] })),
  ],
});

/** Deterministic random numbers for tests. */
function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
}

describe("today's pool", () => {
  it('holds every card with a mistake, and first-try solves only when asked', () => {
    expect(duePool(deck, {}, false, at(15))).toHaveLength(10);
    expect(duePool(deck, {}, true, at(15))).toHaveLength(12);
  });

  it('keeps a card graded "Got it" out until its day comes, 3 days later', () => {
    const cards: Record<string, CardState> = { 'lc-1': review(undefined, 'gotit', at(15)) };
    expect(duePool(deck, cards, false, at(15, 23))).not.toContain('lc-1');
    expect(duePool(deck, cards, false, at(16))).not.toContain('lc-1');
    expect(duePool(deck, cards, false, at(17, 23))).not.toContain('lc-1');
    expect(duePool(deck, cards, false, at(18, 0))).toContain('lc-1');
  });

  it('brings a card graded "Forgot" back tomorrow, not later today', () => {
    const cards: Record<string, CardState> = { 'lc-2': review(undefined, 'forgot', at(15)) };
    expect(duePool(deck, cards, false, at(15, 22))).not.toContain('lc-2');
    expect(duePool(deck, cards, false, at(16, 0))).toContain('lc-2');
  });
});

describe('picking a session', () => {
  const pool = duePool(deck, {}, false, at(15));

  it('draws the chosen number of different cards from the pool', () => {
    for (const size of [3, 5, 10]) {
      const s = pickSession(pool, size, seeded(size));
      expect(s).toHaveLength(size);
      expect(new Set(s).size).toBe(size);
      expect(s.every((id) => pool.includes(id))).toBe(true);
    }
  });

  it('draws again on every start, so a restarted session is a new random set', () => {
    const draws = new Set(Array.from({ length: 20 }, (_, i) => pickSession(pool, 3, seeded(i + 1)).join(',')));
    expect(draws.size).toBeGreaterThan(15);
  });

  it('reaches every card over many draws (no card is starved)', () => {
    const seen = new Set<string>();
    const rand = seeded(7);
    for (let i = 0; i < 200; i++) pickSession(pool, 3, rand).forEach((id) => seen.add(id));
    expect(seen.size).toBe(pool.length);
  });

  it('takes the whole pool when it is smaller than the size, and leaves the pool untouched', () => {
    const small = ['lc-1', 'lc-2'];
    expect(pickSession(small, 5, seeded(1)).sort()).toEqual(small);
    expect(small).toEqual(['lc-1', 'lc-2']);
    expect(pickSession([], 3)).toEqual([]);
  });
});

describe('size choices', () => {
  it('offers 3, 5 and 10, disabling sizes bigger than what is due', () => {
    expect(sizeOptions(37).map((o) => [o.size, o.enabled])).toEqual([[3, true], [5, true], [10, true]]);
    expect(sizeOptions(4).map((o) => [o.size, o.enabled])).toEqual([[3, true], [5, false], [10, false]]);
  });

  it('offers "All N" when fewer than 3 are due, and nothing when none are', () => {
    expect(sizeOptions(2)).toEqual([{ size: 2, enabled: true, label: 'All 2' }]);
    expect(sizeOptions(0)).toEqual([]);
  });
});
