import { describe, expect, it } from 'vitest';
import type { CardState } from './schedule';
import { mergeFlashcards, sameFlashcards } from './sync';

const card = (last: number, reviews = 1, grade: CardState['grade'] = 'gotit'): CardState => ({ interval: 3, due: last + 3, last, reviews, lapses: 0, grade });

describe('Flashcards merge', () => {
  it('per card, the later review wins, wherever it was made; no card is dropped', () => {
    const local = { cards: { 'lc-1': card(200), 'lc-2': card(100) }, includeClean: false };
    const server = { cards: { 'lc-1': card(150), 'lc-2': card(300, 2, 'forgot'), 'lc-3': card(50) }, includeClean: false };
    const m = mergeFlashcards(null, local, server);
    expect(m.cards['lc-1'].last).toBe(200);
    expect(m.cards['lc-2'].grade).toBe('forgot');
    expect(Object.keys(m.cards).sort()).toEqual(['lc-1', 'lc-2', 'lc-3']);
  });
  it('includeClean: changed here wins, else the account’s', () => {
    const b = { cards: {}, includeClean: false };
    expect(mergeFlashcards(b, { cards: {}, includeClean: true }, { cards: {}, includeClean: false }).includeClean).toBe(true);
    expect(mergeFlashcards(b, { cards: {}, includeClean: false }, { cards: {}, includeClean: true }).includeClean).toBe(true);
  });
  it('same compares every card field', () => {
    const a = { cards: { 'lc-1': card(1) }, includeClean: false };
    expect(sameFlashcards(a, { cards: { 'lc-1': card(1) }, includeClean: false })).toBe(true);
    expect(sameFlashcards(a, { cards: { 'lc-1': card(1, 2) }, includeClean: false })).toBe(false);
    expect(sameFlashcards(a, { cards: {}, includeClean: false })).toBe(false);
  });
});
