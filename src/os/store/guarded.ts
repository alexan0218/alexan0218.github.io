import type { StateStorage } from 'zustand/middleware';

/*
 * localStorage for data that exists only in a visitor's browser (Roadmap ticks, Flashcards reviews),
 * where losing it means losing it for good. Use it with zustand `persist` through createJSONStorage.
 *
 * Three guards, so saved data is never silently lost:
 * 1. data that can't be read is copied aside (under `<key>.unreadable-<time>`) before anything can
 *    overwrite it;
 * 2. saved fields the running version doesn't know about are kept when it saves;
 * 3. an older version (an old tab left open) never overwrites data saved by a newer one.
 */

/** Prefix for copies of saved data that couldn't be read, kept aside rather than overwritten. */
export const unreadablePrefix = (key: string) => `${key}.unreadable-`;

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

/** Parse a stored value: null if absent, 'unreadable' if it isn't zustand-persisted state at all. */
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
function setAside(key: string, raw: string) {
  const id = `${key}\0${raw}`;
  if (keptAside.has(id)) return;
  keptAside.add(id);
  lsSet(`${unreadablePrefix(key)}${Date.now()}`, raw);
}

/** Storage for a persisted store whose current saved-format version is `version`. */
export function guardedStorage(version: number): StateStorage {
  return {
    getItem: (k) => {
      const raw = lsGet(k);
      if (parseStored(raw) !== 'unreadable') return raw;
      setAside(k, raw!);
      return null;
    },
    setItem: (k, v) => {
      const raw = lsGet(k);
      const old = parseStored(raw);
      if (old === 'unreadable') setAside(k, raw!);
      else if (old) {
        if (typeof old.version === 'number' && old.version > version) return;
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
}
