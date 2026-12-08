import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useWindows } from '@/os/store/windows';
import { useWindowVisible } from '@/os/windows/visibility';
import type { AppProps } from '@/os/types';
import {
  byUrgency,
  describeHealth,
  fetchLevels,
  fmtPct,
  fmtPrice,
  fmtRange,
  reliableScores,
  roleOf,
  type LevelsData,
  type Nearby,
  type TickerData,
  type Trust,
} from './api';
import { Chart } from './Chart';
import './levels.css';

/** Refetch when the window comes back after this long (the endpoint itself caches for 5 minutes). */
const STALE_MS = 10 * 60_000;
const RANGES = [
  { n: 21, label: '1月' },
  { n: 63, label: '3月' },
  { n: 130, label: '6月' },
];
const SIDE_LABEL = { in: '区内', sup: '支撑', res: '压力' } as const;
const ALERT_RANK = { break: 0, in: 1, near: 2 } as const;

const display = (ticker: string) => ticker.replace('^GSPC', 'SPX');

interface Loaded {
  data: LevelsData | null;
  error: string | null;
  loading: boolean;
  at: number;
}

function useLevels() {
  const [s, setS] = useState<Loaded>({ data: null, error: null, loading: true, at: 0 });
  const abort = useRef<AbortController | null>(null);
  const load = useCallback(() => {
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setS((x) => ({ ...x, loading: true, error: null }));
    fetchLevels(ac.signal).then(
      (data) => setS({ data, error: null, loading: false, at: Date.now() }),
      (e: unknown) => {
        if (ac.signal.aborted) return;
        setS((x) => ({ ...x, loading: false, error: e instanceof Error ? e.message : String(e) }));
      },
    );
  }, []);
  useEffect(() => {
    load();
    return () => abort.current?.abort();
  }, [load]);
  return { ...s, reload: load };
}

/** Where the price sits among its nearest zones: a ±20% strip around the price. */
function Ladder({ t, n }: { t: TickerData; n: Nearby }) {
  const p = t.price;
  const lo = p * 0.8;
  const hi = p * 1.2;
  const X = (v: number) => Math.max(0, Math.min(300, ((v - lo) / (hi - lo)) * 300));
  const zones = [n.sup, n.res, ...n.inside].filter((z): z is NonNullable<typeof z> => !!z);
  return (
    <svg className="lv-ladder" viewBox="0 0 300 14" preserveAspectRatio="none" aria-hidden="true">
      <rect x="0" y="6" width="300" height="2" fill="var(--lv-line2)" />
      {zones.map((z) => {
        const r = roleOf(z, p);
        return (
          <rect
            key={`${z.lo}-${z.hi}`}
            x={X(z.lo)}
            y="1"
            width={Math.max(2, X(z.hi) - X(z.lo))}
            height="12"
            rx="2"
            fill={`var(--lv-${r})`}
            fillOpacity={0.18 + z.score * 0.06}
          />
        );
      })}
      <rect x="149" y="0" width="2" height="14" fill="var(--lv-ink)" />
    </svg>
  );
}

function Meter({ score, color }: { score: number; color: string }) {
  return (
    <span className="lv-meter" aria-hidden="true">
      {Array.from({ length: 10 }, (_, i) => (
        <span key={i} style={i < score ? { background: color } : undefined} />
      ))}
    </span>
  );
}

function ZoneTable({ t, trust }: { t: TickerData; trust: Trust | null }) {
  return (
    <div className="lv-table-wrap">
      <table className="lv-table">
        <thead>
          <tr>
            <th>类型</th>
            <th>区间</th>
            <th>距现价</th>
            <th>评分</th>
            <th title="测试期里同分区间被价格碰到后守住的比例，和同宽度、同距离的随机区间比">同分历史守住率</th>
            <th>触及次数</th>
            <th>最近触及</th>
            <th>依据</th>
          </tr>
        </thead>
        <tbody>
          {t.levels.map((z) => {
            const r = roleOf(z, t.price);
            const s = trust?.by_score_test[z.score - 1];
            return (
              <tr key={`${z.lo}-${z.hi}`} className={r === 'in' ? 'cur' : undefined}>
                <td>
                  <span className={`lv-side ${r}`}>{SIDE_LABEL[r]}</span>
                </td>
                <td className="num">{fmtRange(z)}</td>
                <td className="num dim">{r === 'in' ? '—' : fmtPct(z.mid / t.price - 1)}</td>
                <td className="num">
                  <Meter score={z.score} color={`var(--lv-${r})`} />
                  <b>{z.score}</b> <span className="dim">{z.grade}</span>
                </td>
                <td className="num">
                  {s?.rate != null ? (
                    <>
                      {Math.round(s.rate * 100)}% <span className="dim">/ 随机 {s.placebo_rate != null ? Math.round(s.placebo_rate * 100) : '—'}%</span>
                    </>
                  ) : z.hist_hold != null ? (
                    `${Math.round(z.hist_hold * 100)}%`
                  ) : (
                    '—'
                  )}
                </td>
                <td className="num">{z.touches}</td>
                <td className="num dim">{z.last_touch ?? '—'}</td>
                <td className="tags">{z.tags.length ? z.tags.join(' · ') : <span className="dim">—</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Is the score worth trusting? Out-of-sample hold rate per score next to random zones of the same width. */
function TrustPanel({ trust }: { trust: Trust }) {
  const bs = trust.by_score_test;
  const W = 520;
  const H = 210;
  const L = 34;
  const B = 26;
  const bw = (W - L) / 10;
  const Y = (v: number) => 10 + (1 - v) * (H - 10 - B);
  const reliable = reliableScores(trust);
  const top = bs[9];
  const auc = trust.auc_test;
  const widthExplains = auc.width_only != null && auc.width_only >= auc.model - 0.01;
  const P = (v: number | null | undefined) => (v == null ? '—' : `${Math.round(v * 100)}%`);
  return (
    <section className="lv-panel lv-trust">
      <div>
        <h2>这个评分靠得住吗</h2>
        <p className="lv-note">
          用 {trust.universe} 只股票、{trust.cutoff} 之后的数据做样本外检验：每个区间只用当时之前的数据算出来，再看价格下一次碰到它时是反弹还是跌穿。黑线是同宽度、同距离的随机区间，用来扣掉“碰巧反弹”。
        </p>
      </div>
      <div className="lv-kpis">
        <div className="lv-kpi">
          <div className="v num">{trust.samples.test.toLocaleString()}</div>
          <div className="l">测试期有结果的触及</div>
        </div>
        <div className="lv-kpi">
          <div className="v num">
            {P(trust.overall_test.rate)} <small>vs {P(trust.overall_test.placebo_rate)}</small>
          </div>
          <div className="l">全部区间守住率 vs 随机</div>
        </div>
        {top?.lift != null && (
          <div className="lv-kpi">
            <div className="v num">
              {top.lift > 0 ? '+' : ''}
              {Math.round(top.lift * 100)} <small>个百分点</small>
            </div>
            <div className="l">10 分区间比随机多守住</div>
          </div>
        )}
        <div className="lv-kpi">
          <div className="v num">{auc.model.toFixed(2)}</div>
          <div className="l">区分守住和跌破的能力（AUC，0.5 = 随机）</div>
        </div>
      </div>
      <div className="lv-trust-grid">
        <div>
          <div className="lv-legend">
            <span>
              <i style={{ background: 'var(--lv-sup)', opacity: 0.75 }} />
              该分数的守住率
            </span>
            <span>
              <i style={{ background: 'var(--lv-ink)', height: 2, verticalAlign: 3 }} />
              同几何随机区间
            </span>
            <span className="dim">柱顶数字 = 高出随机的百分点</span>
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="各评分的样本外守住率与随机对照" className="lv-trust-chart">
            {[0, 0.25, 0.5, 0.75, 1].map((v) => (
              <g key={v}>
                <line x1={L} x2={W} y1={Y(v)} y2={Y(v)} stroke="var(--lv-line)" />
                <text x={L - 6} y={Y(v) + 4} textAnchor="end" className="lv-axis">{v * 100}%</text>
              </g>
            ))}
            {bs.map((s, i) => {
              const cx = L + bw * i + bw / 2;
              return (
                <g key={i}>
                  {s.rate != null && (
                    <rect x={cx - bw * 0.3} y={Y(s.rate)} width={bw * 0.6} height={Y(0) - Y(s.rate)} rx={3} fill="var(--lv-sup)" fillOpacity={0.35 + i * 0.065}>
                      <title>{`${i + 1} 分：守住 ${s.hold} / 破位 ${s.break}，${Math.round(s.rate * 100)}%`}</title>
                    </rect>
                  )}
                  {s.placebo_rate != null && <line x1={cx - bw * 0.42} x2={cx + bw * 0.42} y1={Y(s.placebo_rate)} y2={Y(s.placebo_rate)} stroke="var(--lv-ink)" strokeWidth={2} />}
                  <text x={cx} y={H - 8} textAnchor="middle" className="lv-axis strong">{i + 1}</text>
                  {s.lift != null && s.rate != null && s.placebo_rate != null && (
                    <text x={cx} y={Y(Math.max(s.rate, s.placebo_rate)) - 5} textAnchor="middle" className={`lv-axis ${s.lift > 0.03 ? 'good' : ''}`}>
                      {s.lift > 0 ? '+' : ''}
                      {Math.round(s.lift * 100)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
        <div className="lv-note">
          <p>
            <b>读法：</b>
            {reliable.length
              ? `${reliable.join('、')} 分的区间比随机多守住 3 个百分点以上；其余分数和随机区间差不多，当参考线看。`
              : '目前没有哪个分数稳定地比随机区间好，分数只当参考。'}
          </p>
          <p>
            <b>注意：</b>
            {widthExplains
              ? `模型的 AUC 是 ${auc.model.toFixed(2)}，但只看区间宽度也有 ${auc.width_only!.toFixed(2)}。区间越宽，要跌得越深才算破位，所以分数高主要是因为区间宽，不代表这个价位本身更“硬”。`
              : `模型的 AUC 是 ${auc.model.toFixed(2)}${auc.width_only != null ? `，只看区间宽度是 ${auc.width_only.toFixed(2)}` : ''}。`}
          </p>
          <p className="dim small">
            判定规则：首次触及后 {trust.rules.react} 个交易日内，先反弹 {trust.rules.target_atr}×ATR 算守住，先收盘穿过区间另一侧 {trust.rules.tol_atr}×ATR 算破位；{trust.rules.horizon}{' '}
            天内没碰到不计。模型校准于 {trust.generated.slice(0, 10)}。
          </p>
        </div>
      </div>
    </section>
  );
}

export default function Levels({ windowId, args }: AppProps) {
  const { data, error, loading, at, reload } = useLevels();
  const visible = useWindowVisible();
  const setArgs = useWindows((s) => s.setArgs);
  const [range, setRange] = useState(130);
  const [showVp, setShowVp] = useState(true);
  const [showMa, setShowMa] = useState(true);

  // Coming back to the window after a while: fetch again, so a finished daily run shows up.
  useEffect(() => {
    if (visible && at && Date.now() - at > STALE_MS) reload();
  }, [visible, at, reload]);

  const ordered = useMemo(() => byUrgency(data?.tickers ?? []), [data]);
  const sel = ordered.find((o) => o.t.ticker === args.t)?.t ?? ordered[0]?.t;
  const select = (tk: string) => setArgs(windowId, { ...args, t: tk });
  const status = data ? describeHealth(data.health) : null;
  const trust = data?.run?.trust ?? null;
  const alerts = useMemo(() => (data?.run?.alerts ?? []).slice().sort((a, b) => ALERT_RANK[a.level] - ALERT_RANK[b.level]), [data]);

  const onRowKey = (e: KeyboardEvent, tk: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      select(tk);
    }
  };

  return (
    <div className="levels">
      <header className="lv-head">
        <h1>支撑压力雷达</h1>
        <span className="lv-meta">
          {status ? status.line : loading ? '正在加载…' : ''}
          {data && data.tickers.length > 0 && ` · ${data.tickers.length} 只 · ${alerts.length} 条提醒`}
        </span>
      </header>

      {error && (
        <div className="lv-banner bad" role="alert">
          <div>
            <b>没能加载数据</b>
            <span>{error === 'Failed to fetch' ? '网络连不上数据服务。' : `数据服务出错（${error}）。`}</span>
          </div>
          <button className="btn" onClick={reload} disabled={loading}>
            重试
          </button>
        </div>
      )}
      {status?.banner && (
        <div className={`lv-banner ${status.banner.tone}`} role={status.banner.tone === 'info' ? 'status' : 'alert'}>
          <div>
            <b>{status.banner.title}</b>
            {status.banner.detail && <span>{status.banner.detail}</span>}
          </div>
        </div>
      )}

      {!data && loading && <div className="lv-loading" aria-busy="true" />}

      {data && data.tickers.length > 0 && sel && (
        <>
          <div className="lv-alerts" aria-label="提醒">
            {alerts.length ? (
              alerts.map((a, i) => (
                <button key={i} className={`lv-alert ${a.level}`} onClick={() => select(a.ticker)}>
                  <span className="dot" />
                  {a.text}
                </button>
              ))
            ) : (
              <span className="dim small">今天没有触发 7 分以上区间的提醒。</span>
            )}
          </div>

          <div className="lv-main">
            <div className="lv-panel lv-list" role="listbox" aria-label="自选股">
              {ordered.map(({ t, n }) => (
                <div
                  key={t.ticker}
                  className={`lv-row${t.ticker === sel.ticker ? ' on' : ''}`}
                  role="option"
                  tabIndex={0}
                  aria-selected={t.ticker === sel.ticker}
                  onClick={() => select(t.ticker)}
                  onKeyDown={(e) => onRowKey(e, t.ticker)}
                >
                  <span className="tk">{display(t.ticker)}</span>
                  <span className="px num">
                    <span>{fmtPrice(t.price)}</span>
                    <span className={t.chg1d >= 0 ? 'up' : 'down'}>{fmtPct(t.chg1d)}</span>
                  </span>
                  <Ladder t={t} n={n} />
                  <span className="st">
                    <span className={`lv-chip ${t.state.kind}`}>{t.state.text}</span>
                  </span>
                  <span className="lvl num">
                    支撑 {n.sup ? <span className="sup">{fmtRange(n.sup)} · {n.sup.score}分</span> : <span className="dim">无</span>}{'\u3000'}压力{' '}
                    {n.res ? <span className="res">{fmtRange(n.res)} · {n.res.score}分</span> : <span className="dim">无</span>}
                  </span>
                </div>
              ))}
            </div>

            <div className="lv-panel lv-detail">
              <div className="lv-dhead">
                <div>
                  <span className="big">{display(sel.ticker)}</span> <span className="big num price">{fmtPrice(sel.price)}</span>{' '}
                  <span className={`num ${sel.chg1d >= 0 ? 'up' : 'down'}`}>{fmtPct(sel.chg1d)}</span>
                  <div className="dim small">
                    数据截至 {sel.asof} · ATR {(sel.atr_pct * 100).toFixed(1)}%
                    {Object.entries(sel.splits ?? {})
                      .filter(([d]) => d >= sel.bars[0][0])
                      .map(([d, r]) => ` · ${d} 拆股 ${r}:1（已复权）`)
                      .join('')}
                  </div>
                </div>
                <div className="lv-controls">
                  <div className="lv-seg" role="group" aria-label="时间范围">
                    {RANGES.map((r) => (
                      <button key={r.n} aria-pressed={range === r.n} onClick={() => setRange(r.n)}>
                        {r.label}
                      </button>
                    ))}
                  </div>
                  <button className="lv-toggle" aria-pressed={showVp} onClick={() => setShowVp((v) => !v)}>
                    成交量分布
                  </button>
                  <button className="lv-toggle" aria-pressed={showMa} onClick={() => setShowMa((v) => !v)}>
                    MA50/200
                  </button>
                </div>
              </div>
              <div className="lv-legend">
                <span>
                  <i style={{ background: 'var(--lv-sup)', opacity: 0.6 }} />
                  支撑（现价下方）
                </span>
                <span>
                  <i style={{ background: 'var(--lv-res)', opacity: 0.6 }} />
                  压力（现价上方）
                </span>
                <span>
                  <i style={{ background: 'var(--lv-in)', opacity: 0.7 }} />
                  价格在区内
                </span>
                <span className="dim">色块越深分数越高</span>
              </div>
              <Chart t={sel} n={range} showVolumeProfile={showVp} showMa={showMa} />
              <ZoneTable t={sel} trust={trust} />
            </div>
          </div>

          {trust && <TrustPanel trust={trust} />}
        </>
      )}

      <footer className="lv-foot dim small">
        仅供研究参考，不构成投资建议。价格来自 Yahoo Finance 日线，每个美股交易日美东 17:00 自动更新。
      </footer>
    </div>
  );
}
