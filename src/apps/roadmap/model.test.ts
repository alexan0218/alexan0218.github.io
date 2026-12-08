import { describe, expect, it } from 'vitest';
import {
  BY_NUM, CATS, count, exportCode, GROUPS, onLists, ORDER, parseImport, PROBLEMS, search, stepCat, TICKABLE, byDiffThenNumber,
  type ListKey,
} from './model';

const on = (lists: ListKey[]) => PROBLEMS.filter((p) => onLists(p, lists));

describe('roadmap data', () => {
  it('has the 235-problem union of the four lists', () => {
    expect(PROBLEMS).toHaveLength(235);
    expect(new Set(PROBLEMS.map((p) => p.n)).size).toBe(235);
    expect(on(['G'])).toHaveLength(75);
    expect(on(['B'])).toHaveLength(75);
    expect(on(['T'])).toHaveLength(150);
    expect(on(['N'])).toHaveLength(150);
  });

  it('files every problem under one of the 29 categories, none empty', () => {
    expect(ORDER).toHaveLength(29);
    expect(GROUPS).toHaveLength(11);
    for (const p of PROBLEMS) expect(CATS[p.c], `${p.n} ${p.c}`).toBeDefined();
    for (const id of ORDER) expect(PROBLEMS.some((p) => p.c === id), id).toBe(true);
  });

  it('counts 569 tickable problems: 235 main + 334 follow-ups not among them', () => {
    expect(TICKABLE.size).toBe(569);
  });

  it('matches the claude.ai dashboard: Blind ∪ Grind = 110, NeetCode-only DP = 22', () => {
    expect(on(['B', 'G'])).toHaveLength(110);
    expect(on(['N']).filter((p) => p.c === 'dp')).toHaveLength(22);
  });
});

describe('progress helpers', () => {
  it('counts done problems among a set', () => {
    const dp = PROBLEMS.filter((p) => p.c === 'dp');
    const done = new Set([dp[0].n, dp[1].n, 99999]);
    expect(count(dp, done)).toEqual({ done: 2, all: dp.length });
  });

  it('searches by number prefix and by title', () => {
    expect(search(PROBLEMS, '15').map((p) => p.n)).toEqual(expect.arrayContaining([15, 150, 152, 153]));
    expect(search(PROBLEMS, '15').every((p) => String(p.n).startsWith('15'))).toBe(true);
    expect(search(PROBLEMS, '  two SUM ').map((p) => p.n)).toContain(1);
    expect(search(PROBLEMS, '')).toHaveLength(235);
  });

  it('sorts Easy → Medium → Hard, then by number', () => {
    const s = PROBLEMS.slice().sort(byDiffThenNumber);
    const firstM = s.findIndex((p) => p.d === 'M');
    const firstH = s.findIndex((p) => p.d === 'H');
    expect(s.slice(0, firstM).every((p) => p.d === 'E')).toBe(true);
    expect(s.slice(firstM, firstH).every((p) => p.d === 'M')).toBe(true);
    expect(s[0].n).toBeLessThan(s[1].n);
  });

  it('steps through categories with wrap-around', () => {
    expect(stepCat(ORDER[0], -1)).toBe(ORDER[ORDER.length - 1]);
    expect(stepCat(ORDER[ORDER.length - 1], 1)).toBe(ORDER[0]);
    expect(stepCat('nope', 1)).toBe(ORDER[1]);
  });
});

describe('import and export', () => {
  it('round-trips the export code', () => {
    const code = exportCode([200, 1, 15]);
    expect(code).toBe('1, 15, 200');
    expect(parseImport(code).nums).toEqual([1, 15, 200]);
  });

  it("reads the claude.ai dashboard's saved progress and plain JSON arrays", () => {
    expect(parseImport('{"done":[1,3,3,167],"at":1796638069000}')).toEqual({ nums: [1, 3, 167], unknown: [1796638069000] });
    expect(parseImport('[70, 322]').nums).toEqual([70, 322]);
  });

  it('keeps follow-up problems and reports numbers not on the roadmap', () => {
    // 1099 is only a follow-up (of Two Sum); 9999 is not on the roadmap at all.
    expect(BY_NUM.has(1099)).toBe(false);
    expect(TICKABLE.has(9999)).toBe(false);
    expect(parseImport('1099 9999')).toEqual({ nums: [1099], unknown: [9999] });
  });
});
