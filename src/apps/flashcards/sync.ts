import type { SyncAdapter } from '@/os/account/sync';
import type { CardState } from './schedule';
import { readSaved, useFlashcards, type Saved } from './store';

const FIELDS = ['interval', 'due', 'last', 'reviews', 'lapses', 'grade'] as const;
const sameCard = (a: CardState, b: CardState) => FIELDS.every((f) => a[f] === b[f]);

export const sameFlashcards = (a: Saved, b: Saved) => {
  const ka = Object.keys(a.cards);
  return a.includeClean === b.includeClean && ka.length === Object.keys(b.cards).length && ka.every((id) => b.cards[id] && sameCard(a.cards[id], b.cards[id]));
};

/** The card state with the later review (then more reviews) is the newer one. */
const newer = (a: CardState, b: CardState) => a.last > b.last || (a.last === b.last && a.reviews > b.reviews);

/**
 * Merge Flashcards review history. Reviews only move a card forward, so for each card the later review wins,
 * wherever it was made, and no card's history is dropped. The "include clean" setting: changed here since the
 * last read wins, else the account's.
 */
export function mergeFlashcards(base: Saved | null, local: Saved, server: Saved | null): Saved {
  if (!server) return local;
  const cards = { ...server.cards };
  for (const [id, c] of Object.entries(local.cards)) {
    if (!cards[id] || newer(c, cards[id])) cards[id] = c;
  }
  const includeClean = base === null || local.includeClean === base.includeClean ? server.includeClean : local.includeClean;
  return { cards, includeClean };
}

export const flashcardsSync: SyncAdapter<Saved> = {
  app: 'flashcards',
  label: 'Flashcards',
  read: () => {
    const s = useFlashcards.getState();
    return { cards: s.cards, includeClean: s.includeClean };
  },
  write: (d) => useFlashcards.setState({ cards: d.cards, includeClean: d.includeClean }),
  empty: () => ({ cards: {}, includeClean: false }),
  parse: readSaved,
  merge: mergeFlashcards,
  same: sameFlashcards,
  subscribe: (cb) =>
    useFlashcards.subscribe((s, p) => {
      if (s.cards !== p.cards || s.includeClean !== p.includeClean) cb();
    }),
};
