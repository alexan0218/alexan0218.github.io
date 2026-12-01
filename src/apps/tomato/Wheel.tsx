import { useCallback, useEffect, useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react';

const ROW = 34;
const VISIBLE = 5;

interface WheelProps {
  values: number[];
  value: number;
  onChange: (v: number) => void;
  /** Shown beside the selected row, like "min". */
  unit: string;
  label: string;
  pad?: number;
}

/**
 * A spinning picker column like the iOS timer: rows curve away on a drum, the middle row is the value.
 * Scroll, swipe, drag with a mouse, or use the arrow keys. Snaps to rows.
 */
export function Wheel({ values, value, onChange, unit, label, pad = 2 }: WheelProps) {
  const ref = useRef<HTMLDivElement>(null);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const drag = useRef<{ y: number; top: number; moved: boolean } | null>(null);
  const index = Math.max(0, values.indexOf(value));

  // Bend each row around the drum, straight from the scroll position (no React render per frame).
  const paint = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const rows = el.children;
    const top = el.scrollTop;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i] as HTMLElement;
      const off = (i * ROW - top) / ROW;
      if (Math.abs(off) > VISIBLE) {
        row.style.visibility = 'hidden';
        continue;
      }
      // On a drum of radius R, a row `off` rows away sits at R·sin θ and is foreshortened by cos θ.
      const R = ROW * 1.9;
      const th = Math.max(-1.45, Math.min(1.45, (off * ROW) / R));
      row.style.visibility = '';
      row.style.transform = `translateY(${R * Math.sin(th) - off * ROW}px) scaleY(${Math.cos(th)})`;
      row.style.opacity = String(Math.max(0, Math.cos(th) ** 1.6));
    }
  }, []);

  const pick = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const i = Math.max(0, Math.min(values.length - 1, Math.round(el.scrollTop / ROW)));
    if (values[i] !== value) onChange(values[i]);
  }, [values, value, onChange]);

  // Follow the value when it changes from outside (or on first show).
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || drag.current) return;
    if (Math.round(el.scrollTop / ROW) !== index) el.scrollTop = index * ROW;
    paint();
  }, [index, paint]);

  useEffect(() => () => void (settle.current && clearTimeout(settle.current)), []);

  const onScroll = () => {
    paint();
    if (settle.current) clearTimeout(settle.current);
    settle.current = setTimeout(pick, 140);
  };

  // Mouse: drag the drum (touch and trackpads scroll natively).
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !ref.current) return;
    drag.current = { y: e.clientY, top: ref.current.scrollTop, moved: false };
    ref.current.setPointerCapture(e.pointerId);
    ref.current.style.scrollSnapType = 'none';
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || !ref.current) return;
    if (Math.abs(e.clientY - d.y) > 3) d.moved = true;
    ref.current.scrollTop = d.top - (e.clientY - d.y);
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const el = ref.current;
    if (!d || !el) return;
    drag.current = null;
    el.releasePointerCapture(e.pointerId);
    el.style.scrollSnapType = '';
    // A click on a row picks it; a drag settles on the nearest row.
    let i = Math.round(el.scrollTop / ROW);
    if (!d.moved) {
      const rect = el.getBoundingClientRect();
      i = Math.round(el.scrollTop / ROW + (e.clientY - rect.top - rect.height / 2) / ROW);
    }
    i = Math.max(0, Math.min(values.length - 1, i));
    el.scrollTo({ top: i * ROW, behavior: 'smooth' });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 }[e.key];
    if (step === undefined && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const i = e.key === 'Home' ? 0 : e.key === 'End' ? values.length - 1 : Math.max(0, Math.min(values.length - 1, index + step!));
    onChange(values[i]);
  };

  return (
    <div className="wheel" style={{ height: ROW * VISIBLE }}>
      <div className="wheel-band" style={{ top: ROW * 2, height: ROW }} aria-hidden="true">
        <span>{unit}</span>
      </div>
      <div
        ref={ref}
        className="wheel-drum"
        role="spinbutton"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={values[0]}
        aria-valuemax={values[values.length - 1]}
        aria-valuenow={value}
        aria-valuetext={`${value} ${unit}`}
        style={{ paddingBlock: ROW * 2, height: ROW * VISIBLE }}
        onScroll={onScroll}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {values.map((v) => (
          <div key={v} className="wheel-row" style={{ height: ROW }} aria-hidden="true">
            {String(v).padStart(pad, '0')}
          </div>
        ))}
      </div>
    </div>
  );
}
