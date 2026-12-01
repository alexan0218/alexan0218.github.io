import type { CSSProperties } from 'react';
import { spanOf, type Cell } from '../../layout/model';

/** Running apps shown at the end of the dock are dragged under this prefix; drops act on the app itself. */
export const RECENT = 'recent:';
export const realId = (id: string | number) => String(id).replace(RECENT, '');

/** Stable pseudo-random jiggle timing per item so icons don't move in sync. */
export function jiggleVars(id: string): CSSProperties {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { ['--jd' as string]: `${0.24 + (h % 9) / 100}s`, ['--jdl' as string]: `-${(h % 17) / 100}s` } as CSSProperties;
}

/** CSS grid placement for an item at a cell (widgets span 2×2). */
export function gridArea(id: string, c: Cell): CSSProperties {
  const s = spanOf(id);
  return { gridColumn: `${c.col + 1} / span ${s.w}`, gridRow: `${c.row + 1} / span ${s.h}` };
}
