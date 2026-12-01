import { describe, expect, it } from 'vitest';
import { BUDGET_MB, LIMIT, SYSTEM_MB, toEvict, usage, visibleIds } from './memory';
import type { WinState } from './store/windows';

const mem: Record<string, number> = { tomato: 420, timemachine: 180, terminal: 90, about: 60, settings: 40 };
const memOf = (id: string) => mem[id];
const win = (appId: string, z: number, minimized = false): WinState => ({ id: appId, appId, args: {}, x: 0, y: 0, w: 1, h: 1, z, minimized, maximized: false });

describe('memory model', () => {
  it('adds the system base and every open app', () => {
    const u = usage([win('about', 1), win('tomato', 2)], memOf);
    expect(u.used).toBe(SYSTEM_MB + 480);
    expect(u.apps.map((a) => a.appId)).toEqual(['tomato', 'about']);
    expect(u.ratio).toBeCloseTo((SYSTEM_MB + 480) / BUDGET_MB);
  });

  it('closes background apps, least recently used first, until under the limit', () => {
    const all = [win('timemachine', 1, true), win('terminal', 2, true), win('about', 3, true), win('settings', 4), win('tomato', 5)];
    expect(usage(all, memOf).ratio).toBeGreaterThan(LIMIT);
    const visible = visibleIds(all, false);
    const out = toEvict(all, visible, memOf).map((w) => w.appId);
    expect(out).toEqual(['timemachine']);
    const left = all.filter((w) => !out.includes(w.appId));
    expect(usage(left, memOf).ratio).toBeLessThanOrEqual(LIMIT);
  });

  it('never closes windows on screen, and on phones only the front app is on screen', () => {
    const all = [win('timemachine', 1), win('terminal', 2), win('about', 3), win('tomato', 4), win('settings', 5)];
    expect(toEvict(all, visibleIds(all, false), memOf)).toEqual([]);
    expect(toEvict(all, visibleIds(all, true), memOf).map((w) => w.appId)).toEqual(['timemachine']);
  });
});
