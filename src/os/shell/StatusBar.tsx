import { Icon } from '../icons';
import { isAdmin, useSystem } from '../store/system';
import { fmtDate, fmtTime, useNow } from '../useNow';

export function StatusBar({ onDone }: { onDone: () => void }) {
  const now = useNow(1000);
  const editing = useSystem((s) => s.editing);
  const admin = useSystem(isAdmin);
  const lock = () => useSystem.getState().set({ adminUntil: 0 });
  return (
    <header className="statusbar" role="banner">
      <div>
        <span>{fmtTime(now)}</span>
        <span className="date">{fmtDate(now)}</span>
      </div>
      <div>
        {admin && (
          <button className="admin" onClick={lock} title="Lock admin session">
            <Icon name="unlock" size={14} weight={2.2} />
            admin
          </button>
        )}
        {editing ? (
          <button className="done-btn" onClick={onDone}>
            Done
          </button>
        ) : (
          <Icon name="wifi" size={17} />
        )}
      </div>
    </header>
  );
}
