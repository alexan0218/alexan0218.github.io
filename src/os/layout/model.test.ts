import { describe, expect, it } from 'vitest';
import { addWidget, compactPages, defaultLayout, DOCK_MAX, firstFree, moveToDock, normalize, overlaps, placeAt, removeWidget, type Layout } from './model';

const apps = ['about', 'settings', 'terminal', 'timemachine', 'tomato'];
const g = { cols: 8, rows: 4 };

/** Every cell covered by more than one item, as "page:col:row". */
function collisions(l: Layout): string[] {
  const seen = new Map<string, number>();
  for (const [id, c] of Object.entries(l.items)) {
    const w = id.startsWith('w:') ? 2 : 1;
    for (let dc = 0; dc < w; dc++) for (let dr = 0; dr < w; dr++) {
      const k = `${c.page}:${c.col + dc}:${c.row + dr}`;
      seen.set(k, (seen.get(k) ?? 0) + 1);
    }
  }
  return [...seen].filter(([, n]) => n > 1).map(([k]) => k);
}

describe('layout model', () => {
  it('builds a default layout with every app exactly once and nothing overlapping', () => {
    const l = defaultLayout(apps, g);
    const all = [...Object.keys(l.items), ...l.dock];
    for (const a of apps) expect(all.filter((x) => x === a)).toHaveLength(1);
    expect(l.dock).toEqual(['tomato', 'terminal']);
    expect(l.items['w:clock']).toEqual({ page: 0, col: 0, row: 0 });
    expect(l.items['w:music']).toEqual({ page: 0, col: 2, row: 0 });
    expect(l.items.about).toEqual({ page: 0, col: 4, row: 0 });
    expect(collisions(l)).toEqual([]);
  });

  it('keeps empty cells: an item stays where it was dropped', () => {
    const l = placeAt(defaultLayout(apps, g), 'settings', { page: 0, col: 7, row: 3 }, g);
    expect(l.items.settings).toEqual({ page: 0, col: 7, row: 3 });
    expect(normalize(l, apps, g).items.settings).toEqual({ page: 0, col: 7, row: 3 });
  });

  it('swaps two icons when one is dropped on the other', () => {
    const l = defaultLayout(apps, g);
    const a = l.items.about;
    const s = l.items.settings;
    const r = placeAt(l, 'about', s, g);
    expect(r.items.about).toEqual(s);
    expect(r.items.settings).toEqual(a);
  });

  it('moves icons out of the way of a widget and clamps it inside the grid', () => {
    const l = defaultLayout(apps, g);
    const r = placeAt(l, 'w:clock', { page: 0, col: 7, row: 0 }, g);
    expect(r.items['w:clock']).toEqual({ page: 0, col: 6, row: 0 });
    expect(collisions(r)).toEqual([]);
    expect(Object.keys(r.items).sort()).toEqual(Object.keys(l.items).sort());
  });

  it('moves between the dock and the grid and respects dock rules', () => {
    const l = defaultLayout(apps, g);
    const d = moveToDock(l, 'about', 0);
    expect(d.dock[0]).toBe('about');
    expect(d.items.about).toBeUndefined();
    expect(moveToDock(l, 'w:clock')).toBe(l);
    const full: Layout = { dock: ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, DOCK_MAX), items: { x: { page: 0, col: 0, row: 0 } } };
    expect(moveToDock(full, 'x')).toBe(full);
    const back = placeAt(d, 'tomato', { page: 1, col: 3, row: 2 }, g);
    expect(back.dock).not.toContain('tomato');
    expect(back.items.tomato).toEqual({ page: 1, col: 3, row: 2 });
  });

  it('normalizes stored layouts: unknown, duplicate and out-of-bounds items, new apps, old list format', () => {
    const stored: Layout = {
      dock: ['terminal', 'w:music', 'gone'],
      items: { about: { page: 0, col: 9, row: 0 }, gone: { page: 0, col: 0, row: 0 }, 'w:nope': { page: 0, col: 0, row: 2 }, settings: { page: 0, col: 1, row: 1 } },
    };
    const n = normalize(stored, [...apps, 'newapp'], g);
    expect(n.dock).toEqual(['terminal']);
    expect(n.items.gone).toBeUndefined();
    expect(n.items['w:nope']).toBeUndefined();
    expect(n.items.settings).toEqual({ page: 0, col: 1, row: 1 });
    for (const id of ['about', 'w:music', 'timemachine', 'tomato', 'newapp']) expect(n.items[id]).toBeDefined();
    expect(collisions(n)).toEqual([]);

    const legacy = normalize({ dock: ['tomato'], pages: [['w:clock', 'about'], ['settings']] }, apps, g);
    expect(legacy.items['w:clock']).toEqual({ page: 0, col: 0, row: 0 });
    expect(legacy.items.about).toEqual({ page: 0, col: 2, row: 0 });
    expect(legacy.dock).toEqual(['tomato']);
  });

  it('adds and removes widgets, never apps', () => {
    const l = defaultLayout(apps, g);
    const { layout: a, id } = addWidget(l, 'w:clock', g, 0);
    expect(id).toBe('w:clock#2');
    expect(overlaps(a.items, id, a.items[id])).toEqual([]);
    expect(removeWidget(a, id).items[id]).toBeUndefined();
    expect(removeWidget(a, 'about')).toBe(a);
  });

  it('finds free spots on later pages and compacts empty pages', () => {
    expect(firstFree({ a: { page: 0, col: 0, row: 0 } }, 'b', { cols: 1, rows: 1 })).toEqual({ page: 1, col: 0, row: 0 });
    const l: Layout = { dock: [], items: { a: { page: 2, col: 0, row: 0 }, b: { page: 0, col: 1, row: 0 } } };
    expect(compactPages(l).items.a.page).toBe(1);
  });
});
