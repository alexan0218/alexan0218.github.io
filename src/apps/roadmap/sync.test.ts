import { describe, expect, it } from 'vitest';
import { mergeRoadmap, sameRoadmap } from './sync';

const doc = (done: number[], lists: ('G' | 'B' | 'T' | 'N')[] = [], hideDone = false) => ({ done, lists, hideDone });

describe('Roadmap three-way merge', () => {
  it('first login: ticks from the browser and the account are combined, none lost', () => {
    const m = mergeRoadmap(null, doc([1, 15]), doc([15, 70]));
    expect(new Set(m.done)).toEqual(new Set([1, 15, 70]));
  });
  it('nothing in the account yet: the browser copy goes up as is', () => {
    expect(mergeRoadmap(null, doc([1], ['N'], true), null)).toEqual(doc([1], ['N'], true));
  });
  it('an untick here since the last read is applied; ticks made elsewhere are kept', () => {
    const m = mergeRoadmap(doc([1, 15]), doc([1]), doc([1, 15, 70]));
    expect(new Set(m.done)).toEqual(new Set([1, 70]));
  });
  it('an untick made elsewhere is kept (not brought back from here)', () => {
    const m = mergeRoadmap(doc([1, 15]), doc([1, 15, 3]), doc([1]));
    expect(new Set(m.done)).toEqual(new Set([1, 3]));
  });
  it('settings: changed here wins, otherwise the account’s', () => {
    expect(mergeRoadmap(doc([], ['N']), doc([], ['B']), doc([], ['G'])).lists).toEqual(['B']);
    expect(mergeRoadmap(doc([], ['N']), doc([], ['N']), doc([], ['G'])).lists).toEqual(['G']);
    expect(mergeRoadmap(doc([], [], false), doc([], [], false), doc([], [], true)).hideDone).toBe(true);
  });
  it('same ignores tick order', () => {
    expect(sameRoadmap(doc([1, 2]), doc([2, 1]))).toBe(true);
    expect(sameRoadmap(doc([1, 2]), doc([1]))).toBe(false);
  });
});
