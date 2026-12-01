import { isWidget, spanOf, type Cell } from '../../layout/model';
import type { GridMetrics } from '../../useViewport';

export type Target = { kind: 'cell'; cell: Cell } | { kind: 'dock'; index: number };

export const sameTarget = (a: Target | null, b: Target | null) => JSON.stringify(a) === JSON.stringify(b);

interface Input {
  id: string;
  pointer: { x: number; y: number };
  /** The dragged item's on-screen rectangle (used for widgets). */
  rect: { left: number; top: number } | null;
  dock: HTMLElement | null;
  grid: HTMLElement | null;
  page: number;
  m: GridMetrics;
}

/** Where a dragged item would land: a dock slot, or a grid cell on the page in view. */
export function dropTarget({ id, pointer: p, rect, dock, grid, page, m }: Input): Target | null {
  if (dock && !isWidget(id)) {
    const r = dock.getBoundingClientRect();
    if (p.x >= r.left - 8 && p.x <= r.right + 8 && p.y >= r.top - 8 && p.y <= r.bottom + 8) {
      const others = [...dock.querySelectorAll<HTMLElement>('[data-item]')].filter((el) => el.dataset.item !== id);
      const index = others.filter((el) => {
        const b = el.getBoundingClientRect();
        return b.left + b.width / 2 < p.x;
      }).length;
      return { kind: 'dock', index };
    }
  }
  if (!grid) return null;
  const g = grid.getBoundingClientRect();
  if (p.y < g.top - m.rowH / 2 || p.y > g.top + m.rows * m.rowH + m.rowH / 2) return null;
  const cellW = g.width / m.cols;
  const s = spanOf(id);
  // Widgets land where their top-left corner is, so they drop where they look; icons land under the pointer.
  const [col, row] =
    s.w > 1 && rect
      ? [Math.round((rect.left - g.left) / cellW), Math.round((rect.top - g.top) / m.rowH)]
      : [Math.floor((p.x - g.left) / cellW), Math.floor((p.y - g.top) / m.rowH)];
  return {
    kind: 'cell',
    cell: { page, col: Math.max(0, Math.min(m.cols - s.w, col)), row: Math.max(0, Math.min(m.rows - s.h, row)) },
  };
}
