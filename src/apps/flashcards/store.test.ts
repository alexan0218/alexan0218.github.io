import { afterEach, describe, expect, it, vi } from 'vitest';

/*
 * Review history exists only in the browser, so these tests load saved data exactly as browsers hold
 * it. The fixtures are frozen copies of real saved shapes: never edit one to make a test pass. If the
 * shape ever changes, add a new fixture beside the old ones, which must keep loading.
 */
const KEY = 'alexos.flashcards';

/** As saved by the first release (version 1, December 2026). */
const V1 =
  '{"state":{"cards":{"lc-269":{"interval":3,"due":1797379200000,"last":1797292800000,"reviews":2,"lapses":1,"grade":"gotit"},"lc-19":{"interval":1,"due":1797292800000,"last":1797206400000,"reviews":1,"lapses":1,"grade":"forgot"}},"includeClean":true},"version":1}';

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

async function open(saved?: string) {
  const ls = memoryStorage(saved === undefined ? {} : { [KEY]: saved });
  vi.stubGlobal('localStorage', ls);
  vi.resetModules();
  const mod = await import('./store');
  const stored = () => JSON.parse(ls.getItem(KEY) ?? 'null');
  return { ls, stored, ...mod, s: mod.useFlashcards.getState };
}

afterEach(() => vi.unstubAllGlobals());

describe('saved review progress', () => {
  it('keeps its storage key and version', async () => {
    const { STORAGE_KEY, VERSION } = await open();
    expect(STORAGE_KEY).toBe(KEY);
    expect(VERSION).toBe(1);
  });

  it('starts empty and saves the first review in the version-1 shape', async () => {
    const { s, stored } = await open();
    const now = new Date(2026, 11, 14, 9, 30).getTime();
    s().grade('lc-1', 'gotit', now);
    expect(stored()).toEqual({
      state: {
        cards: { 'lc-1': { interval: 3, due: new Date(2026, 11, 17).getTime(), last: now, reviews: 1, lapses: 0, grade: 'gotit' } },
        includeClean: false,
      },
      version: 1,
    });
  });

  it('loads version-1 progress as saved today, and keeps it when saving', async () => {
    const { s, stored } = await open(V1);
    expect(Object.keys(s().cards)).toEqual(['lc-269', 'lc-19']);
    expect(s().cards['lc-269']).toMatchObject({ interval: 3, reviews: 2, lapses: 1, grade: 'gotit' });
    expect(s().includeClean).toBe(true);
    s().grade('lc-269', 'gotit', 1797379200000);
    expect(stored().state.cards['lc-269']).toMatchObject({ interval: 6, reviews: 3 });
    expect(stored().state.cards['lc-19']).toEqual(JSON.parse(V1).state.cards['lc-19']);
  });

  it('keeps history for cards the deck no longer has, and fields it does not know', async () => {
    const { s, stored } = await open('{"state":{"cards":{"lc-99999":{"interval":6,"due":1,"last":1,"reviews":4,"lapses":0,"grade":"gotit","ease":2.5}},"streak":3},"version":1}');
    expect(s().cards['lc-99999'].interval).toBe(6);
    s().grade('lc-1', 'forgot', 1797292800000);
    expect(stored().state.cards['lc-99999']).toBeDefined();
    expect(stored().state.streak).toBe(3);
  });

  it('reads saves from older and newer versions, and never overwrites a newer one', async () => {
    expect(Object.keys((await open('{"state":{"cards":{"lc-1":{"interval":1}}}}')).s().cards)).toEqual(['lc-1']);
    const newer = '{"state":{"cards":{"lc-5":{"interval":12,"due":5,"last":4,"reviews":7,"lapses":2,"grade":"shaky"}},"decks":{"sd":{}}},"version":2}';
    const { s, ls } = await open(newer);
    expect(s().cards['lc-5'].interval).toBe(12);
    s().grade('lc-5', 'gotit', 1797292800000);
    expect(ls.getItem(KEY)).toBe(newer);
  });

  it('cleans up damaged values without losing cards', async () => {
    const { s } = await open('{"state":{"cards":{"lc-1":{"interval":-4,"due":"x","reviews":2.7,"grade":"meh"},"lc-2":null,"lc-3":5},"includeClean":"yes"},"version":1}');
    expect(s().cards).toEqual({ 'lc-1': { interval: 0, due: 0, last: 0, reviews: 2, lapses: 0, grade: 'shaky' } });
    expect(s().includeClean).toBe(false);
  });

  it('sets unreadable data aside before anything can overwrite it', async () => {
    const broken = '{"state":{"cards":{"lc-1":{"interval":3';
    const { s, ls } = await open(broken);
    expect(s().cards).toEqual({});
    const aside = ls.keys().filter((k) => k.startsWith(`${KEY}.unreadable-`));
    expect(aside.map((k) => ls.getItem(k))).toEqual([broken]);
  });
});
