import { describe, expect, it } from 'vitest';
import { dayKey, fmtClock, fmtDuration, fullRadius, growth, MIN, skinColor, weekStart } from './model';

describe('tomato growth', () => {
  it('is a blossom for the first 5 minutes, opening as it goes', () => {
    expect(growth(0, 25 * MIN)).toMatchObject({ stage: 'blossom', bloom: 0, radius: 0 });
    expect(growth(2.5 * MIN, 25 * MIN).bloom).toBeCloseTo(0.5);
    expect(growth(4.9 * MIN, 25 * MIN).stage).toBe('blossom');
  });

  it('grows and ripens toward the set time', () => {
    const set = 25 * MIN;
    const g5 = growth(5 * MIN, set);
    const g15 = growth(15 * MIN, set);
    const g25 = growth(25 * MIN, set);
    expect(g5.stage).toBe('green');
    expect(g15.stage).toBe('turning');
    expect(g25.stage).toBe('ripe');
    expect(g5.radius).toBeLessThan(g15.radius);
    expect(g25.radius).toBeCloseTo(fullRadius(set));
    expect(g5.ripeness).toBe(0);
    expect(g25.ripeness).toBe(1);
    expect(g15.ripeness).toBeGreaterThan(0);
    expect(g15.ripeness).toBeLessThan(1);
  });

  it('makes longer sessions grow bigger tomatoes', () => {
    expect(fullRadius(10 * MIN)).toBeLessThan(fullRadius(25 * MIN));
    expect(fullRadius(25 * MIN)).toBeLessThan(fullRadius(60 * MIN));
    expect(fullRadius(500 * MIN)).toBe(fullRadius(90 * MIN));
  });

  it('turns from green to red', () => {
    const [r0, g0] = skinColor(0);
    const [r1, g1] = skinColor(1);
    expect(g0).toBeGreaterThan(r0);
    expect(r1).toBeGreaterThan(g1 * 4);
  });
});

describe('formatting and days', () => {
  it('formats clocks and durations', () => {
    expect(fmtClock(25 * MIN)).toBe('25:00');
    expect(fmtClock(61_500)).toBe('01:02');
    expect(fmtClock(90 * MIN)).toBe('1:30:00');
    expect(fmtDuration(75 * MIN)).toBe('1 h 15 min');
    expect(fmtDuration(25 * MIN)).toBe('25 min');
  });

  it('keys days by local date and weeks by Monday', () => {
    expect(dayKey(new Date(2026, 10, 30, 23, 59))).toBe('2026-11-30');
    expect(dayKey(new Date(2026, 11, 1, 0, 1))).toBe('2026-12-01');
    expect(weekStart('2026-11-30')).toBe('2026-11-30');
    expect(weekStart('2026-12-06')).toBe('2026-11-30');
  });
});
