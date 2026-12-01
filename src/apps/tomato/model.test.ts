import { describe, expect, it } from 'vitest';
import { BLOSSOM_SHARE, clampDuration, dayKey, DURATION_MAX, DURATION_MIN, fmtClock, fmtDuration, fullRadius, growth, MIN, skinColor, weekStart } from './model';

describe('tomato growth', () => {
  it('is a blossom for the first fifth of the session, opening as it goes', () => {
    const set = 25 * MIN;
    expect(growth(0, set)).toMatchObject({ stage: 'blossom', bloom: 0, radius: 0 });
    expect(growth(set * BLOSSOM_SHARE * 0.5, set).bloom).toBeCloseTo(0.5);
    expect(growth(set * BLOSSOM_SHARE * 0.99, set).stage).toBe('blossom');
    expect(growth(set * BLOSSOM_SHARE, set).stage).toBe('green');
  });

  it('scales the stages to the session, so a 5-minute session still ends ripe', () => {
    for (const set of [5 * MIN, 25 * MIN, 90 * MIN]) {
      expect(growth(set * 0.1, set).stage).toBe('blossom');
      expect(growth(set * 0.3, set).stage).toBe('green');
      expect(growth(set * 0.6, set).stage).toBe('turning');
      expect(growth(set, set)).toMatchObject({ stage: 'ripe', ripeness: 1 });
      expect(growth(set, set).radius).toBeCloseTo(fullRadius(set));
    }
  });

  it('grows and ripens toward the set time', () => {
    const set = 25 * MIN;
    const a = growth(set * 0.3, set);
    const b = growth(set * 0.6, set);
    const c = growth(set, set);
    expect(a.radius).toBeLessThan(b.radius);
    expect(b.radius).toBeLessThan(c.radius);
    expect(a.ripeness).toBe(0);
    expect(b.ripeness).toBeGreaterThan(0);
    expect(b.ripeness).toBeLessThan(1);
  });

  it('makes longer sessions grow bigger tomatoes', () => {
    expect(fullRadius(5 * MIN)).toBeLessThan(fullRadius(25 * MIN));
    expect(fullRadius(25 * MIN)).toBeLessThan(fullRadius(60 * MIN));
    expect(fullRadius(500 * MIN)).toBe(fullRadius(DURATION_MAX));
  });

  it('turns from green to red', () => {
    const [r0, g0] = skinColor(0);
    const [r1, g1] = skinColor(1);
    expect(g0).toBeGreaterThan(r0);
    expect(r1).toBeGreaterThan(g1 * 3);
  });
});

describe('durations', () => {
  it('keeps sessions between 5 and 90 minutes, in whole seconds', () => {
    expect(clampDuration(MIN)).toBe(DURATION_MIN);
    expect(clampDuration(200 * MIN)).toBe(DURATION_MAX);
    expect(clampDuration(12 * MIN + 30_400)).toBe(12 * MIN + 30_000);
    expect(DURATION_MIN).toBe(5 * MIN);
  });
});

describe('formatting and days', () => {
  it('formats clocks and durations', () => {
    expect(fmtClock(25 * MIN)).toBe('25:00');
    expect(fmtClock(61_500)).toBe('01:02');
    expect(fmtClock(90 * MIN)).toBe('1:30:00');
    expect(fmtDuration(75 * MIN)).toBe('1 h 15 min');
    expect(fmtDuration(25 * MIN)).toBe('25 min');
    expect(fmtDuration(4 * MIN + 30_000)).toBe('4 min 30 s');
    expect(fmtDuration(40_000)).toBe('40 s');
    expect(fmtDuration(26 * MIN + 30_000)).toBe('26 min 30 s');
  });

  it('keys days by local date and weeks by Monday', () => {
    expect(dayKey(new Date(2026, 10, 30, 23, 59))).toBe('2026-11-30');
    expect(dayKey(new Date(2026, 11, 1, 0, 1))).toBe('2026-12-01');
    expect(weekStart('2026-11-30')).toBe('2026-11-30');
    expect(weekStart('2026-12-06')).toBe('2026-11-30');
  });
});
