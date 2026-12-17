import { AccountError, type AccountsApi, type Saved } from './api';
import type { AppSync } from './store';

/**
 * Keeps each app's progress (Roadmap ticks, Flashcards reviews) in step with the logged-in account.
 *
 * The browser copy (the app's own localStorage store) stays the working copy: the app reads and writes it as
 * before, and it still loads with nobody logged in. When someone is logged in:
 *   - after a change, the app's data is saved to the account (a second later, or right away when the page hides);
 *   - on login, on start, and when alexOS comes back to the front, the account's copy is read and merged in.
 * Every save names the account revision it was based on. If another browser saved in between, the server
 * refuses; we then merge three ways: what we last read from the account (`base`), what's here now, and what the
 * account holds now. So changes made in two browsers, or offline, all survive.
 *
 * `base` and its revision are kept per app in localStorage under META_KEY, with the account they belong to.
 */
export interface SyncAdapter<D> {
  /** Name on the server: /data/<app>. */
  app: string;
  label: string;
  /** The app's current data. */
  read(): D;
  /** Replace the app's data (saves to its localStorage store as usual). */
  write(d: D): void;
  empty(): D;
  /** Read data from the server or from META_KEY, damaged or not. */
  parse(raw: unknown): D;
  /** Three-way merge. base = last copy read from the account (null = never, e.g. first login); server null = account has none. */
  merge(base: D | null, local: D, server: D | null): D;
  same(a: D, b: D): boolean;
  /** Call `cb` after the app's data changes. Returns an unsubscribe. */
  subscribe(cb: () => void): () => void;
}

interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export interface SyncDeps {
  api: Pick<AccountsApi, 'getData' | 'putData'>;
  // Each adapter is for its own data type; the engine only passes an adapter's data back to the same adapter.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adapters: SyncAdapter<any>[];
  /** The live session's token, or null. */
  token(): string | null;
  /** Account key of the logged-in user, or null. */
  user(): string | null;
  onStatus(app: string, s: AppSync): void;
  /** The server no longer accepts the token (session ended or logged out elsewhere). */
  onAuthLost(): void;
  storage: KV;
  now?: () => number;
  debounceMs?: number;
}

export const META_KEY = 'alexos.account.sync';
interface Meta {
  user: string;
  apps: Record<string, { rev: number; base: unknown }>;
}

const RETRY_MS = 30_000;
const PULL_GAP_MS = 15_000;

export function createSync(deps: SyncDeps) {
  const now = deps.now ?? Date.now;
  const debounceMs = deps.debounceMs ?? 1000;
  const chains = new Map<string, Promise<unknown>>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  let retry: ReturnType<typeof setTimeout> | undefined;
  let lastPull = 0;

  // ---- what we last read from the account, per app ----
  const readMeta = (): Meta | null => {
    try {
      const m = JSON.parse(deps.storage.getItem(META_KEY) ?? 'null') as Meta | null;
      return m && typeof m.user === 'string' && m.apps && typeof m.apps === 'object' ? m : null;
    } catch {
      return null;
    }
  };
  const getMeta = (app: string) => {
    const m = readMeta();
    return m && m.user === deps.user() ? (m.apps[app] ?? null) : null;
  };
  const setMeta = (app: string, v: { rev: number; base: unknown }) => {
    const user = deps.user();
    if (!user) return;
    const m = readMeta();
    const apps = m && m.user === user ? m.apps : {};
    deps.storage.setItem(META_KEY, JSON.stringify({ user, apps: { ...apps, [app]: v } }));
  };

  /** Run per app, one at a time. */
  function queue<T>(app: string, fn: () => Promise<T>): Promise<T> {
    const p = (chains.get(app) ?? Promise.resolve()).catch(() => undefined).then(fn);
    chains.set(app, p);
    return p;
  }

  const status = (app: string, s: AppSync) => deps.onStatus(app, s);
  const lastOk = new Map<string, number>();
  const ok = (app: string) => {
    lastOk.set(app, now());
    status(app, { state: 'idle', at: now() });
  };

  /**
   * Bring one app and the account in step. mode 'push': save local changes (if any) against the last revision
   * read, falling back to a merge on a clash. mode 'pull': read the account, merge, and save the result if
   * it differs. Returns true when the two match afterwards.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async function syncApp(a: SyncAdapter<any>, mode: 'push' | 'pull', keepalive = false): Promise<boolean> {
    const token = deps.token();
    if (!token) return true;
    const meta = getMeta(a.app);
    const base = meta ? a.parse(meta.base) : null;
    if (mode === 'push' && meta && a.same(a.read(), base)) return true;
    status(a.app, { state: 'saving', at: lastOk.get(a.app) ?? 0 });
    try {
      let server: Saved;
      if (mode === 'push' && meta) {
        const local = a.read();
        try {
          const w = await deps.api.putData(token, a.app, local, meta.rev, keepalive);
          setMeta(a.app, { rev: w.rev, base: local });
          ok(a.app);
          return true;
        } catch (e) {
          if (!(e instanceof AccountError && e.status === 409)) throw e;
          server = e.body as Saved;
        }
      } else {
        server = await deps.api.getData(token, a.app);
      }
      for (let attempt = 0; attempt < 4; attempt++) {
        const theirs = server.doc ? a.parse(server.doc) : null;
        const local = a.read();
        const merged = a.merge(base, local, theirs);
        if (!a.same(merged, local)) a.write(merged);
        if (a.same(merged, theirs ?? a.empty())) {
          setMeta(a.app, { rev: server.rev, base: merged });
          ok(a.app);
          return true;
        }
        try {
          const w = await deps.api.putData(token, a.app, merged, server.rev, keepalive);
          setMeta(a.app, { rev: w.rev, base: merged });
          ok(a.app);
          return true;
        } catch (e) {
          if (!(e instanceof AccountError && e.status === 409)) throw e;
          server = e.body as Saved;
        }
      }
      throw new AccountError('Another browser kept saving at the same moment. Will try again.', 409);
    } catch (e) {
      const err = e instanceof AccountError ? e : new AccountError((e as Error).message ?? 'Something went wrong.', -1);
      if (err.status === 401) {
        deps.onAuthLost();
        status(a.app, { state: 'error', at: lastOk.get(a.app) ?? 0, error: 'Session ended' });
        return false;
      }
      status(a.app, { state: err.status === 0 ? 'offline' : 'error', at: lastOk.get(a.app) ?? 0, error: err.message });
      clearTimeout(retry);
      retry = setTimeout(() => void pullAll(), RETRY_MS);
      return false;
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const schedulePush = (a: SyncAdapter<any>) => {
    if (!deps.token()) return;
    clearTimeout(timers.get(a.app));
    timers.set(a.app, setTimeout(() => {
      timers.delete(a.app);
      void queue(a.app, () => syncApp(a, 'push'));
    }, debounceMs));
  };

  /** Read every app's account copy and merge. True if all are in step. */
  async function pullAll(): Promise<boolean> {
    if (!deps.token()) return true;
    lastPull = now();
    const r = await Promise.all(deps.adapters.map((a) => queue(a.app, () => syncApp(a, 'pull'))));
    return r.every(Boolean);
  }

  /** Save every pending change now. True if all reached the account. */
  async function flush(keepalive = false): Promise<boolean> {
    for (const t of timers.values()) clearTimeout(t);
    timers.clear();
    const r = await Promise.all(deps.adapters.map((a) => queue(a.app, () => syncApp(a, 'push', keepalive))));
    return r.every(Boolean);
  }

  return {
    pullAll,
    flush,
    /** Changes not yet saved to the account this browser last synced with (also after its session ended). */
    unsaved(): boolean {
      if (timers.size) return true;
      const meta = readMeta();
      return deps.adapters.some((a) => {
        const m = meta?.apps[a.app];
        return m ? !a.same(a.read(), a.parse(m.base)) : !a.same(a.read(), a.empty());
      });
    },
    /**
     * Before logging in as `user`: if this browser still holds progress of a different account (its session
     * ended without a logout), clear it, so it isn't merged into this one.
     */
    prepareLogin(user: string) {
      const m = readMeta();
      if (m && m.user !== user) {
        for (const a of deps.adapters) a.write(a.empty());
        deps.storage.removeItem(META_KEY);
      }
    },
    /** After logging out: clear progress from this browser (it stays in the account). */
    reset() {
      for (const t of timers.values()) clearTimeout(t);
      timers.clear();
      clearTimeout(retry);
      deps.storage.removeItem(META_KEY);
      for (const a of deps.adapters) a.write(a.empty());
    },
    /** Start watching for changes and for alexOS coming back to the front. Returns a stop function. */
    start(): () => void {
      const unsubs = deps.adapters.map((a) => a.subscribe(() => schedulePush(a)));
      const onFront = () => {
        if (document.visibilityState === 'visible' && now() - lastPull > PULL_GAP_MS) void pullAll();
        if (document.visibilityState === 'hidden' && timers.size) void flush(true);
      };
      const onOnline = () => void pullAll();
      if (typeof window !== 'undefined') {
        document.addEventListener('visibilitychange', onFront);
        window.addEventListener('focus', onFront);
        window.addEventListener('online', onOnline);
      }
      void pullAll();
      return () => {
        unsubs.forEach((u) => u());
        if (typeof window !== 'undefined') {
          document.removeEventListener('visibilitychange', onFront);
          window.removeEventListener('focus', onFront);
          window.removeEventListener('online', onOnline);
        }
      };
    },
  };
}
export type Sync = ReturnType<typeof createSync>;
