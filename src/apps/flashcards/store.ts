import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { guardedStorage } from '@/os/store/guarded';
import { GRADES, review, type CardState, type Grade } from './schedule';

/*
 * SAVED-PROGRESS CONTRACT. Read this before changing anything in this file.
 *
 * Your review history lives only in this browser's localStorage, under STORAGE_KEY, as
 *   {"state":{"cards":{"lc-269":{"interval":3,"due":…,"last":…,"reviews":2,"lapses":1,"grade":"gotit"}},
 *    "includeClean":false},"version":1}
 * (The cards themselves are never stored: they come from the server, unlocked by passkey, and stay in memory.)
 * When logged in, a copy is also kept in the account (src/os/account, merged by ./sync.ts); this browser copy
 * is still the working copy and must always load.
 *
 * - Never rename STORAGE_KEY, `cards`, or a card id. Card ids ("lc-<problem number>") are permanent.
 * - Change the saved shape only by adding fields, each optional with a default.
 * - Loading never drops a card's history, not even for a card the deck no longer has.
 * - Keep VERSION at 1 unless a change truly needs a migration; then bump it and teach readSaved the old
 *   shape. readSaved already accepts any version, older or newer.
 * - The fixtures in store.test.ts are frozen copies of real saved data. Never edit one to make a test
 *   pass; add a new one next to it.
 */
export const STORAGE_KEY = 'alexos.flashcards';
export const VERSION = 1;

export interface Saved {
  /** Review state per card id. */
  cards: Record<string, CardState>;
  /** Also review problems solved on the first try. */
  includeClean: boolean;
}

const num = (v: unknown, fallback: number, min = 0) => (typeof v === 'number' && Number.isFinite(v) && v >= min ? v : fallback);

function readCard(raw: unknown): CardState | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Record<string, unknown>;
  return {
    interval: num(c.interval, 0),
    due: num(c.due, 0),
    last: num(c.last, 0),
    reviews: Math.floor(num(c.reviews, 0)),
    lapses: Math.floor(num(c.lapses, 0)),
    grade: GRADES.includes(c.grade as Grade) ? (c.grade as Grade) : 'shaky',
  };
}

/** Read saved progress of any version, damaged or not, keeping every card it can make sense of. */
export function readSaved(raw: unknown): Saved {
  const s = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const cards: Record<string, CardState> = {};
  if (s.cards && typeof s.cards === 'object' && !Array.isArray(s.cards)) {
    for (const [id, v] of Object.entries(s.cards as Record<string, unknown>)) {
      const card = readCard(v);
      if (card) cards[id] = card;
    }
  }
  return { cards, includeClean: s.includeClean === true };
}

interface FlashcardsState extends Saved {
  grade: (id: string, grade: Grade, now?: number) => void;
  setIncludeClean: (v: boolean) => void;
}

export const useFlashcards = create<FlashcardsState>()(
  persist(
    (set, get) => ({
      cards: {},
      includeClean: false,
      grade: (id, grade, now = Date.now()) => set({ cards: { ...get().cards, [id]: review(get().cards[id], grade, now) } }),
      setIncludeClean: (v) => set({ includeClean: v }),
    }),
    {
      name: STORAGE_KEY,
      version: VERSION,
      storage: createJSONStorage(() => guardedStorage(VERSION)),
      partialize: (s): Saved => ({ cards: s.cards, includeClean: s.includeClean }),
      migrate: (saved) => readSaved(saved),
      merge: (saved, current) => ({ ...current, ...readSaved(saved) }),
    },
  ),
);

// Keep two alexOS tabs in step.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) void useFlashcards.persist.rehydrate();
  });
}
