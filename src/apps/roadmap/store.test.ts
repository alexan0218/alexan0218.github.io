import { afterEach, describe, expect, it, vi } from 'vitest';

/*
 * Visitors' progress exists only in their own browsers, so these tests load saved data exactly as browsers
 * hold it. The fixtures are frozen copies of real saved shapes: never edit one to make a test pass. If the
 * saved shape ever changes, add a new fixture beside the old ones, which must keep loading.
 */
const KEY = 'alexos.roadmap';

/** As saved by the first release (version 1, December 2026). */
const V1 = '{"state":{"done":[1,15,1099,70],"lists":["N","B"],"hideDone":true},"version":1}';

function memoryStorage(init: Record<string, string>) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
    keys: () => [...m.keys()],
  };
}

/** Start the app fresh in a browser whose storage holds `saved` under the progress key. */
async function open(saved?: string, extra: Record<string, string> = {}) {
  const ls = memoryStorage({ ...extra, ...(saved === undefined ? {} : { [KEY]: saved }) });
  vi.stubGlobal('localStorage', ls);
  vi.resetModules();
  const mod = await import('./store');
  const stored = () => JSON.parse(ls.getItem(KEY) ?? 'null');
  return { ls, stored, ...mod, s: mod.useRoadmap.getState };
}

afterEach(() => vi.unstubAllGlobals());

describe('saved progress', () => {
  it('keeps its storage key and version', async () => {
    const { STORAGE_KEY, VERSION } = await open();
    expect(STORAGE_KEY).toBe(KEY);
    expect(VERSION).toBe(1);
  });

  it('starts empty for a new visitor and saves the first tick in the version-1 shape', async () => {
    const { s, stored } = await open();
    expect(s().done).toEqual([]);
    s().setDone(1, true);
    expect(stored()).toEqual({ state: { done: [1], lists: [], hideDone: false }, version: 1 });
  });

  it('loads version-1 progress as saved today, and keeps it when saving', async () => {
    const { s, stored } = await open(V1);
    expect(s().done).toEqual([1, 15, 1099, 70]);
    expect(s().lists).toEqual(['N', 'B']);
    expect(s().hideDone).toBe(true);
    s().setDone(200, true);
    expect(stored()).toEqual({ state: { done: [1, 15, 1099, 70, 200], lists: ['N', 'B'], hideDone: true }, version: 1 });
  });

  it('keeps ticks for problems the roadmap no longer lists', async () => {
    const { s, stored } = await open('{"state":{"done":[1,98765]},"version":1}');
    expect(s().done).toEqual([1, 98765]);
    s().setDone(2, true);
    expect(stored().state.done).toEqual([1, 98765, 2]);
  });

  it('reads saves with no version or an older one', async () => {
    expect((await open('{"state":{"done":[5]}}')).s().done).toEqual([5]);
    const old = await open('{"state":{"done":[7],"lists":["G"]},"version":0}');
    expect(old.s().done).toEqual([7]);
    expect(old.s().lists).toEqual(['G']);
    expect(old.stored()).toEqual({ state: { done: [7], lists: ['G'], hideDone: false }, version: 1 });
  });

  it('keeps saved fields it does not know about', async () => {
    const { s, stored } = await open('{"state":{"done":[1],"lists":[],"hideDone":false,"notes":{"1":"hash map"}},"version":1}');
    s().setDone(3, true);
    expect(stored().state).toEqual({ done: [1, 3], lists: [], hideDone: false, notes: { 1: 'hash map' } });
  });

  it('reads progress from a newer version without ever overwriting it', async () => {
    const newer = '{"state":{"done":{"1":1796600000000,"15":1796700000000,"20":0},"streak":4},"version":3}';
    const { s, ls } = await open(newer);
    expect(s().done).toEqual([1, 15]);
    s().setDone(70, true);
    s().setHideDone(true);
    expect(ls.getItem(KEY)).toBe(newer);
  });

  it('cleans up damaged values without losing good ticks', async () => {
    const { s } = await open('{"state":{"done":[1,"15",15,null,-3,2.5,"x",70],"lists":["N","Z",7,"N"],"hideDone":"yes"},"version":1}');
    expect(s().done).toEqual([1, 15, 70]);
    expect(s().lists).toEqual(['N']);
    expect(s().hideDone).toBe(false);
  });

  it('sets unreadable data aside before anything can overwrite it', async () => {
    const broken = '{"state":{"done":[1,2,3';
    const { s, ls, stored, UNREADABLE_PREFIX } = await open(broken);
    expect(s().done).toEqual([]);
    const aside = ls.keys().filter((k) => k.startsWith(UNREADABLE_PREFIX));
    expect(aside).toHaveLength(1);
    expect(ls.getItem(aside[0])).toBe(broken);
    s().setDone(9, true);
    expect(stored().state.done).toEqual([9]);
    expect(ls.getItem(aside[0])).toBe(broken);
  });

  it('leaves the rest of alexOS storage alone', async () => {
    const { s, ls } = await open(V1, { 'alexos.windows': '{"x":1}' });
    s().setDone(2, true);
    expect(ls.getItem('alexos.windows')).toBe('{"x":1}');
  });

  it('merges imported numbers without removing or repeating any', async () => {
    const { s } = await open(V1);
    expect(s().merge([70, 2, 2, 3])).toBe(2);
    expect(s().done).toEqual([1, 15, 1099, 70, 2, 3]);
  });
});
