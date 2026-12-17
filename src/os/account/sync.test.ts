import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mergeRoadmap, sameRoadmap } from '@/apps/roadmap/sync';
import type { Saved as RoadmapDoc } from '@/apps/roadmap/store';
import { AccountError, type Saved } from './api';
import type { AppSync } from './store';
import { createSync, META_KEY, type SyncAdapter } from './sync';

/** An account server in memory, with the real endpoint's revision rule. */
function fakeServer() {
  const data = new Map<string, { doc: unknown; rev: number }>();
  let offline = false;
  let validToken = 'tok';
  const check = (token: string) => {
    if (offline) throw new AccountError('offline', 0);
    if (token !== validToken) throw new AccountError('Your session has ended.', 401);
  };
  return {
    data,
    setOffline: (v: boolean) => (offline = v),
    revoke: () => (validToken = 'other'),
    api: {
      async getData(token: string, app: string): Promise<Saved> {
        check(token);
        const d = data.get(app);
        return d ? { doc: structuredClone(d.doc), rev: d.rev, updatedAt: 1 } : { doc: null, rev: 0, updatedAt: 0 };
      },
      async putData(token: string, app: string, doc: unknown, rev: number) {
        check(token);
        const cur = data.get(app);
        if ((cur?.rev ?? 0) !== rev) throw new AccountError('conflict', 409, { doc: cur?.doc ?? null, rev: cur?.rev ?? 0, updatedAt: 1 });
        data.set(app, { doc: structuredClone(doc), rev: rev + 1 });
        return { rev: rev + 1, updatedAt: 1 };
      },
    },
  };
}

function memoryKV() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
}

const roadmap = (done: number[]): RoadmapDoc => ({ done, lists: [], hideDone: false });

/** One browser: its own Roadmap data and localStorage, logged in as `user` (or not). */
function browser(server: ReturnType<typeof fakeServer>, initial: number[] = [], user: string | null = 'alex') {
  const b = { doc: roadmap(initial), user, token: user ? 'tok' : null as string | null, kv: memoryKV(), status: {} as Record<string, AppSync>, authLost: 0 };
  const adapter: SyncAdapter<RoadmapDoc> = {
    app: 'roadmap',
    label: 'Roadmap',
    read: () => b.doc,
    write: (d) => void (b.doc = d),
    empty: () => roadmap([]),
    parse: (raw) => raw as RoadmapDoc,
    merge: mergeRoadmap,
    same: sameRoadmap,
    subscribe: () => () => undefined,
  };
  const sync = createSync({
    api: server.api,
    adapters: [adapter],
    token: () => b.token,
    user: () => b.user,
    onStatus: (app, s) => void (b.status[app] = s),
    onAuthLost: () => void (b.authLost++, (b.token = null)),
    storage: b.kv,
  });
  const done = () => [...b.doc.done].sort((x, y) => x - y);
  return Object.assign(b, { sync, done, tick: (n: number) => void (b.doc = { ...b.doc, done: [...b.doc.done, n] }), untick: (n: number) => void (b.doc = { ...b.doc, done: b.doc.done.filter((x) => x !== n) }) });
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('account sync', () => {
  it('first login uploads what the browser already had', async () => {
    const server = fakeServer();
    const a = browser(server, [1, 15]);
    expect(await a.sync.pullAll()).toBe(true);
    expect(server.data.get('roadmap')).toEqual({ doc: roadmap([1, 15]), rev: 1 });
    expect(a.status.roadmap.state).toBe('idle');
    expect(a.sync.unsaved()).toBe(false);
  });

  it('a second browser combines its ticks with the account; both end up the same', async () => {
    const server = fakeServer();
    const a = browser(server, [1, 15]);
    const b = browser(server, [70]);
    await a.sync.pullAll();
    await b.sync.pullAll();
    await a.sync.pullAll();
    expect(a.done()).toEqual([1, 15, 70]);
    expect(b.done()).toEqual([1, 15, 70]);
  });

  it('an untick in one browser reaches the other', async () => {
    const server = fakeServer();
    const a = browser(server, [1, 15]);
    const b = browser(server);
    await a.sync.pullAll();
    await b.sync.pullAll();
    a.untick(15);
    expect(await a.sync.flush()).toBe(true);
    await b.sync.pullAll();
    expect(b.done()).toEqual([1]);
  });

  it('two browsers saving from the same revision: the second merges instead of overwriting', async () => {
    const server = fakeServer();
    const a = browser(server, [1, 15]);
    const b = browser(server);
    await a.sync.pullAll();
    await b.sync.pullAll();
    a.tick(3);
    b.untick(15);
    b.tick(70);
    await a.sync.flush();
    expect(await b.sync.flush()).toBe(true); // refused once (409), merged, saved
    expect([...(server.data.get('roadmap')!.doc as RoadmapDoc).done].sort((x, y) => x - y)).toEqual([1, 3, 70]);
    expect(b.done()).toEqual([1, 3, 70]);
    await a.sync.pullAll();
    expect(a.done()).toEqual([1, 3, 70]);
  });

  it('offline: changes stay unsaved and go up once back online', async () => {
    const server = fakeServer();
    const a = browser(server, [1]);
    await a.sync.pullAll();
    server.setOffline(true);
    a.tick(2);
    expect(await a.sync.flush()).toBe(false);
    expect(a.status.roadmap.state).toBe('offline');
    expect(a.sync.unsaved()).toBe(true);
    server.setOffline(false);
    await vi.advanceTimersByTimeAsync(30_000); // the retry
    expect(a.status.roadmap.state).toBe('idle');
    expect((server.data.get('roadmap')!.doc as RoadmapDoc).done).toEqual([1, 2]);
    expect(a.sync.unsaved()).toBe(false);
  });

  it('a session the server no longer accepts is reported, and nothing is overwritten', async () => {
    const server = fakeServer();
    const a = browser(server, [1]);
    await a.sync.pullAll();
    server.revoke();
    a.tick(2);
    expect(await a.sync.flush()).toBe(false);
    expect(a.authLost).toBe(1);
    expect(a.done()).toEqual([1, 2]);
  });

  it('logged out: nothing is sent', async () => {
    const server = fakeServer();
    const a = browser(server, [1], null);
    expect(await a.sync.pullAll()).toBe(true);
    expect(server.data.size).toBe(0);
  });

  it('reset clears this browser; logging in as someone else first clears what another account left', async () => {
    const server = fakeServer();
    const a = browser(server, [1, 15]);
    await a.sync.pullAll();
    // Session ended without a logout; someone else logs in on this browser.
    a.sync.prepareLogin('alex');
    expect(a.done()).toEqual([1, 15]);
    a.sync.prepareLogin('sam');
    expect(a.done()).toEqual([]);
    expect(a.kv.getItem(META_KEY)).toBeNull();

    const b = browser(server, [9]);
    await b.sync.pullAll();
    b.sync.reset();
    expect(b.done()).toEqual([]);
    expect(b.kv.getItem(META_KEY)).toBeNull();
    expect((server.data.get('roadmap')!.doc as RoadmapDoc).done).toEqual([1, 15, 9]);
  });
});
