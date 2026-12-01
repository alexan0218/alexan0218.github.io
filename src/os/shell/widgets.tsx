import { widgetKind } from '../layout/model';
import { LIMIT, SYSTEM_MB, usage } from '../memory';
import { getApp } from '../registry';
import { useWindows } from '../store/windows';
import { fmtDate, fmtTime, useNow } from '../useNow';

const zones = [
  { name: 'Tokyo', tz: 'Asia/Tokyo' },
  { name: 'Shenzhen', tz: 'Asia/Shanghai' },
];

export function ClockWidget({ compact }: { compact: boolean }) {
  const now = useNow(1000);
  return (
    <div className="widget glass" style={{ display: 'flex', flexDirection: 'column' }}>
      <div style={{ fontSize: compact ? 42 : 58, fontWeight: 600, letterSpacing: '-0.04em', lineHeight: 1 }}>{fmtTime(now)}</div>
      <div style={{ color: 'var(--mut)', fontSize: compact ? 12.5 : 15, marginTop: 8 }}>{fmtDate(now, compact ? 'short' : 'long')}</div>
      <div style={{ marginTop: 'auto', display: 'grid', gap: compact ? 4 : 8, fontSize: compact ? 12.5 : 14 }}>
        {zones.map((z) => (
          <div key={z.tz} style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--mut)' }}>
            <span>{z.name}</span>
            <b style={{ color: 'var(--txt)', fontWeight: 500 }}>{fmtTime(now, z.tz)}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MusicWidget({ compact }: { compact: boolean }) {
  const art = `${import.meta.env.BASE_URL}wallpapers/tokyo-sunset-sm.webp`;
  return (
    <div className="widget glass" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div
          style={{
            width: compact ? 56 : 78,
            height: compact ? 56 : 78,
            borderRadius: 14,
            background: `url(${art}) center/cover`,
            boxShadow: '0 6px 18px rgba(0,0,0,.35)',
          }}
        />
        <div aria-hidden="true" style={{ display: 'flex', gap: 3, alignItems: 'flex-end', height: 18 }}>
          {[8, 16, 11, 18, 6].map((h, i) => (
            <i key={i} style={{ width: 3, height: h, background: 'var(--accent)', borderRadius: 2 }} />
          ))}
        </div>
      </div>
      <div>
        <div style={{ fontSize: 12.5, color: 'var(--accent)', fontWeight: 500 }}>On repeat</div>
        <div style={{ fontSize: compact ? 15 : 18, fontWeight: 600, marginTop: 4 }}>Lucid Dreams</div>
        <div style={{ color: 'var(--mut)', fontSize: compact ? 12.5 : 14 }}>Juice WRLD</div>
      </div>
    </div>
  );
}

/** Modeled session memory: the OS plus every open app, against the budget, with the auto-close line at 80%. */
export function MemoryWidget({ compact }: { compact: boolean }) {
  const windows = useWindows((s) => s.windows);
  const u = usage(windows, (id) => getApp(id)?.memory);
  const pct = Math.round(u.ratio * 100);
  const hot = u.ratio > LIMIT;
  const segments = [{ key: 'system', mb: SYSTEM_MB, label: 'System' }, ...u.apps.map((a) => ({ key: a.windowId, mb: a.mb, label: getApp(a.appId)?.name ?? a.appId }))];
  return (
    <div className="widget glass mem-widget">
      <div className="mem-head">
        <span>Memory</span>
        <b className={hot ? 'hot' : undefined}>{pct}%</b>
      </div>
      <div className="mem-bar" role="img" aria-label={`${u.used} of ${u.total} MB in use`}>
        {segments.map((s, i) => (
          <i key={s.key} style={{ width: `${(s.mb / u.total) * 100}%`, opacity: i === 0 ? 0.45 : 1 - Math.min(i, 4) * 0.16 }} />
        ))}
        <span className="mem-limit" style={{ left: `${LIMIT * 100}%` }} />
      </div>
      <div className="mem-sub">
        {u.used} of {u.total} MB
      </div>
      <ul className="mem-list">
        {(u.apps.length ? segments.slice(1) : segments).slice(0, compact ? 2 : 3).map((s) => (
          <li key={s.key}>
            <span>{s.label}</span>
            <b>{s.mb} MB</b>
          </li>
        ))}
      </ul>
      <div className="mem-foot">Closes background apps above {Math.round(LIMIT * 100)}%</div>
    </div>
  );
}

/** Render a widget instance ("w:clock", "w:clock#2", …) by its kind. */
export function renderWidget(id: string, compact: boolean) {
  const kind = widgetKind(id);
  if (kind === 'w:clock') return <ClockWidget compact={compact} />;
  if (kind === 'w:music') return <MusicWidget compact={compact} />;
  if (kind === 'w:memory') return <MemoryWidget compact={compact} />;
  return null;
}
