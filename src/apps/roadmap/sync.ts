import type { SyncAdapter } from '@/os/account/sync';
import { readSaved, useRoadmap, type Saved } from './store';

const sameSet = <T,>(a: readonly T[], b: readonly T[]) => {
  const s = new Set(a);
  return s.size === new Set(b).size && b.every((x) => s.has(x));
};

/** A setting changed here since the last read wins; otherwise the account's value does. */
function pick<T>(base: T | null, local: T, server: T | null, eq: (a: T, b: T) => boolean): T {
  if (server === null) return local;
  if (base === null) return server;
  return eq(local, base) ? server : local;
}

export const sameRoadmap = (a: Saved, b: Saved) => sameSet(a.done, b.done) && sameSet(a.lists, b.lists) && a.hideDone === b.hideDone;

/**
 * Three-way merge of Roadmap progress. A problem ticked or unticked here since the last read is applied to the
 * account's copy; ticks made elsewhere are kept. With no last read (first login), ticks are combined: none is lost.
 */
export function mergeRoadmap(base: Saved | null, local: Saved, server: Saved | null): Saved {
  if (!server) return local;
  const had = new Set(base?.done ?? []);
  const has = new Set(local.done);
  const added = local.done.filter((n) => !had.has(n));
  const removed = new Set((base?.done ?? []).filter((n) => !has.has(n)));
  return {
    done: [...new Set([...server.done, ...added])].filter((n) => !removed.has(n)),
    lists: pick(base && base.lists, local.lists, server.lists, sameSet),
    hideDone: pick(base && base.hideDone, local.hideDone, server.hideDone, (x, y) => x === y),
  };
}

export const roadmapSync: SyncAdapter<Saved> = {
  app: 'roadmap',
  label: 'Roadmap',
  read: () => {
    const s = useRoadmap.getState();
    return { done: s.done, lists: s.lists, hideDone: s.hideDone };
  },
  write: (d) => useRoadmap.setState({ done: d.done, lists: d.lists, hideDone: d.hideDone }),
  empty: () => ({ done: [], lists: [], hideDone: false }),
  parse: readSaved,
  merge: mergeRoadmap,
  same: sameRoadmap,
  subscribe: (cb) =>
    useRoadmap.subscribe((s, p) => {
      if (s.done !== p.done || s.lists !== p.lists || s.hideDone !== p.hideDone) cb();
    }),
};
