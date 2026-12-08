import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import type { ListKey } from './model';

/*
 * SAVED-PROGRESS CONTRACT. Read this before changing anything in this file.
 *
 * Each visitor's progress lives only in their own browser's localStorage, under STORAGE_KEY, as
 *   {"state":{"done":[1,15,1099],"lists":["N"],"hideDone":false},"version":1}
 * There is no server copy, so a change that can't read this shape erases everyone's progress.
 *
 * - Never rename STORAGE_KEY or `done`. A number in `done` is a LeetCode problem number, forever.
 * - Change the saved shape only by adding fields, each optional with a default.
 * - Loading never drops a number from `done`, not even one the roadmap no longer lists.
 * - Keep VERSION at 1 unless a change truly needs a migration. Then bump it and teach readSaved the old
 *   shape. readSaved already accepts any version, older or newer.
 * - The fixtures in store.test.ts are frozen copies of real saved data. Never edit one to make a test
 *   pass; add a new one next to it.
 */
export const STORAGE_KEY = 'alexos.roadmap';
export const VERSION = 1;
/** Prefix for copies of saved data that couldn't be read, kept aside rather than overwritten. */
export const UNREADABLE_PREFIX = `${STORAGE_KEY}.unreadable-`;

const LIST_KEYS: readonly ListKey[] = ['G', 'B', 'T', 'N'];

export interface Saved {
  /** Ticked problem numbers: main problems and follow-ups alike, in the order they were ticked. */
  done: number[];
  /** List filter (empty = all four lists). */
  lists: ListKey[];
  hideDone: boolean;
}

const toNum = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && /^\s*\d+\s*$/.test(v) ? Number(v) : NaN);
const isProblemNumber = (n: number) => Number.isInteger(n) && n > 0;

/**
 * Read saved progress of any version, damaged or not, keeping every tick it can make sense of.
 * `done` may be an array of numbers (or numeric strings), or an object keyed by problem number.
 */
export function readSaved(raw: unknown): Saved {
  const s = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const d = s.done;
  const nums = Array.isArray(d)
    ? d.map(toNum)
    : d && typeof d === 'object'
      ? Object.entries(d as Record<string, unknown>).filter(([, v]) => Boolean(v)).map(([k]) => toNum(k))
      : [];
  const lists = Array.isArray(s.lists) ? s.lists.filter((k): k is ListKey => LIST_KEYS.includes(k as ListKey)) : [];
  return {
    done: [...new Set(nums.filter(isProblemNumber))],
    lists: [...new Set(lists)],
    hideDone: s.hideDone === true,
  };
}

const lsGet = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const lsSet = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* private mode or full storage: nothing to do */
  }
};

/** Parse a stored value: null if absent, 'unreadable' if it isn't saved progress at all. */
function parseStored(raw: string | null): { state: Record<string, unknown>; version?: unknown } | null | 'unreadable' {
  if (raw === null) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (v && typeof v === 'object' && 'state' in v && v.state && typeof v.state === 'object') {
      return v as { state: Record<string, unknown>; version?: unknown };
    }
  } catch {
    /* fall through */
  }
  return 'unreadable';
}

const keptAside = new Set<string>();
function setAside(raw: string) {
  if (keptAside.has(raw)) return;
  keptAside.add(raw);
  lsSet(`${UNREADABLE_PREFIX}${Date.now()}`, raw);
}

/**
 * localStorage with three guards, so saved progress is never silently lost:
 * 1. data that can't be read is copied aside before anything can overwrite it;
 * 2. saved fields this version doesn't know about are kept when it saves;
 * 3. an older version (an old tab left open) never overwrites data saved by a newer one.
 */
const progressStorage: StateStorage = {
  getItem: (k) => {
    const raw = lsGet(k);
    if (parseStored(raw) !== 'unreadable') return raw;
    setAside(raw!);
    return null;
  },
  setItem: (k, v) => {
    const raw = lsGet(k);
    const old = parseStored(raw);
    if (old === 'unreadable') setAside(raw!);
    else if (old) {
      if (typeof old.version === 'number' && old.version > VERSION) return;
      const next = JSON.parse(v) as { state: Record<string, unknown> };
      next.state = { ...old.state, ...next.state };
      v = JSON.stringify(next);
    }
    lsSet(k, v);
  },
  removeItem: (k) => {
    try {
      localStorage.removeItem(k);
    } catch {
      /* ignore */
    }
  },
};

interface RoadmapState extends Saved {
  setDone: (n: number, on: boolean) => void;
  toggleList: (k: ListKey) => void;
  clearLists: () => void;
  setHideDone: (v: boolean) => void;
  /** Add numbers to the progress (never removes any). Returns how many were new. */
  merge: (nums: number[]) => number;
}

/**
 * Each visitor's own progress, kept only in their browser: nothing is sent anywhere.
 * localStorage rather than sessionStorage, so progress survives closing the tab.
 */
export const useRoadmap = create<RoadmapState>()(
  persist(
    (set, get) => ({
      done: [],
      lists: [],
      hideDone: false,
      setDone: (n, on) => {
        const has = get().done.includes(n);
        if (on && !has) set({ done: [...get().done, n] });
        else if (!on && has) set({ done: get().done.filter((x) => x !== n) });
      },
      toggleList: (k) => set({ lists: get().lists.includes(k) ? get().lists.filter((x) => x !== k) : [...get().lists, k] }),
      clearLists: () => set({ lists: [] }),
      setHideDone: (v) => set({ hideDone: v }),
      merge: (nums) => {
        const cur = new Set(get().done);
        const add = [...new Set(nums)].filter((n) => !cur.has(n));
        if (add.length) set({ done: [...get().done, ...add] });
        return add.length;
      },
    }),
    {
      name: STORAGE_KEY,
      version: VERSION,
      storage: createJSONStorage(() => progressStorage),
      partialize: (s): Saved => ({ done: s.done, lists: s.lists, hideDone: s.hideDone }),
      // Called for a save from any other version, older or newer.
      migrate: (saved) => readSaved(saved),
      merge: (saved, current) => ({ ...current, ...readSaved(saved) }),
    },
  ),
);

// Keep two alexOS tabs in step: ticks made in one show up in the other.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) void useRoadmap.persist.rehydrate();
  });
}
