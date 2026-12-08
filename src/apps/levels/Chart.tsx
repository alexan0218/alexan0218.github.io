import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { fmtPrice, fmtRange, nearby, roleOf, type TickerData, type Zone } from './api';

const L = 8;
const TOP = 10;
const VH = 64; // volume pane height

/** Geometry in real pixels, so text stays 10px whether the chart is 1000px or 340px wide. */
function layout(width: number) {
  const W_ALL = Math.max(300, Math.round(width));
  const compact = W_ALL < 640; // phones: shorter chart, score chips only on the right
  const H_ALL = compact ? 340 : 440;
  const PR = W_ALL - (compact ? 34 : 122); // right edge of the plot; zone labels sit to the right of it
  const PH = H_ALL - 122; // price pane height
  return { W_ALL, H_ALL, compact, PR, W: PR - L, PH, VT: TOP + PH + 18, AXIS_Y: H_ALL - 8 };
}

const ROLE_COLOR = { in: 'var(--lv-in)', sup: 'var(--lv-sup)', res: 'var(--lv-res)' } as const;

/** A tidy grid step: 1, 2 or 5 times a power of ten. */
function niceStep(range: number) {
  const e = 10 ** Math.floor(Math.log10(range));
  const q = range / e;
  return (q < 1.5 ? 1 : q < 3.5 ? 2 : q < 7.5 ? 5 : 10) * e;
}

const box = (x: number, y: number, w: number, h: number) => `M${(x - w / 2).toFixed(1)} ${y.toFixed(1)}h${w.toFixed(1)}v${h.toFixed(1)}h${(-w).toFixed(1)}z`;

interface Props {
  t: TickerData;
  /** How many recent bars to show. */
  n: number;
  showVolumeProfile: boolean;
  showMa: boolean;
}

/** Candlesticks with the scored zones as shaded bands (darker = higher score), volume below. */
export function Chart({ t, n: want, showVolumeProfile, showMa }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [width, setWidth] = useState(900);
  useLayoutEffect(() => {
    const el = boxRef.current!;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const d = useMemo(() => layout(width), [width]);
  const { W_ALL, H_ALL, PR, W, PH, VT, AXIS_Y } = d;

  const g = useMemo(() => {
    const bars = t.bars.slice(-want);
    const n = bars.length;
    const off = t.bars.length - n;
    const near = nearby(t);
    let mn = Math.min(...bars.map((b) => b[3]));
    let mx = Math.max(...bars.map((b) => b[2]));
    // Keep the nearest zone on each side in view, within ±25% of the price.
    if (near.sup) mn = Math.min(mn, Math.max(near.sup.lo, t.price * 0.75));
    if (near.res) mx = Math.max(mx, Math.min(near.res.hi, t.price * 1.25));
    const pad = (mx - mn) * 0.04;
    mn -= pad;
    mx += pad;
    const X = (i: number) => L + ((i + 0.5) / n) * W;
    const Y = (p: number) => TOP + (1 - (p - mn) / (mx - mn)) * PH;
    const cw = Math.max(1, (W / n) * 0.62);

    const step = niceStep((mx - mn) / 5);
    const grid: number[] = [];
    for (let v = Math.ceil(mn / step) * step; v <= mx; v += step) grid.push(v);

    const months: { x: number; label: string }[] = [];
    bars.forEach((b, i) => {
      if ((i === 0 || b[0].slice(5, 7) !== bars[i - 1][0].slice(5, 7)) && (!months.length || X(i) - months[months.length - 1].x > 30))
        months.push({ x: X(i), label: `${+b[0].slice(5, 7)}月` });
    });

    const zones = t.levels
      .filter((z) => !(z.hi < mn || z.lo > mx))
      .map((z) => ({ z, color: ROLE_COLOR[roleOf(z, t.price)], y1: Y(z.hi), y2: Y(z.lo) }));

    // Zone labels on the right, nudged apart so they never overlap.
    const labels = zones.map(({ z, color, y1, y2 }) => ({ z, color, y: (Math.max(TOP, y1) + Math.min(TOP + PH, y2)) / 2 })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < labels.length; i++) if (labels[i].y < labels[i - 1].y + 15) labels[i].y = labels[i - 1].y + 15;
    for (let i = labels.length - 1; i >= 0; i--) {
      const lim = i === labels.length - 1 ? TOP + PH : labels[i + 1].y - 15;
      if (labels[i].y > lim) labels[i].y = lim;
    }

    let vp = '';
    const prof = t.vp.filter(([p]) => p >= mn && p <= mx);
    for (let i = 0; i < prof.length; i++) {
      const [p, v] = prof[i];
      const pn = prof[i + 1] ? prof[i + 1][0] : p * 1.004;
      const h = Math.max(1, Y(p) - Y(pn)) * 0.85;
      const w = v * 110;
      if (w >= 0.5) vp += `M${(PR - w).toFixed(1)} ${Y(pn).toFixed(1)}h${w.toFixed(1)}v${h.toFixed(1)}h${(-w).toFixed(1)}z`;
    }

    const ma = (['ma50', 'ma200'] as const).map((k) => {
      let d = '';
      t[k].slice(off).forEach((v, i) => {
        if (v != null) d += `${d ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`;
      });
      return { k, d };
    });

    let wick = '';
    let up = '';
    let down = '';
    bars.forEach(([, o, h, l, c], i) => {
      const x = X(i);
      wick += `M${x.toFixed(1)} ${Y(h).toFixed(1)}V${Y(l).toFixed(1)}`;
      const yb = Y(Math.max(o, c));
      const hb = Math.max(1, Math.abs(Y(o) - Y(c)));
      if (c >= o) up += box(x, yb, cw, hb);
      else down += box(x, yb, cw, hb);
    });

    const vmax = Math.max(...bars.map((b) => b[5])) || 1;
    let vUp = '';
    let vDown = '';
    bars.forEach((b, i) => {
      const h = Math.max(0.5, (b[5] / vmax) * VH);
      const d = box(X(i), VT + VH - h, cw, h);
      if (b[4] >= b[1]) vUp += d;
      else vDown += d;
    });

    return { bars, n, X, Y, cw, grid, months, zones, labels, vp, ma, wick, up, down, vUp, vDown };
  }, [t, want, W, PR, PH, VT]);

  const { bars, n, X, Y } = g;
  const priceY = Y(t.price);
  const clipId = `lv-clip-${t.ticker.replace(/[^A-Za-z0-9]/g, '')}`;

  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const r = svgRef.current!.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * W_ALL;
    setHover(Math.max(0, Math.min(n - 1, Math.floor(((sx - L) / W) * n))));
  };

  const hb = hover != null ? bars[hover] : null;
  const hz: Zone | undefined = hb ? t.levels.find((z) => hb[4] >= z.lo && hb[4] <= z.hi) : undefined;

  return (
    <div className="lv-chart" ref={boxRef}>
      <svg ref={svgRef} viewBox={`0 0 ${W_ALL} ${H_ALL}`} role="img" aria-label={`${t.ticker} 近 ${n} 个交易日 K 线，叠加 ${t.levels.length} 个支撑压力区`}>
        <defs>
          <clipPath id={clipId}>
            <rect x={L} y={TOP} width={W} height={PH} />
          </clipPath>
        </defs>
        {g.grid.map((v) => (
          <g key={v}>
            <line x1={L} x2={PR} y1={Y(v)} y2={Y(v)} stroke="var(--lv-line)" />
            <text x={L + 2} y={Y(v) - 3} className="lv-axis">{fmtPrice(v)}</text>
          </g>
        ))}
        {g.months.map((m) => (
          <text key={`${m.x}`} x={m.x} y={AXIS_Y} className="lv-axis" textAnchor="middle">{m.label}</text>
        ))}
        <g clipPath={`url(#${clipId})`}>
          {g.zones.map(({ z, color, y1, y2 }) => (
            <g key={`${z.lo}-${z.hi}`}>
              <rect x={L} y={y1} width={W} height={Math.max(1.5, y2 - y1)} fill={color} fillOpacity={0.05 + z.score * 0.028} />
              <line x1={L} x2={PR} y1={y1} y2={y1} stroke={color} strokeOpacity={0.45} strokeWidth={0.8} />
              <line x1={L} x2={PR} y1={y2} y2={y2} stroke={color} strokeOpacity={0.45} strokeWidth={0.8} />
            </g>
          ))}
          {showVolumeProfile && g.vp && <path d={g.vp} fill="var(--lv-ink)" fillOpacity={0.09} />}
          {showMa &&
            g.ma.map(({ k, d }) =>
              d ? <path key={k} d={d} fill="none" stroke="var(--lv-ma)" strokeOpacity={k === 'ma50' ? 0.55 : 0.85} strokeWidth={1.2} strokeDasharray={k === 'ma50' ? '4 3' : undefined} /> : null,
            )}
          <path d={g.wick} stroke="var(--lv-ink)" strokeWidth={1} fill="none" />
          <path d={g.up} fill="var(--lv-bg)" stroke="var(--lv-ink)" strokeWidth={g.cw > 2 ? 0.9 : 0} />
          <path d={g.down} fill="var(--lv-ink)" />
          <line x1={L} x2={PR} y1={priceY} y2={priceY} stroke="var(--lv-ink)" strokeDasharray="2 3" />
        </g>
        <path d={g.vUp} fill="var(--lv-ink)" fillOpacity={0.18} />
        <path d={g.vDown} fill="var(--lv-ink)" fillOpacity={0.38} />
        <text x={L + 2} y={VT + 9} className="lv-axis">成交量</text>
        {g.labels.map(({ z, color, y }) => (
          <g key={`l-${z.lo}-${z.hi}`}>
            <rect x={PR + 8} y={y - 6} width={20} height={13} rx={3} fill={color} fillOpacity={0.3 + z.score * 0.06} />
            <text x={PR + 18} y={y + 4} className="lv-score" textAnchor="middle">{z.score}</text>
            {!d.compact && <text x={PR + 32} y={y + 4} className="lv-zone-label">{fmtRange(z)}</text>}
          </g>
        ))}
        {priceY > TOP && priceY < TOP + PH && (
          <g>
            <rect x={PR - 54} y={priceY - 8} width={54} height={16} rx={3} fill="var(--lv-ink)" />
            <text x={PR - 27} y={priceY + 4} className="lv-price-tag" textAnchor="middle">{fmtPrice(t.price)}</text>
          </g>
        )}
        {hover != null && <line x1={X(hover)} x2={X(hover)} y1={TOP} y2={VT + VH} stroke="var(--lv-line2)" />}
        <rect x={L} y={TOP} width={W} height={VT + VH - TOP} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setHover(null)} />
      </svg>
      {hb && (
        <div
          className="lv-tip"
          style={{
            // Beside the crosshair, on whichever side has room.
            ...(X(hover!) / W_ALL > 0.5 ? { right: `${100 - (X(hover!) / W_ALL) * 100 + 1.5}%` } : { left: `${(X(hover!) / W_ALL) * 100 + 1.5}%` }),
            top: `${Math.max(0, ((Y(hb[4]) - 46) / H_ALL) * 100)}%`,
          }}
        >
          {hb[0]}{'\u3000'}开 {fmtPrice(hb[1])} 高 {fmtPrice(hb[2])} 低 {fmtPrice(hb[3])} 收 <b>{fmtPrice(hb[4])}</b>{'\u3000'}量 {(hb[5] / 1e6).toFixed(1)}M
          {hz && (
            <>
              <br />
              收在 {fmtRange(hz)}（{hz.score} 分）区内
            </>
          )}
        </div>
      )}
    </div>
  );
}
