import { describe, expect, it } from 'vitest';
import { dayStart, dueLabel, isDue, MAX_INTERVAL, nextInterval, review, type CardState } from './schedule';

const at = (d: number, h = 10) => new Date(2026, 11, d, h).getTime();

describe('review schedule', () => {
  it('Got it: 3 days, then doubling, capped', () => {
    let s: CardState | undefined;
    const gaps: number[] = [];
    for (let i = 0; i < 8; i++) {
      s = review(s, 'gotit', at(1));
      gaps.push(s.interval);
    }
    expect(gaps).toEqual([3, 6, 12, 24, 48, MAX_INTERVAL, MAX_INTERVAL, MAX_INTERVAL]);
  });

  it('Forgot: back tomorrow and counted as a lapse; Shaky repeats the gap', () => {
    const s = review(review(undefined, 'gotit', at(1)), 'gotit', at(4));
    expect(s.interval).toBe(6);
    expect(review(s, 'shaky', at(10)).interval).toBe(6);
    const f = review(s, 'forgot', at(10));
    expect(f).toMatchObject({ interval: 1, lapses: 1, reviews: 3, grade: 'forgot' });
    expect(nextInterval(undefined, 'shaky')).toBe(1);
  });

  it('is due from local midnight of the due day', () => {
    const s = review(undefined, 'gotit', at(14, 23));
    expect(s.due).toBe(dayStart(at(17)));
    expect(isDue(s, at(16, 23))).toBe(false);
    expect(isDue(s, at(17, 0))).toBe(true);
    expect(isDue(undefined, at(1))).toBe(true);
    expect(dueLabel(s, at(14, 23))).toBe('in 3 days');
    expect(dueLabel(s, at(16, 9))).toBe('tomorrow');
    expect(dueLabel(s, at(17, 9))).toBe('due');
  });
});
