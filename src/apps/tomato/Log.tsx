import { Icon } from '@/os/icons';
import { cssColor, dayKey, fmtDuration, hasFruit, skinColor, type Session } from './model';

export const timeOf = (t: number) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

export function dayTitle(key: string, today: string) {
  if (key === today) return 'Today';
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const yest = new Date();
  yest.setDate(yest.getDate() - 1);
  if (key === dayKey(yest)) return 'Yesterday';
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

/** What happened to a session, in a few words. */
export function outcome(s: Session) {
  const pct = Math.round((s.focusMs / s.setMs) * 100);
  const noFruit = !hasFruit(s);
  switch (s.reason) {
    case 'done':
      return 'Ripe';
    case 'background':
      return noFruit ? 'Ended in the background, no tomato' : `Ended in the background at ${pct}%`;
    case 'closed':
      return noFruit ? 'Ended when closed, no tomato' : `Ended when closed at ${pct}%`;
    default:
      return s.completed ? 'Ripe' : noFruit ? 'Stopped during the blossom, no tomato' : `Stopped at ${pct}%`;
  }
}

const dot = (s: Session) => (hasFruit(s) ? cssColor(skinColor(s.ripeness)) : 'rgba(255,255,255,0.25)');

/** Sessions, newest first, each with a delete button. */
export function SessionList({ sessions, onDelete }: { sessions: Session[]; onDelete: (s: Session) => void }) {
  return (
    <ul className="session-list">
      {[...sessions]
        .sort((a, b) => b.start - a.start)
        .map((s) => (
          <li key={s.id}>
            <i style={{ background: dot(s) }} />
            <span className="when">
              {timeOf(s.start)}–{timeOf(s.end)}
            </span>
            <b>{fmtDuration(s.focusMs)}</b>
            <button className="del" aria-label={`Delete the ${timeOf(s.start)} session`} onClick={() => onDelete(s)}>
              <Icon name="trash" size={16} weight={1.8} />
            </button>
            <small>{outcome(s)}</small>
          </li>
        ))}
    </ul>
  );
}

/** Every logged session, grouped by day. */
export function LogView({ days, today, onDelete }: { days: Record<string, Session[]>; today: string; onDelete: (s: Session) => void }) {
  const keys = Object.keys(days)
    .filter((k) => days[k]?.length)
    .sort()
    .reverse();
  if (!keys.length) {
    return (
      <div className="log empty">
        <p>No sessions yet. Finished and stopped sessions show up here.</p>
      </div>
    );
  }
  return (
    <div className="log">
      {keys.map((k) => {
        const list = days[k];
        const fruit = list.filter(hasFruit).length;
        return (
          <section key={k} aria-label={dayTitle(k, today)}>
            <header>
              <h3>{dayTitle(k, today)}</h3>
              <span>
                {fruit} tomato{fruit === 1 ? '' : 'es'} · {fmtDuration(list.reduce((a, s) => a + s.focusMs, 0))}
              </span>
            </header>
            <SessionList sessions={list} onDelete={onDelete} />
          </section>
        );
      })}
    </div>
  );
}
