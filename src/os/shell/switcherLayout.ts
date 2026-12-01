import { maxBounds, type WinState } from '../store/windows';

/** Where each window sits as a card in the app switcher. Cards are the live windows, scaled down. */
export interface CardSlot {
  /** Visual top-left corner of the card on screen. */
  left: number;
  top: number;
  /** The window's own size; the card shows it scaled by `scale`. */
  w: number;
  h: number;
  scale: number;
  index: number;
}

export interface CardLayout {
  slots: Record<string, CardSlot>;
  /** Allowed range for the switcher's scrollX. */
  range: [number, number];
}

const PAD = 28;
const GAP = 34;

/**
 * Desktop and tablet: a row, most recently used first. Phone: an overlapping stack like iOS, oldest on the
 * left and the newest on top at the right, which is where the row starts.
 */
export function cardLayout(windows: WinState[], vw: number, vh: number, phone: boolean, scrollX: number): CardLayout {
  const order = [...windows].sort((a, b) => (phone ? a.z - b.z : b.z - a.z));
  const sizes = order.map((w) => {
    if (phone) return { w: vw, h: vh, scale: 0.64 };
    const b = w.maximized ? maxBounds() : w;
    return { w: b.w, h: b.h, scale: Math.min(Math.min(vh * 0.52, 540) / b.h, (vw * 0.34) / b.w, 0.7) };
  });
  const widths = sizes.map((s) => s.w * s.scale);
  const step = (i: number) => (phone ? widths[i] * 0.6 : widths[i] + GAP);
  const total = widths.reduce((n, w, i) => n + (i < widths.length - 1 ? step(i) : w), 0);
  const room = vw - PAD * 2;
  const overflow = Math.max(0, total - room);
  const range: [number, number] = phone ? [0, overflow] : [-overflow, 0];
  const scroll = Math.max(range[0], Math.min(range[1], scrollX));
  const x0 = overflow === 0 ? (vw - total) / 2 : PAD + (phone ? -overflow : 0) + scroll;

  const slots: Record<string, CardSlot> = {};
  let x = x0;
  order.forEach((w, i) => {
    const s = sizes[i];
    const cardH = s.h * s.scale;
    slots[w.id] = { left: x, top: Math.max(76, vh / 2 - cardH / 2 + 16), w: s.w, h: s.h, scale: s.scale, index: i };
    x += step(i);
  });
  return { slots, range };
}
