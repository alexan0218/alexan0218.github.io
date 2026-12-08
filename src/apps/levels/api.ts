import { API_URL } from './api.config';

/** One support/resistance zone, as the daily job computes it (stock-levels/srlevels/report.py). */
export interface Zone {
  lo: number;
  hi: number;
  mid: number;
  side: 'S' | 'R' | 'IN';
  touches: number;
  last_touch: string | null;
  tags: string[];
  score: number;
  grade: string;
  hist_hold?: number;
}

export interface Alert {
  ticker: string;
  level: 'break' | 'in' | 'near';
  text: string;
}

/** [date, open, high, low, close, volume] */
export type Bar = [string, number, number, number, number, number];

export interface TickerData {
  ticker: string;
  price: number;
  prev: number;
  chg1d: number;
  asof: string;
  atr_pct: number;
  state: { kind: 'in' | 'near_s' | 'near_r' | 'between'; text: string };
  levels: Zone[];
  alerts: Alert[];
  bars: Bar[];
  ma50: (number | null)[];
  ma200: (number | null)[];
  /** Volume profile: [price, share of the max] */
  vp: [number, number][];
  splits?: Record<string, number>;
}

export interface ScoreStat {
  score?: number;
  n: number;
  hold: number;
  break: number;
  rate: number | null;
  placebo_rate: number | null;
  lift: number | null;
}

/** Out-of-sample backtest summary: how often each score held, next to width-matched random zones. */
export interface Trust {
  generated: string;
  cutoff: string;
  universe: number;
  rules: { horizon: number; react: number; target_atr: number; tol_atr: number };
  samples: { test: number; train?: number };
  by_score_test: ScoreStat[];
  overall_test: ScoreStat;
  auc_test: { model: number; width_only?: number };
}

export interface Run {
  generated: string;
  model: { version: string; holdrate_by_score: number[] } | null;
  alerts: Alert[];
  trust: Trust | null;
}

export type HealthKind = 'ok' | 'partial' | 'failed' | 'running' | 'interrupted' | 'missed' | 'never';

export interface Health {
  kind: HealthKind;
  lastSuccessAt: string | null;
  asof: string | null;
  attemptAt: string | null;
  finishedAt: string | null;
  error: string | null;
  failed: { ticker: string; error: string }[];
  expectedAt: string | null;
}

export interface LevelsData {
  health: Health;
  run: Run | null;
  tickers: TickerData[];
  servedAt: string;
}

export async function fetchLevels(signal?: AbortSignal): Promise<LevelsData> {
  const r = await fetch(API_URL, { signal });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return (await r.json()) as LevelsData;
}

/* ---------- formatting ---------- */

export const fmtPrice = (v: number | null | undefined) =>
  v == null ? '—' : v >= 1000 ? Math.round(v).toLocaleString('en-US') : v >= 100 ? v.toFixed(1) : v.toFixed(2);
export const fmtPct = (v: number | null | undefined, digits = 1) => (v == null ? '—' : `${v > 0 ? '+' : ''}${(v * 100).toFixed(digits)}%`);
export const fmtRange = (z: { lo: number; hi: number }) => `${fmtPrice(z.lo)}–${fmtPrice(z.hi)}`;

/** "12月7日 15:05" in the viewer's time zone (or the one given). */
export function fmtTime(iso: string, timeZone?: string): string {
  // Built from parts: zh-CN short dates print as "12/7" in some engines and "12月7日" in others.
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone, month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(iso))
      .map((x) => [x.type, x.value]),
  );
  return `${p.month}月${p.day}日 ${p.hour}:${p.minute}`;
}

/** New York wall clock for an instant: date "YYYY-MM-DD" and minutes since midnight. */
function newYork(iso: string) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(new Date(iso))
      .map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

/** "12月5日收盘", or "12月7日盘中" when the data was fetched before that day's 16:00 New York close. */
export function asofLabel(asof: string, fetchedAt: string | null): string {
  const [, m, d] = asof.split('-').map(Number);
  const ny = fetchedAt ? newYork(fetchedAt) : null;
  const intraday = ny !== null && ny.date === asof && ny.minutes < 16 * 60;
  return `${m}月${d}日${intraday ? '盘中' : '收盘'}`;
}

/** Plain-language reason for an error the job recorded. */
export function friendlyReason(error: string | null | undefined): string {
  if (!error) return '原因不明';
  const e = error;
  const inner = (s: string): string => {
    if (/429|Too Many Requests/i.test(s)) return 'Yahoo 拒绝请求（429，请求太频繁）';
    if (/404|Not Found|No data found/i.test(s)) return 'Yahoo 找不到这个代码（404）';
    if (/40[13]|Forbidden|Unauthorized/i.test(s)) return 'Yahoo 拒绝访问';
    if (/timed? ?out|urlopen error|URLError|Connection|Temporary failure|Name or service/i.test(s)) return '连不上 Yahoo';
    if (/DynamoDB/i.test(s)) return '数据没能保存';
    return '';
  };
  if (/no ticker could be updated/i.test(e)) {
    const why = inner(e.split('first error:')[1] ?? '');
    return why ? `所有股票都没取到数据：${why}` : '所有股票都没取到数据';
  }
  return inner(e) || e.replace(/^[A-Za-z]+Error: /, '').slice(0, 140);
}

export type Tone = 'info' | 'warn' | 'bad';

export interface StatusView {
  /** The always-visible line, e.g. "更新于 12月7日 17:01 · 数据截至 12月7日收盘". */
  line: string;
  banner: { tone: Tone; title: string; detail?: string } | null;
}

/** What the app says about updates: when the data is from, and whether the latest attempt went wrong. */
export function describeHealth(h: Health, timeZone?: string): StatusView {
  const t = (iso: string | null) => (iso ? fmtTime(iso, timeZone) : '—');
  const line = h.lastSuccessAt && h.asof ? `更新于 ${t(h.lastSuccessAt)} · 数据截至 ${asofLabel(h.asof, h.lastSuccessAt)}` : '还没有数据';
  const showing = h.lastSuccessAt ? `下面是 ${t(h.lastSuccessAt)} 更新的数据。` : '';
  switch (h.kind) {
    case 'ok':
      return { line, banner: null };
    case 'partial': {
      const names = h.failed.map((f) => f.ticker);
      return {
        line,
        banner: {
          tone: 'warn',
          title: `最近一次更新（${t(h.finishedAt ?? h.attemptAt)}）有 ${names.length} 只没取到：${names.join('、')}`,
          detail: `原因：${friendlyReason(h.failed[0]?.error)}。其余股票是最新的。`,
        },
      };
    }
    case 'failed':
      return { line, banner: { tone: 'bad', title: `最近一次更新失败（${t(h.finishedAt ?? h.attemptAt)}）`, detail: `原因：${friendlyReason(h.error)}。${showing}` } };
    case 'interrupted':
      return {
        line,
        banner: { tone: 'bad', title: `最近一次更新中途中断（${t(h.attemptAt)} 开始）`, detail: `没有完成，可能超时或程序出错。${showing}` },
      };
    case 'missed':
      return { line, banner: { tone: 'bad', title: `${t(h.expectedAt)} 的定时更新没有运行`, detail: showing || undefined } };
    case 'running':
      return { line, banner: { tone: 'info', title: `正在更新（${t(h.attemptAt)} 开始），稍后刷新就能看到新数据` } };
    case 'never':
    default:
      return { line, banner: { tone: 'info', title: '还没有数据', detail: '第一次更新完成后，这里会显示每只股票的支撑压力区。' } };
  }
}

/* ---------- ordering ---------- */

export interface Nearby {
  inside: Zone[];
  sup: Zone | undefined;
  res: Zone | undefined;
  /** Lower = more urgent: inside a zone (by score), else distance to the nearest zone. */
  urgency: number;
}

export function nearby(t: TickerData): Nearby {
  const p = t.price;
  const inside = t.levels.filter((z) => z.lo <= p && p <= z.hi);
  const sup = t.levels.filter((z) => z.hi < p).sort((a, b) => b.hi - a.hi)[0];
  const res = t.levels.filter((z) => z.lo > p).sort((a, b) => a.lo - b.lo)[0];
  const dS = sup ? (p - sup.hi) / p : 9;
  const dR = res ? (res.lo - p) / p : 9;
  const urgency = inside.length ? -Math.max(...inside.map((z) => z.score)) : Math.min(dS, dR);
  return { inside, sup, res, urgency };
}

/** Watchlist order: tickers sitting in strong zones first, then the ones closest to a zone. */
export function byUrgency(tickers: TickerData[]): { t: TickerData; n: Nearby }[] {
  return tickers.map((t) => ({ t, n: nearby(t) })).sort((a, b) => a.n.urgency - b.n.urgency);
}

export const roleOf = (z: Zone, price: number): 'in' | 'sup' | 'res' => (z.lo <= price && price <= z.hi ? 'in' : z.hi < price ? 'sup' : 'res');

/** Which tickers lean on the reliable scores: scores whose zones held at least 3 points more often than random. */
export function reliableScores(trust: Trust | null): number[] {
  if (!trust) return [];
  return trust.by_score_test.map((s, i) => ({ score: s.score ?? i + 1, lift: s.lift })).filter((s) => s.lift != null && s.lift > 0.03).map((s) => s.score);
}
