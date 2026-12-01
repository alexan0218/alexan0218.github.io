import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dayKey, DURATION_MAX, DURATION_MIN, hasFruit, MIN, SEC } from './model';
import { focusMsOf, recoverStale, STALE_MS, useFocus, useJars } from './store';

const T0 = new Date(2026, 11, 1, 10, 0, 0).getTime();
const today = () => useJars.getState().days[dayKey(T0)] ?? [];

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  useFocus.setState({ status: 'idle', setMs: 25 * MIN, banked: 0, speed: 1, pendingHarvest: null, notice: null });
  useJars.setState({ loaded: true, days: {} });
});
afterEach(() => vi.useRealTimers());

describe('session length', () => {
  it('takes minutes and seconds, from 5 to 90 minutes', () => {
    const f = useFocus.getState();
    f.setDuration(7 * MIN + 45 * SEC);
    expect(useFocus.getState().setMs).toBe(7 * MIN + 45 * SEC);
    f.setDuration(2 * MIN);
    expect(useFocus.getState().setMs).toBe(DURATION_MIN);
    f.setDuration(90 * MIN + 30 * SEC);
    expect(useFocus.getState().setMs).toBe(DURATION_MAX);
  });
});

describe('ending a session', () => {
  it('logs a session sent to the background with the focus so far, and grows its tomato', () => {
    useFocus.getState().start();
    vi.advanceTimersByTime(12 * MIN);
    const s = useFocus.getState().stop('background');
    expect(s).toMatchObject({ focusMs: 12 * MIN, reason: 'background', completed: false });
    expect(hasFruit(s!)).toBe(true);
    expect(useFocus.getState().status).toBe('idle');
    expect(useFocus.getState().pendingHarvest).toBe(s!.id);
    expect(useFocus.getState().notice).toMatch(/background/);
    expect(today()).toHaveLength(1);
  });

  it('logs a session closed during the blossom, without a tomato', () => {
    useFocus.getState().start();
    vi.advanceTimersByTime(3 * MIN); // the blossom lasts 5 of 25 minutes
    const s = useFocus.getState().stop('closed');
    expect(s).toMatchObject({ focusMs: 3 * MIN, radius: 0, reason: 'closed' });
    expect(useFocus.getState().pendingHarvest).toBeNull();
    expect(today()).toHaveLength(1);
  });

  it('drops sessions under a minute', () => {
    useFocus.getState().start();
    vi.advanceTimersByTime(40 * SEC);
    expect(useFocus.getState().stop('stopped')).toBeNull();
    expect(today()).toHaveLength(0);
    expect(useFocus.getState().notice).toMatch(/Under a minute/);
  });

  it('leaves pauses out of the focus time', () => {
    const f = useFocus.getState();
    f.start();
    vi.advanceTimersByTime(4 * MIN);
    f.pause();
    vi.advanceTimersByTime(30 * MIN);
    f.resume();
    vi.advanceTimersByTime(2 * MIN);
    expect(useFocus.getState().stop('stopped')!.focusMs).toBe(6 * MIN);
  });

  it('ends a session left running when the page closed where the app was last seen', () => {
    useFocus.getState().start();
    vi.advanceTimersByTime(8 * MIN);
    useFocus.getState().beat();
    vi.advanceTimersByTime(3 * 60 * MIN); // the page was gone for hours
    const s = recoverStale();
    expect(s).toMatchObject({ focusMs: 8 * MIN, reason: 'closed', end: T0 + 8 * MIN });
  });

  it('keeps a session whose heartbeat is fresh', () => {
    useFocus.getState().start();
    vi.advanceTimersByTime(STALE_MS - 1000);
    expect(recoverStale()).toBeNull();
    expect(useFocus.getState().status).toBe('running');
  });
});

describe('debug clock', () => {
  it('speeds focus time up without touching real timestamps, and skips ahead', () => {
    const f = useFocus.getState();
    f.start();
    f.setSpeed(60);
    vi.advanceTimersByTime(10 * SEC);
    expect(focusMsOf(useFocus.getState())).toBe(10 * MIN);
    useFocus.getState().skip(5 * MIN);
    expect(focusMsOf(useFocus.getState())).toBe(15 * MIN);
    const s = useFocus.getState().stop('stopped')!;
    expect(s.focusMs).toBe(15 * MIN);
    expect(s.end).toBe(T0 + 10 * SEC);
  });
});

describe('log', () => {
  it('deletes a session from its day (and so from that jar), and undo puts it back', () => {
    const f = useFocus.getState();
    f.start();
    vi.advanceTimersByTime(25 * MIN);
    const a = useFocus.getState().stop('done')!;
    vi.advanceTimersByTime(MIN);
    useFocus.getState().start();
    vi.advanceTimersByTime(10 * MIN);
    const b = useFocus.getState().stop('stopped')!;
    expect(today().map((s) => s.id)).toEqual([a.id, b.id]);
    const removed = useJars.getState().remove(a.id);
    expect(removed?.id).toBe(a.id);
    expect(today().map((s) => s.id)).toEqual([b.id]);
    useJars.getState().add(removed!);
    expect(today().map((s) => s.id)).toEqual([a.id, b.id]);
    useJars.getState().remove(a.id);
    useJars.getState().remove(b.id);
    expect(useJars.getState().days[dayKey(T0)]).toBeUndefined();
  });
});
