import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/os/icons';
import { dayKey, DURATION_MAX, DURATION_MIN, fmtClock, fmtDuration, growth, MIN, PRESETS, skinColor, STAGE_LABEL, weekStart, type Growth, type Session } from './model';
import { focusMsOf, now, useFocus, useJars } from './store';
import { unlockAudio } from './sound';
import { useTilt } from './useTilt';
import type { Slot } from './three/Shelf';
import './tomato.css';

const Scene = lazy(() => import('./three/Scene').then((m) => ({ default: m.Scene })));
const ShelfScene = lazy(() => import('./three/Shelf').then((m) => ({ default: m.ShelfScene })));

function useTick(ms: number) {
  const [t, setT] = useState(now);
  useEffect(() => {
    const id = setInterval(() => setT(now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return t;
}

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 1000, h: 640 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, ...size };
}

const timeOf = (t: number) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const dot = (r: number) => {
  const [a, b, c] = skinColor(r);
  return `rgb(${Math.round(a * 255)},${Math.round(b * 255)},${Math.round(c * 255)})`;
};
const dateOf = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const dayLabel = (key: string, style: 'short' | 'long' = 'short') => {
  const date = dateOf(key);
  return style === 'short'
    ? `${date.toLocaleDateString('en-US', { weekday: 'short' })} ${date.getDate()}`
    : date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
};
const monthDay = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

export default function Tomato() {
  const [tab, setTab] = useState<'today' | 'shelf'>('today');
  const [review, setReview] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const { loaded, days, load } = useJars();
  const f = useFocus();
  const t = useTick(f.status === 'running' ? 250 : 1000);
  const tilt = useTilt();
  const { ref: stageRef, w, h } = useSize<HTMLDivElement>();
  const aspect = w / Math.max(1, h);
  const wide = w >= 760;

  useEffect(() => {
    void load();
  }, [load]);

  const setMs = f.setMin * MIN;
  const focusMs = Math.min(setMs, focusMsOf(f, t));
  const g = f.status !== 'idle' ? growth(focusMs, setMs) : null;
  const today = dayKey(t);
  const todays = useMemo(() => days[today] ?? [], [days, today]);
  const pending = useMemo(() => (f.pendingHarvest ? Object.values(days).flat().find((s) => s.id === f.pendingHarvest) : undefined), [days, f.pendingHarvest]);

  // A tomato finished on another day (or lost) can't drop into today's jar: let it go.
  useEffect(() => {
    if (loaded && f.pendingHarvest && (!pending || dayKey(pending.end) !== today)) f.clearHarvest();
  }, [loaded, pending, today, f]);

  const harvest = loaded && pending && dayKey(pending.end) === today ? pending : null;
  const resting = useMemo(() => todays.filter((s) => s.id !== harvest?.id), [todays, harvest]);
  const fruit: { growth: Growth; seed: number } | null = g
    ? { growth: g, seed: f.seed }
    : harvest
      ? { growth: { stage: 'ripe', bloom: 1, progress: 1, ripeness: harvest.ripeness, radius: harvest.radius }, seed: harvest.seed }
      : null;
  const interactive = f.status === 'idle' && !harvest;
  const total = todays.reduce((a, s) => a + s.focusMs, 0);
  // Keep the 3D content clear of the panels.
  const todayInsets = useMemo(() => (wide ? { left: 330, right: 0, bottom: 0 } : { left: 0, right: 0, bottom: f.status === 'idle' ? 230 : 200 }), [wide, f.status]);
  const reviewInsets = useMemo(() => (wide ? { left: 0, right: 310, bottom: 0 } : { left: 0, right: 0, bottom: Math.round(h * 0.42) + 40 }), [wide, h]);

  const start = () => {
    unlockAudio();
    setTouched(false);
    f.start();
  };

  // ----- shelf data -----
  const weeks = useMemo(() => {
    const keys = Object.keys(days).filter((k) => days[k]?.length);
    const thisWeek = weekStart(today);
    const set = new Set([thisWeek, ...keys.map(weekStart)]);
    return [...set].sort().reverse();
  }, [days, today]);
  const [page, setPage] = useState(0);
  const perPage = aspect >= 1.1 ? 2 : 1;
  const pages = Math.max(1, Math.ceil(weeks.length / perPage));
  const rows: Slot[][] = useMemo(() => {
    const out: Slot[][] = [];
    for (const w of weeks.slice(page * perPage, page * perPage + perPage)) {
      const [y, m, d] = w.split('-').map(Number);
      const slots: Slot[] = Array.from({ length: 7 }, (_, i) => {
        const key = dayKey(new Date(y, m - 1, d + i));
        return { day: key, label: key === today ? 'Today' : dayLabel(key), sessions: days[key] ?? [], today: key === today, future: key > today };
      });
      if (aspect >= 1.1) out.push(slots);
      else out.push(slots.slice(0, 4), slots.slice(4));
    }
    return out;
  }, [weeks, page, perPage, days, today, aspect]);
  const reviewSessions = review ? (days[review] ?? []) : [];
  const shelfRange = useMemo(() => {
    const shown = weeks.slice(page * perPage, page * perPage + perPage);
    if (!shown.length) return '';
    const first = dateOf(shown[shown.length - 1]);
    const last = dateOf(shown[0]);
    last.setDate(last.getDate() + 6);
    return `${monthDay(first)} – ${monthDay(last)}`;
  }, [weeks, page, perPage]);

  const openDay = (day: string) => {
    if (day === today) {
      setTab('today');
      return;
    }
    setReview(day);
  };

  return (
    <div className="tomato">
      <div className="tomato-stage" ref={stageRef}>
        <Suspense fallback={<div className="loading">Setting up the garden…</div>}>
          {tab === 'today' && (
            <Scene
              aspect={wide ? (w - 330) / Math.max(1, h) : aspect}
              insets={todayInsets}
              showVine
              fruit={fruit}
              jarSessions={resting}
              harvest={harvest}
              interactive={interactive}
              tilt={tilt.on ? tilt.tilt : null}
              onHarvested={() => f.clearHarvest()}
              onInteract={() => setTouched(true)}
            />
          )}
          {tab === 'shelf' && review && <Scene aspect={aspect} insets={reviewInsets} showVine={false} fruit={null} jarSessions={reviewSessions} harvest={null} interactive tilt={tilt.on ? tilt.tilt : null} onInteract={() => setTouched(true)} />}
          {tab === 'shelf' && !review && <ShelfScene rows={rows} onOpen={openDay} compact={aspect < 1.1} />}
        </Suspense>
      </div>

      <div className="tomato-top">
        <div className="seg" role="tablist" aria-label="View">
          <button role="tab" aria-selected={tab === 'today'} onClick={() => { setTab('today'); setReview(null); }}>
            Today
          </button>
          <button role="tab" aria-selected={tab === 'shelf'} onClick={() => setTab('shelf')}>
            <Icon name="shelf" size={15} /> Shelf
          </button>
        </div>
        <div className="tomato-top-right">
          {tab === 'today' && (
            <span className="tomato-stats" aria-live="polite">
              {todays.length ? `${todays.length} tomato${todays.length > 1 ? 'es' : ''} today, ${fmtDuration(total)}` : 'No tomatoes yet today'}
            </span>
          )}
          {tilt.supported && (interactive || review) && (
            <button className="chip" aria-pressed={tilt.on} onClick={tilt.toggle}>
              <Icon name="tilt" size={15} /> Tilt to play
            </button>
          )}
        </div>
      </div>
      {tilt.error && <p className="tomato-error" role="alert">{tilt.error}</p>}

      {tab === 'today' && (
        <div className="tomato-panel glass" aria-label="Focus timer">
          {f.status === 'idle' ? (
            <>
              <div className="dur">
                <button className="round" aria-label="Shorter" onClick={() => f.setDuration(f.setMin - 5)} disabled={f.setMin <= DURATION_MIN}>
                  <Icon name="minus" size={18} weight={2} />
                </button>
                <div className="dur-value" aria-live="polite">
                  <b>{f.setMin}</b> min
                </div>
                <button className="round" aria-label="Longer" onClick={() => f.setDuration(f.setMin + 5)} disabled={f.setMin >= DURATION_MAX}>
                  <Icon name="plus" size={18} weight={2} />
                </button>
              </div>
              <div className="presets" role="group" aria-label="Presets">
                {PRESETS.map((p) => (
                  <button key={p} className="chip" aria-pressed={f.setMin === p} onClick={() => f.setDuration(p)}>
                    {p}
                  </button>
                ))}
              </div>
              <button className="btn primary start" onClick={start} disabled={!!harvest}>
                <Icon name="play" size={16} weight={2.2} /> Start focus
              </button>
              {f.notice && <p className="tomato-note">{f.notice}</p>}
            </>
          ) : (
            <>
              <div className={`clock${f.status === 'paused' ? ' paused' : ''}`} role="timer" aria-label="Time left">
                {fmtClock(setMs - focusMs)}
              </div>
              <div className="stage-row">
                <span className="stage-chip">
                  <i style={{ background: g && g.stage !== 'blossom' ? dot(g.ripeness) : '#f6c62b' }} />
                  {g ? STAGE_LABEL[g.stage] : ''}
                </span>
                <span className="muted">{f.status === 'paused' ? 'Paused' : `${f.setMin} min session`}</span>
              </div>
              <div className="progress" aria-hidden="true">
                <i style={{ width: `${(focusMs / setMs) * 100}%` }} />
              </div>
              <div className="actions">
                {f.status === 'running' ? (
                  <button className="btn" onClick={f.pause}>
                    <Icon name="pause" size={16} weight={2.2} /> Pause
                  </button>
                ) : (
                  <button className="btn" onClick={f.resume}>
                    <Icon name="play" size={16} weight={2.2} /> Resume
                  </button>
                )}
                <button className="btn primary" onClick={() => f.stop(false)}>
                  <Icon name="stop" size={15} weight={2.2} /> Stop
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'today' && interactive && resting.length > 0 && !touched && <p className="tomato-hint">Drag the jar to tip it</p>}

      {tab === 'shelf' && !review && (
        <div className="shelf-bar">
          <button className="round" aria-label="Newer" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
            <Icon name="back" size={16} weight={2.2} />
          </button>
          <span>{shelfRange}</span>
          <button className="round" aria-label="Older" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)}>
            <Icon name="forward" size={16} weight={2.2} />
          </button>
        </div>
      )}

      {tab === 'shelf' && review && (
        <aside className="review glass" aria-label={`Jar for ${dayLabel(review, 'long')}`}>
          <button className="link-back" onClick={() => setReview(null)}>
            <Icon name="back" size={16} weight={2.2} /> Shelf
          </button>
          <h2>{dayLabel(review, 'long')}</h2>
          <p className="muted">
            {reviewSessions.length} tomato{reviewSessions.length === 1 ? '' : 'es'}, {fmtDuration(reviewSessions.reduce((a, s) => a + s.focusMs, 0))} of focus
          </p>
          <ul>
            {[...reviewSessions].sort((a, b) => a.start - b.start).map((s: Session) => (
              <li key={s.id}>
                <i style={{ background: dot(s.ripeness) }} />
                <span>
                  {timeOf(s.start)}–{timeOf(s.end)}
                </span>
                <b>{fmtDuration(s.focusMs)}</b>
                <small>{s.completed ? 'Finished' : `Stopped at ${Math.round((s.focusMs / s.setMs) * 100)}%`}</small>
              </li>
            ))}
          </ul>
        </aside>
      )}
    </div>
  );
}
