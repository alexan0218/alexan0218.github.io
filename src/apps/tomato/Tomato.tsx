import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/os/icons';
import {
  cssColor,
  dayKey,
  DURATION_MAX,
  DURATION_MIN,
  fmtClock,
  fmtDuration,
  growth,
  hasFruit,
  MIN,
  SEC,
  skinColor,
  STAGE_LABEL,
  weekStart,
  type Growth,
  type Session,
} from './model';
import { focusMsOf, useFocus, useJars } from './store';
import { unlockAudio } from './sound';
import { useForegroundRule } from './Service';
import { useTilt } from './useTilt';
import { Wheel } from './Wheel';
import { TomatoIcon } from './TomatoIcon';
import { dayTitle, LogView, SessionList } from './Log';
import type { Slot } from './three/Shelf';
import './tomato.css';

const Scene = lazy(() => import('./three/Scene').then((m) => ({ default: m.Scene })));
const ShelfScene = lazy(() => import('./three/Shelf').then((m) => ({ default: m.ShelfScene })));

const MINUTES = Array.from({ length: DURATION_MAX / MIN - DURATION_MIN / MIN + 1 }, (_, i) => DURATION_MIN / MIN + i);
const SECONDS = Array.from({ length: 60 }, (_, i) => i);
const SPEEDS = [1, 10, 60, 300];

function useTick(ms: number) {
  const [t, setT] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setT(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return t;
}

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 700, h: 600 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, ...size };
}

const dateOf = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const shortDay = (key: string) => {
  const date = dateOf(key);
  return `${date.toLocaleDateString('en-US', { weekday: 'short' })} ${date.getDate()}`;
};
const monthDay = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

type Tab = 'today' | 'shelf' | 'log';

export default function Tomato() {
  useForegroundRule();
  const [tab, setTab] = useState<Tab>('today');
  const [review, setReview] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [deleted, setDeleted] = useState<Session | null>(null);
  const { loaded, days, load, remove, add } = useJars();
  const f = useFocus();
  const t = useTick(f.status === 'running' ? 250 : 1000);
  const tilt = useTilt();
  const { ref: rootRef, w: rootW } = useSize<HTMLDivElement>();
  const { ref: stageRef, w, h } = useSize<HTMLDivElement>();
  const aspect = w / Math.max(1, h);
  const wide = rootW >= 640;

  useEffect(() => {
    void load();
  }, [load]);

  const focusMs = Math.min(f.setMs, focusMsOf(f, t));
  const g = f.status !== 'idle' ? growth(focusMs, f.setMs) : null;
  const today = dayKey(t);
  const todays = useMemo(() => days[today] ?? [], [days, today]);
  const pending = useMemo(() => (f.pendingHarvest ? Object.values(days).flat().find((s) => s.id === f.pendingHarvest) : undefined), [days, f.pendingHarvest]);

  // A tomato finished on another day (or deleted) can't drop into today's jar: let it go.
  useEffect(() => {
    if (loaded && f.pendingHarvest && (!pending || dayKey(pending.end) !== today)) f.clearHarvest();
  }, [loaded, pending, today, f]);

  const harvest = loaded && pending && dayKey(pending.end) === today ? pending : null;
  const resting = useMemo(() => todays.filter((s) => hasFruit(s) && s.id !== harvest?.id), [todays, harvest]);
  const ripe = (s: Session): Growth => ({ stage: 'ripe', bloom: 1, progress: 1, ripeness: s.ripeness, radius: s.radius });
  const fruit = g ? { growth: g, seed: f.seed } : harvest ? { growth: ripe(harvest), seed: harvest.seed } : { growth: null, seed: f.seed };
  const interactive = f.status === 'idle' && !harvest;
  const tomatoes = todays.filter(hasFruit).length;
  const total = todays.reduce((a, s) => a + s.focusMs, 0);

  const start = () => {
    unlockAudio();
    setTouched(false);
    f.start();
  };

  const del = useCallback(
    (s: Session) => {
      if (remove(s.id)) setDeleted(s);
    },
    [remove],
  );
  useEffect(() => {
    if (!deleted) return;
    const id = setTimeout(() => setDeleted(null), 6000);
    return () => clearTimeout(id);
  }, [deleted]);

  // Hidden debug switch: tap the tomato five times quickly.
  const taps = useRef<number[]>([]);
  const tapIcon = () => {
    const now = Date.now();
    taps.current = [...taps.current.filter((x) => now - x < 2000), now];
    if (taps.current.length >= 5) {
      taps.current = [];
      f.setDebug(!f.debug);
    }
  };

  // ----- shelf data -----
  const weeks = useMemo(() => {
    const keys = Object.keys(days).filter((k) => days[k]?.length);
    const thisWeek = weekStart(today);
    const set = new Set([thisWeek, ...keys.map(weekStart)]);
    return [...set].sort().reverse();
  }, [days, today]);
  const [page, setPage] = useState(0);
  // One week a page, on two shelves (Monday–Thursday, Friday–Sunday), so the jars stay big.
  const perPage = 1;
  const pages = Math.max(1, weeks.length);
  const rows: Slot[][] = useMemo(() => {
    const wk = weeks[page];
    if (!wk) return [];
    const [y, m, d] = wk.split('-').map(Number);
    const slots: Slot[] = Array.from({ length: 7 }, (_, i) => {
      const key = dayKey(new Date(y, m - 1, d + i));
      return { day: key, label: key === today ? 'Today' : shortDay(key), sessions: days[key] ?? [], today: key === today, future: key > today };
    });
    return [slots.slice(0, 4), slots.slice(4)];
  }, [weeks, page, days, today]);
  const reviewSessions = review ? (days[review] ?? []) : [];
  const shelfRange = useMemo(() => {
    const shown = weeks.slice(page * perPage, page * perPage + perPage);
    if (!shown.length) return '';
    const first = dateOf(shown[shown.length - 1]);
    const last = dateOf(shown[0]);
    last.setDate(last.getDate() + 6);
    return `${monthDay(first)} – ${monthDay(last)}`;
  }, [weeks, page, perPage]);

  const go = (next: Tab) => {
    setTab(next);
    setReview(null);
  };
  const openDay = (day: string) => (day === today ? go('today') : setReview(day));

  const minutes = Math.floor(f.setMs / MIN);
  const seconds = Math.round((f.setMs % MIN) / SEC);
  const stageColor = g && g.stage !== 'blossom' ? cssColor(skinColor(g.ripeness)) : '#f2c12e';

  return (
    <div className={`tomato${wide ? ' wide' : ''}`} ref={rootRef}>
      <aside className="tomato-panel" aria-label="Focus timer">
        <button className="tomato-emblem" onClick={tapIcon} aria-label="Tomato" tabIndex={-1}>
          <TomatoIcon size={wide ? 58 : 44} />
        </button>

        <div className="tomato-main">
          {f.status === 'idle' ? (
            <>
              <div className="picker" role="group" aria-label="Session length">
                <Wheel label="Minutes" unit="min" values={MINUTES} value={minutes} onChange={(m) => f.setDuration(m * MIN + seconds * SEC)} />
                <Wheel label="Seconds" unit="sec" values={SECONDS} value={seconds} onChange={(s) => f.setDuration(minutes * MIN + s * SEC)} />
              </div>
              <p className="tomato-status">
                <i style={{ background: '#f2c12e' }} />
                {fmtDuration(f.setMs)} session
              </p>
              <button className="t-btn fill" onClick={start} disabled={!!harvest}>
                <Icon name="play" size={18} weight={2.2} /> Start
              </button>
            </>
          ) : (
            <>
              <div className={`tomato-clock${f.status === 'paused' ? ' paused' : ''}`} role="timer" aria-label="Time left">
                {fmtClock(f.setMs - focusMs)}
              </div>
              <p className="tomato-status">
                <i style={{ background: stageColor }} />
                {g ? STAGE_LABEL[g.stage] : ''} <span className="sep">·</span> {f.status === 'paused' ? 'Paused' : `${fmtDuration(f.setMs)} session`}
              </p>
              {f.status === 'running' ? (
                <button className="t-btn fill" onClick={f.pause}>
                  <Icon name="pause" size={18} weight={2.6} /> Pause
                </button>
              ) : (
                <button className="t-btn fill" onClick={f.resume}>
                  <Icon name="play" size={18} weight={2.2} /> Resume
                </button>
              )}
              <button className="t-btn line" onClick={() => f.stop('stopped')}>
                <Icon name="stop" size={17} weight={2.2} /> Stop
              </button>
            </>
          )}
          {f.notice && (
            <p className="tomato-note" role="status">
              {f.notice}
              <button aria-label="Dismiss" onClick={f.dismissNotice}>
                <Icon name="close" size={13} weight={2.2} />
              </button>
            </p>
          )}
        </div>

        <footer className="tomato-foot">
          <p className="tomato-stats" aria-live="polite">
            {tomatoes ? `${tomatoes} tomato${tomatoes > 1 ? 'es' : ''} today · ${fmtDuration(total)}` : 'No tomatoes yet today'}
          </p>
          <nav className="t-tabs" role="tablist" aria-label="View">
            <button role="tab" aria-selected={tab === 'today'} onClick={() => go('today')}>
              Today
            </button>
            <button role="tab" aria-selected={tab === 'shelf'} onClick={() => go('shelf')}>
              <Icon name="shelf" size={14} /> Shelf
            </button>
            <button role="tab" aria-selected={tab === 'log'} onClick={() => go('log')}>
              <Icon name="list" size={14} /> Log
            </button>
          </nav>
        </footer>
      </aside>

      <div className="tomato-stage" ref={stageRef}>
        <Suspense fallback={<div className="loading">Setting up the garden…</div>}>
          {tab === 'today' && (
            <Scene
              aspect={aspect}
              showPlant
              fruit={fruit}
              jarSessions={resting}
              harvest={harvest}
              interactive={interactive}
              tilt={tilt.on ? tilt.tilt : null}
              onHarvested={() => f.clearHarvest()}
              onInteract={() => setTouched(true)}
            />
          )}
          {tab === 'shelf' && review && (
            <div className="review-scene">
              <Scene
                aspect={1}
                showPlant={false}
                fruit={{ growth: null, seed: 1 }}
                jarSessions={reviewSessions.filter(hasFruit)}
                harvest={null}
                interactive
                tilt={tilt.on ? tilt.tilt : null}
                onInteract={() => setTouched(true)}
              />
            </div>
          )}
          {tab === 'shelf' && !review && <ShelfScene rows={rows} onOpen={openDay} compact={aspect < 0.9} />}
        </Suspense>
        {tab === 'log' && <LogView days={days} today={today} onDelete={del} />}

        {(tab === 'today' || review) && tilt.supported && (interactive || review) && (
          <button className="chip tomato-tilt" aria-pressed={tilt.on} onClick={tilt.toggle}>
            <Icon name="tilt" size={15} /> Tilt to play
          </button>
        )}
        {tilt.error && (
          <p className="tomato-error" role="alert">
            {tilt.error}
          </p>
        )}
        {tab === 'today' && interactive && resting.length > 0 && !touched && <p className="tomato-hint">Drag the jar to shake it</p>}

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
          <aside className="review" aria-label={`Jar for ${dayTitle(review, today)}`}>
            <button className="link-back" onClick={() => setReview(null)}>
              <Icon name="back" size={16} weight={2.2} /> Shelf
            </button>
            <h2>{dateOf(review).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</h2>
            <p className="muted">
              {reviewSessions.filter(hasFruit).length} tomato{reviewSessions.filter(hasFruit).length === 1 ? '' : 'es'},{' '}
              {fmtDuration(reviewSessions.reduce((a, s) => a + s.focusMs, 0))} of focus
            </p>
            <SessionList sessions={reviewSessions} onDelete={del} />
          </aside>
        )}

        {f.debug && (
          <div className="tomato-debug" role="group" aria-label="Debug">
            <b>Debug</b>
            <div className="seg">
              {SPEEDS.map((x) => (
                <button key={x} aria-pressed={f.speed === x} onClick={() => f.setSpeed(x)}>
                  {x}×
                </button>
              ))}
            </div>
            <button className="chip" disabled={f.status === 'idle'} onClick={() => f.skip(MIN)}>
              +1 min
            </button>
            <button className="chip" disabled={f.status === 'idle'} onClick={() => f.skip(f.setMs)}>
              Finish
            </button>
            <button className="chip" aria-label="Close debug" onClick={() => f.setDebug(false)}>
              <Icon name="close" size={12} weight={2.4} />
            </button>
          </div>
        )}

        {deleted && (
          <div className="tomato-toast" role="status">
            Deleted the {new Date(deleted.start).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} session
            <button
              onClick={() => {
                add(deleted);
                setDeleted(null);
              }}
            >
              Undo
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
