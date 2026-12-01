/**
 * Home screen layout: a dock (ordered app ids) plus items placed on grid cells of numbered pages.
 * Items are app ids or widget instances ("w:clock", "w:clock#2"). A widget covers 2×2 cells from its
 * top-left cell; an icon covers one. Cells may stay empty, so items stay exactly where they were dropped.
 * Pure functions so they can be unit tested.
 */
export type FormFactor = 'phone' | 'tablet' | 'desktop';

export interface Cell {
  page: number;
  col: number;
  row: number;
}

export interface Layout {
  dock: string[];
  items: Record<string, Cell>;
}

/** Stored before grid positions existed: each page was an ordered list packed from the first slot. */
export interface LegacyLayout {
  dock: string[];
  pages: string[][];
}

export interface Grid {
  cols: number;
  rows: number;
}

export const DOCK_MAX = 6;

export const WIDGET_KINDS = [
  { kind: 'w:clock', name: 'World clock', description: 'Local time plus Tokyo and Shenzhen' },
  { kind: 'w:music', name: 'On repeat', description: 'The song I keep coming back to' },
  { kind: 'w:memory', name: 'Memory', description: 'Session memory and what is using it' },
] as const;

const DEFAULT_WIDGETS = ['w:clock', 'w:music'];

export const isWidget = (id: string) => id.startsWith('w:');
export const widgetKind = (id: string) => id.split('#')[0];
const knownWidget = (id: string) => WIDGET_KINDS.some((k) => k.kind === widgetKind(id));
export const spanOf = (id: string) => (isWidget(id) ? { w: 2, h: 2 } : { w: 1, h: 1 });
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/** A widget id not used yet: the kind itself, then "kind#2", "kind#3", … */
export function newWidgetId(kind: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  if (!used.has(kind)) return kind;
  for (let i = 2; ; i++) if (!used.has(`${kind}#${i}`)) return `${kind}#${i}`;
}

/** Item ids in reading order: page, then row, then column. */
export function ordered(items: Record<string, Cell>): string[] {
  return Object.keys(items).sort((a, b) => {
    const x = items[a];
    const y = items[b];
    return x.page - y.page || x.row - y.row || x.col - y.col;
  });
}

/** Number of pages that hold items (at least one). */
export function pageCount(l: Layout): number {
  return Math.max(1, ...Object.values(l.items).map((c) => c.page + 1));
}

/** Items whose area overlaps `id` placed at `at` (never `id` itself). */
export function overlaps(items: Record<string, Cell>, id: string, at: Cell): string[] {
  const a = spanOf(id);
  return Object.entries(items)
    .filter(([other, c]) => {
      if (other === id || c.page !== at.page) return false;
      const b = spanOf(other);
      return at.col < c.col + b.w && c.col < at.col + a.w && at.row < c.row + b.h && c.row < at.row + a.h;
    })
    .map(([other]) => other);
}

const inBounds = (id: string, at: Cell, g: Grid) => {
  const s = spanOf(id);
  return at.page >= 0 && at.col >= 0 && at.row >= 0 && at.col + s.w <= g.cols && at.row + s.h <= g.rows;
};

export const fits = (items: Record<string, Cell>, id: string, at: Cell, g: Grid) => inBounds(id, at, g) && overlaps(items, id, at).length === 0;

/** First free spot for `id`, scanning pages from `fromPage` in reading order. Adds pages as needed. */
export function firstFree(items: Record<string, Cell>, id: string, g: Grid, fromPage = 0): Cell {
  const s = spanOf(id);
  for (let page = Math.max(0, fromPage); page < fromPage + 500; page++) {
    for (let row = 0; row + s.h <= g.rows; row++) {
      for (let col = 0; col + s.w <= g.cols; col++) {
        const at = { page, col, row };
        if (overlaps(items, id, at).length === 0) return at;
      }
    }
  }
  return { page: fromPage + 500, col: 0, row: 0 };
}

/** Put each id in the first free spot after the items already placed (the old packed order). */
export function pack(ids: string[], g: Grid, items: Record<string, Cell> = {}): Record<string, Cell> {
  const out = { ...items };
  for (const id of ids) out[id] = firstFree(out, id, g);
  return out;
}

export function defaultLayout(appIds: string[], g: Grid): Layout {
  const dock = ['tomato', 'terminal'].filter((id) => appIds.includes(id));
  const preferred = ['about', 'timemachine', 'settings'].filter((id) => appIds.includes(id));
  const rest = appIds.filter((id) => !dock.includes(id) && !preferred.includes(id));
  return { dock, items: pack([...DEFAULT_WIDGETS, ...preferred, ...rest], g) };
}

const isLegacy = (l: Layout | LegacyLayout): l is LegacyLayout => Array.isArray((l as LegacyLayout).pages);
const isCell = (c: unknown): c is Cell =>
  !!c && [(c as Cell).page, (c as Cell).col, (c as Cell).row].every((n) => Number.isInteger(n) && n >= 0);

/**
 * Make a stored layout valid for this grid and these apps: drop unknown or duplicate ids, keep every
 * item whose cell still fits, and move the rest (plus newly installed apps) to the first free spots.
 */
export function normalize(stored: Layout | LegacyLayout | null | undefined, appIds: string[], g: Grid): Layout {
  if (!stored) return defaultLayout(appIds, g);
  const apps = new Set(appIds);
  const seen = new Set<string>();
  const keep = (id: string) => {
    if (seen.has(id) || !(apps.has(id) || (isWidget(id) && knownWidget(id)))) return false;
    seen.add(id);
    return true;
  };

  const dock: string[] = [];
  const homeless: string[] = [];
  for (const id of stored.dock ?? []) {
    if (!keep(id)) continue;
    (isWidget(id) || dock.length >= DOCK_MAX ? homeless : dock).push(id);
  }

  const items: Record<string, Cell> = {};
  if (isLegacy(stored)) {
    homeless.push(...stored.pages.flat().filter(keep));
  } else {
    const src = stored.items ?? {};
    for (const id of ordered(src)) {
      if (!keep(id)) continue;
      const c = src[id];
      if (isCell(c) && fits(items, id, c, g)) items[id] = { page: c.page, col: c.col, row: c.row };
      else homeless.push(id);
    }
  }
  homeless.push(...appIds.filter((id) => !seen.has(id)));
  return { dock, items: pack(homeless, g, items) };
}

/**
 * Move `id` onto the grid at `to` (clamped so it fits). Items in the way move to the dragged item's
 * old spot when they fit there (a swap), otherwise to the first free spots from that page on.
 */
export function placeAt(l: Layout, id: string, to: Cell, g: Grid): Layout {
  const s = spanOf(id);
  const at = { page: Math.max(0, to.page), col: clamp(to.col, 0, g.cols - s.w), row: clamp(to.row, 0, g.rows - s.h) };
  const from = l.items[id];
  const items = { ...l.items };
  delete items[id];
  const displaced = overlaps(items, id, at);
  for (const d of displaced) delete items[d];
  items[id] = at;
  for (const d of displaced) items[d] = from && fits(items, d, from, g) ? { ...from } : firstFree(items, d, g, at.page);
  return { dock: l.dock.filter((x) => x !== id), items };
}

/** Move `id` into the dock at `index`. Widgets never go in the dock, and it holds at most DOCK_MAX icons. */
export function moveToDock(l: Layout, id: string, index?: number): Layout {
  if (isWidget(id)) return l;
  if (!l.dock.includes(id) && l.dock.length >= DOCK_MAX) return l;
  const dock = l.dock.filter((x) => x !== id);
  dock.splice(index === undefined ? dock.length : clamp(index, 0, dock.length), 0, id);
  const items = { ...l.items };
  delete items[id];
  return { dock, items };
}

/** Add a widget of `kind` in the first free 2×2 spot, starting on `page`. */
export function addWidget(l: Layout, kind: string, g: Grid, page = 0): { layout: Layout; id: string } {
  const id = newWidgetId(kind, Object.keys(l.items));
  return { id, layout: { ...l, items: { ...l.items, [id]: firstFree(l.items, id, g, page) } } };
}

/** Remove a widget. Apps can't be removed from the home screen. */
export function removeWidget(l: Layout, id: string): Layout {
  if (!isWidget(id) || !(id in l.items)) return l;
  const items = { ...l.items };
  delete items[id];
  return { ...l, items };
}

/** Renumber pages so there are no empty ones in between. */
export function compactPages(l: Layout): Layout {
  const used = [...new Set(Object.values(l.items).map((c) => c.page))].sort((a, b) => a - b);
  if (used.every((p, i) => p === i)) return l;
  const map = new Map(used.map((p, i) => [p, i]));
  return { ...l, items: Object.fromEntries(Object.entries(l.items).map(([id, c]) => [id, { ...c, page: map.get(c.page) ?? 0 }])) };
}
