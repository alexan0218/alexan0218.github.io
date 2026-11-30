import { describe, expect, it } from 'vitest';
import { defaultLayout, flow, moveItem, reconcile, pruneEmptyPages } from './model';

const apps = ['about', 'settings', 'terminal', 'timemachine', 'tomato'];

describe('layout model', () => {
  it('builds a default layout with every app exactly once', () => {
    const l = defaultLayout(apps);
    const all = [...l.pages.flat(), ...l.dock];
    for (const a of apps) expect(all.filter((x) => x === a)).toHaveLength(1);
    expect(l.dock).toEqual(['tomato', 'terminal']);
  });

  it('reconcile drops unknown/duplicate ids and appends new apps', () => {
    const l = reconcile({ pages: [['about', 'gone', 'about', 'w:clock']], dock: ['terminal', 'w:music'] }, [...apps, 'newapp']);
    expect(l.dock).toEqual(['terminal']);
    expect(l.pages[0]).toEqual(['about', 'w:clock', 'settings', 'timemachine', 'tomato', 'newapp']);
  });

  it('flow carries overflow to following pages without losing items', () => {
    const pages = flow([['w:clock', 'w:music', 'a', 'b', 'c'], ['d']], 9);
    expect(pages).toEqual([['w:clock', 'w:music', 'a'], ['b', 'c', 'd']]);
    expect(flow([['a', 'b', 'c', 'd', 'e']], 2)).toEqual([['a', 'b'], ['c', 'd'], ['e']]);
  });

  it('moveItem reorders, moves between containers and respects dock rules', () => {
    const l = defaultLayout(apps);
    const a = moveItem(l, 'about', 'dock', 0);
    expect(a.dock[0]).toBe('about');
    expect(a.pages[0]).not.toContain('about');
    expect(moveItem(l, 'w:clock', 'dock')).toBe(l);
    const full = { pages: [['x']], dock: ['a', 'b', 'c', 'd', 'e', 'f'] };
    expect(moveItem(full, 'x', 'dock')).toBe(full);
    const r = moveItem(l, 'settings', 'page-0', 0);
    expect(r.pages[0][0]).toBe('settings');
    const p2 = moveItem(l, 'settings', 'page-1');
    expect(p2.pages[1]).toEqual(['settings']);
  });

  it('prunes empty pages but keeps one', () => {
    expect(pruneEmptyPages([[], ['a'], []])).toEqual([['a']]);
    expect(pruneEmptyPages([[]])).toEqual([[]]);
  });
});
