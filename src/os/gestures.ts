/** Small helpers shared by the OS's pointer gestures: window drags, bottom bar, switcher cards, long-press. */

/** Keep receiving pointer events outside the element while dragging. Some browsers throw for synthetic pointers. */
export function capturePointer(e: { currentTarget: EventTarget; pointerId: number }) {
  try {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  } catch {
    /* not capturable: events still arrive while the pointer stays over the element */
  }
}

/** Whether the pointer is at least `px` away from where it started. */
export const movedPast = (from: { x: number; y: number }, to: { clientX: number; clientY: number }, px: number) =>
  Math.hypot(to.clientX - from.x, to.clientY - from.y) >= px;

/** Recent vertical positions of a pointer, to tell a flick from a slow drag. */
export class Trail {
  private points: { y: number; t: number }[] = [];

  constructor(y: number) {
    this.add(y);
  }

  add(y: number) {
    this.points = [...this.points.slice(-5), { y, t: performance.now() }];
  }

  get lastY() {
    return this.points[this.points.length - 1].y;
  }

  /** Upward speed in px/ms over about the last 120 ms. */
  upwardSpeed(y: number) {
    const now = performance.now();
    const ref = this.points.find((p) => now - p.t < 120) ?? this.points[0];
    return (ref.y - y) / Math.max(1, now - ref.t);
  }
}
