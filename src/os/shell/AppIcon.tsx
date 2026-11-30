import { Icon } from '../icons';
import { getApp } from '../registry';

/** The glass tile for an app; `size` is the tile edge in px. */
export function AppIcon({ appId, size, running, focused }: { appId: string; size: number; running?: boolean; focused?: boolean }) {
  const app = getApp(appId);
  if (!app) return null;
  return (
    <div className={`app-icon${app.accentIcon ? ' accent' : ''}`} style={{ width: size, height: size }}>
      <Icon name={app.icon} size={Math.round(size * 0.45)} />
      {app.requiresAdmin && (
        <span className="badge-lock">
          <Icon name="lock" size={13} weight={2.4} />
        </span>
      )}
      {running && <span className={`run-dot${focused ? ' focused' : ''}`} />}
      {app.useProgress && <ProgressRing use={app.useProgress} size={size} />}
    </div>
  );
}

function ProgressRing({ use, size }: { use: () => number | null; size: number }) {
  const p = use();
  if (p === null) return null;
  const r = size / 2 + 4;
  const c = 2 * Math.PI * r;
  return (
    <svg className="progress-ring" width={size + 12} height={size + 12} viewBox={`${-r - 2} ${-r - 2} ${2 * r + 4} ${2 * r + 4}`} aria-hidden="true">
      <circle r={r} fill="none" stroke="rgba(255,255,255,.18)" strokeWidth={2.5} />
      <circle r={r} fill="none" stroke="var(--accent)" strokeWidth={2.5} strokeLinecap="round" strokeDasharray={`${c * p} ${c}`} transform="rotate(-90)" />
    </svg>
  );
}
