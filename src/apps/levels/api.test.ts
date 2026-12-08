import { describe, expect, it } from 'vitest';
import { asofLabel, byUrgency, describeHealth, fmtPrice, fmtTime, friendlyReason, reliableScores, type Health, type TickerData, type Trust, type Zone } from './api';

const TZ = 'America/Los_Angeles';
const base: Health = {
  kind: 'ok',
  lastSuccessAt: '2026-12-07T22:00:40Z',
  asof: '2026-12-07',
  attemptAt: '2026-12-07T22:00:00Z',
  finishedAt: '2026-12-07T22:00:40Z',
  error: null,
  failed: [],
  expectedAt: null,
};

describe('time labels', () => {
  it('formats in the given time zone', () => {
    expect(fmtTime('2026-12-07T22:00:40Z', TZ)).toBe('12月7日 14:00');
  });
  it('says 收盘 after the 16:00 New York close and 盘中 before it', () => {
    expect(asofLabel('2026-12-07', '2026-12-07T22:00:40Z')).toBe('12月7日收盘'); // 17:00 New York
    expect(asofLabel('2026-12-07', '2026-12-07T20:05:37Z')).toBe('12月7日盘中'); // 15:05 New York
    expect(asofLabel('2026-12-04', '2026-12-07T15:00:00Z')).toBe('12月4日收盘'); // Monday morning, Friday's bar
  });
});

describe('friendlyReason', () => {
  it('names the usual causes in plain words', () => {
    expect(friendlyReason('RuntimeError: download failed for NVDA: HTTP Error 429: Too Many Requests')).toBe('Yahoo 拒绝请求（429，请求太频繁）');
    expect(friendlyReason('download failed for XYZQ: HTTP Error 404: Not Found')).toBe('Yahoo 找不到这个代码（404）');
    expect(friendlyReason('download failed for NVDA: <urlopen error timed out>')).toBe('连不上 Yahoo');
    expect(friendlyReason('RuntimeError: DynamoDB did not accept 3 ticker items')).toBe('数据没能保存');
  });
  it('explains a run where nothing could be fetched, with the first cause', () => {
    expect(friendlyReason('RuntimeError: no ticker could be updated (14 failed); first error: download failed for NVDA: HTTP Error 429: Too Many Requests')).toBe(
      '所有股票都没取到数据：Yahoo 拒绝请求（429，请求太频繁）',
    );
  });
  it('falls back to the raw message without the exception class', () => {
    expect(friendlyReason("KeyError: 'chart'")).toBe("'chart'");
    expect(friendlyReason(null)).toBe('原因不明');
  });
});

describe('describeHealth', () => {
  it('ok: a status line and no banner', () => {
    const v = describeHealth(base, TZ);
    expect(v.line).toBe('更新于 12月7日 14:00 · 数据截至 12月7日收盘');
    expect(v.banner).toBeNull();
  });
  it('partial: names the tickers that failed and why', () => {
    const v = describeHealth({ ...base, kind: 'partial', failed: [{ ticker: 'AMD', error: 'HTTP Error 429: Too Many Requests' }, { ticker: 'MU', error: 'x' }] }, TZ);
    expect(v.banner?.tone).toBe('warn');
    expect(v.banner?.title).toBe('最近一次更新（12月7日 14:00）有 2 只没取到：AMD、MU');
    expect(v.banner?.detail).toContain('Yahoo 拒绝请求');
  });
  it('failed: says when, why, and which data is shown instead', () => {
    const v = describeHealth(
      { ...base, kind: 'failed', lastSuccessAt: '2026-12-04T22:01:00Z', asof: '2026-12-04', attemptAt: '2026-12-07T22:00:00Z', finishedAt: '2026-12-07T22:00:09Z', error: 'RuntimeError: no ticker could be updated (14 failed); first error: HTTP Error 429' },
      TZ,
    );
    expect(v.line).toBe('更新于 12月4日 14:01 · 数据截至 12月4日收盘');
    expect(v.banner).toEqual({ tone: 'bad', title: '最近一次更新失败（12月7日 14:00）', detail: '原因：所有股票都没取到数据：Yahoo 拒绝请求（429，请求太频繁）。下面是 12月4日 14:01 更新的数据。' });
  });
  it('interrupted, missed and running', () => {
    expect(describeHealth({ ...base, kind: 'interrupted' }, TZ).banner?.title).toBe('最近一次更新中途中断（12月7日 14:00 开始）');
    const missed = describeHealth({ ...base, kind: 'missed', expectedAt: '2026-12-08T22:00:00.000Z' }, TZ);
    expect(missed.banner?.title).toBe('12月8日 14:00 的定时更新没有运行');
    expect(missed.banner?.tone).toBe('bad');
    expect(describeHealth({ ...base, kind: 'running' }, TZ).banner?.tone).toBe('info');
  });
  it('never: no data yet', () => {
    const v = describeHealth({ ...base, kind: 'never', lastSuccessAt: null, asof: null, attemptAt: null, finishedAt: null }, TZ);
    expect(v.line).toBe('还没有数据');
    expect(v.banner?.title).toBe('还没有数据');
  });
});

const zone = (lo: number, hi: number, score: number): Zone => ({ lo, hi, mid: (lo + hi) / 2, side: 'S', touches: 1, last_touch: null, tags: [], score, grade: '' });
const ticker = (t: string, price: number, levels: Zone[]): TickerData =>
  ({ ticker: t, price, prev: price, chg1d: 0, asof: '2026-12-07', atr_pct: 0.02, state: { kind: 'between', text: '' }, levels, alerts: [], bars: [], ma50: [], ma200: [], vp: [] }) as TickerData;

describe('watchlist order', () => {
  it('puts tickers inside strong zones first, then the closest to a zone', () => {
    const order = byUrgency([
      ticker('FAR', 100, [zone(80, 85, 9)]), // 15% above support
      ticker('NEAR', 100, [zone(97, 99, 3)]), // 1% above support
      ticker('IN9', 100, [zone(98, 102, 9)]),
      ticker('IN4', 100, [zone(99, 101, 4)]),
    ]).map((o) => o.t.ticker);
    expect(order).toEqual(['IN9', 'IN4', 'NEAR', 'FAR']);
  });
});

describe('reliableScores', () => {
  it('lists scores that beat random zones by more than 3 points', () => {
    const s = (lift: number | null) => ({ n: 1, hold: 1, break: 0, rate: 0.7, placebo_rate: 0.6, lift });
    const trust = { by_score_test: [s(0.01), s(-0.02), s(null), s(0.02), s(0), s(0.01), s(0.05), s(0.02), s(0.031), s(0.076)] } as unknown as Trust;
    expect(reliableScores(trust)).toEqual([7, 9, 10]);
    expect(reliableScores(null)).toEqual([]);
  });
});

describe('fmtPrice', () => {
  it('uses fewer decimals for bigger prices', () => {
    expect(fmtPrice(1362.4)).toBe('1,362');
    expect(fmtPrice(139.04)).toBe('139.0');
    expect(fmtPrice(12.345)).toBe('12.35');
  });
});
