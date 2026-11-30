/**
 * Home screen layout: pages of item ids plus a dock. Items are app ids or widget ids ("w:clock").
 * Pure functions so they can be unit tested.
 */
export interface Layout {
  pages: string[][];
  dock: string[];
}

export type FormFactor = 'phone' | 'tablet' | 'desktop';

export const DOCK_MAX = 6;
export const isWidget = (id: string) => id.startsWith('w:');
/** Widgets take a 2×2 block (4 slots); icons take 1. */
export const slotsOf = (id: string) => (isWidget(id) ? 4 : 1);

export const WIDGETS = ['w:clock', 'w:music'];

export function defaultLayout(appIds: string[]): Layout {
  const dock = ['tomato', 'terminal'].filter((id) => appIds.includes(id));
  const preferred = ['about', 'timemachine', 'settings'];
  const rest = appIds.filter((id) => !dock.includes(id) && !preferred.includes(id));
  return {
    pages: [[...WIDGETS, ...preferred.filter((id) => appIds.includes(id)), ...rest]],
    dock,
  };
}

/** Make the layout match the installed apps: drop unknown ids and duplicates, append new apps. */
export function reconcile(layout: Layout, appIds: string[], widgetIds: string[] = WIDGETS): Layout {
  const known = new Set([...appIds, ...widgetIds]);
  const seen = new Set<string>();
  const keep = (id: string) => {
    if (!known.has(id) || seen.has(id)) return false;
    seen.add(id);
    return true;
  };
  const dock = layout.dock.filter((id) => !isWidget(id)).filter(keep).slice(0, DOCK_MAX);
  const pages = layout.pages.map((p) => p.filter(keep));
  const missing = appIds.filter((id) => !seen.has(id));
  if (missing.length) {
    if (!pages.length) pages.push([]);
    pages[pages.length - 1].push(...missing);
  }
  return { pages: pages.length ? pages : [[]], dock };
}

/** Push items that don't fit a page onto the next page. Never loses items. */
export function flow(pages: string[][], capacity: number): string[][] {
  const out: string[][] = [];
  let carry: string[] = [];
  for (const page of [...pages]) {
    const items = [...carry, ...page];
    carry = [];
    const fit: string[] = [];
    let used = 0;
    for (const id of items) {
      if (used + slotsOf(id) <= capacity || fit.length === 0) {
        fit.push(id);
        used += slotsOf(id);
      } else carry.push(id);
    }
    out.push(fit);
  }
  while (carry.length) {
    const next = flow([carry], capacity);
    out.push(next[0]);
    carry = next.slice(1).flat();
  }
  return out;
}

export function pruneEmptyPages(pages: string[][]): string[][] {
  const kept = pages.filter((p) => p.length);
  return kept.length ? kept : [[]];
}

/** Which container ("page-N" or "dock") holds an item. */
export function containerOf(layout: Layout, id: string): string | undefined {
  if (layout.dock.includes(id)) return 'dock';
  const i = layout.pages.findIndex((p) => p.includes(id));
  return i >= 0 ? `page-${i}` : undefined;
}

export function getItems(layout: Layout, container: string): string[] {
  if (container === 'dock') return layout.dock;
  const i = Number(container.replace('page-', ''));
  return layout.pages[i] ?? [];
}

function withItems(layout: Layout, container: string, items: string[]): Layout {
  if (container === 'dock') return { ...layout, dock: items };
  const i = Number(container.replace('page-', ''));
  const pages = layout.pages.map((p) => [...p]);
  while (pages.length <= i) pages.push([]);
  pages[i] = items;
  return { ...layout, pages };
}

/**
 * Move `id` into `to` at `index` (or the end). Returns the same layout if the move is not allowed:
 * widgets never go in the dock, and the dock holds at most DOCK_MAX icons.
 */
export function moveItem(layout: Layout, id: string, to: string, index?: number): Layout {
  const from = containerOf(layout, id);
  if (!from) return layout;
  if (to === 'dock' && isWidget(id)) return layout;
  if (to === 'dock' && from !== 'dock' && layout.dock.length >= DOCK_MAX) return layout;
  const source = getItems(layout, from).filter((x) => x !== id);
  let next = withItems(layout, from, source);
  const target = from === to ? source : [...getItems(next, to)];
  const at = index === undefined ? target.length : Math.max(0, Math.min(index, target.length));
  target.splice(at, 0, id);
  next = withItems(next, to, target);
  return next;
}
