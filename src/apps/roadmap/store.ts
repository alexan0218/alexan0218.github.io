import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { guardedStorage, unreadablePrefix } from '@/os/store/guarded';
import type { ListKey } from './model';

/*
 * SAVED-PROGRESS CONTRACT. Read this before changing anything in this file.
 *
 * Each visitor's progress lives only in their own browser's localStorage, under STORAGE_KEY, as
 *   {"state":{"done":[1,15,1099],"lists":["N"],"hideDone":false},"version":1}
 * A visitor who is logged in also has a copy in their account (src/os/account, merged by ./sync.ts), but
 * this browser copy is still the working copy and the only one for everyone else: a change that can't read
 * this shape erases their progress.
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
export const UNREADABLE_PREFIX = unreadablePrefix(STORAGE_KEY);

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
      storage: createJSONStorage(() => guardedStorage(VERSION)),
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
