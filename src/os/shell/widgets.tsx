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

export function renderWidget(id: string, compact: boolean) {
  if (id === 'w:clock') return <ClockWidget compact={compact} />;
  if (id === 'w:music') return <MusicWidget compact={compact} />;
  return null;
}
