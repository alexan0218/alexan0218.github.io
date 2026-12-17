import { useEffect, useRef, useState, type FormEvent } from 'react';
import { logIn, logOut, SYNCED_APPS } from '../account';
import { passwordProblem, passwordRules, usernameProblem } from '../account/rules';
import { accountStatus, useAccount, type AppSync } from '../account/store';
import { Icon } from '../icons';
import { useNow } from '../useNow';

const fmtWhen = (ms: number) =>
  new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const fmtDay = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

function ago(ms: number, now: number) {
  const m = Math.floor((now - ms) / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 24 * 60) return `${Math.floor(m / 60)} h ago`;
  return fmtWhen(ms);
}

function left(ms: number, now: number) {
  const h = Math.floor((ms - now) / 3_600_000);
  if (h >= 48) return `${Math.round((ms - now) / 86_400_000)} days left`;
  if (h >= 1) return `${h} h left`;
  return 'less than an hour left';
}

function syncText(s: AppSync | undefined, now: number) {
  if (!s || (s.state === 'saving' && !s.at)) return 'Checking…';
  if (s.state === 'saving') return 'Saving…';
  if (s.state === 'offline') return 'Offline, will retry';
  if (s.state === 'error') return s.error ?? 'Not saved';
  return `Saved ${ago(s.at, now)}`;
}

/** Top-left account button: log in or create an account, see who's logged in, log out. */
export function AccountMenu() {
  const [open, setOpen] = useState(false);
  const now = useNow(30_000).getTime();
  const acct = useAccount();
  const status = accountStatus(acct, now);
  const trouble = status === 'expired' || Object.values(acct.sync).some((s) => s.state === 'offline' || s.state === 'error');
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const label = status === 'in' ? `Account: ${acct.name}` : status === 'expired' ? 'Account: session ended' : 'Log in';
  return (
    <div className="acct" ref={wrap}>
      <button className={`acct-btn ${status}`} aria-label={label} title={label} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(!open)}>
        {status === 'in' ? <span aria-hidden>{(acct.name ?? '?').slice(0, 1).toUpperCase()}</span> : <Icon name="about" size={16} weight={2.1} />}
        {trouble && <i className="acct-dot" aria-hidden />}
      </button>
      {open && (
        <div className="acct-panel" role="dialog" aria-label="Account">
          {status === 'in' ? <LoggedIn now={now} /> : <LogInForm expired={status === 'expired'} />}
        </div>
      )}
    </div>
  );
}

function LoggedIn({ now }: { now: number }) {
  const acct = useAccount();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const out = async (force = false) => {
    setBusy(true);
    try {
      if ((await logOut(force)) === 'unsaved') setConfirm(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="acct-head">
        <span className="acct-avatar" aria-hidden>{(acct.name ?? '?').slice(0, 1).toUpperCase()}</span>
        <div>
          <b>{acct.name}</b>
          <small>Account since {fmtDay(acct.createdAt)}</small>
        </div>
      </div>
      <dl className="acct-rows">
        <div>
          <dt>Logged in</dt>
          <dd>{fmtWhen(acct.loggedInAt)}</dd>
        </div>
        <div>
          <dt>Session ends</dt>
          <dd>
            {fmtWhen(acct.expiresAt)}
            <small>{left(acct.expiresAt, now)}</small>
          </dd>
        </div>
      </dl>
      <h4>Saved to your account</h4>
      <ul className="acct-sync">
        {SYNCED_APPS.map((a) => {
          const s = acct.sync[a.app];
          return (
            <li key={a.app}>
              <span>{a.label}</span>
              <span className={`acct-state ${s?.state ?? 'saving'}`}>{syncText(s, now)}</span>
            </li>
          );
        })}
      </ul>
      {confirm ? (
        <div className="acct-warn" role="alert">
          <p>Some changes haven’t reached your account yet. Logging out now clears them from this browser for good.</p>
          <div>
            <button className="btn" onClick={() => setConfirm(false)}>Stay logged in</button>
            <button className="btn danger" onClick={() => void out(true)} disabled={busy}>Log out anyway</button>
          </div>
        </div>
      ) : (
        <button className="btn acct-out" onClick={() => void out()} disabled={busy}>
          {busy ? 'Saving…' : 'Log out'}
        </button>
      )}
      <p className="acct-note">Logging out clears your progress from this browser. It stays in your account.</p>
    </>
  );
}

function LogInForm({ expired }: { expired: boolean }) {
  const acct = useAccount();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState(expired ? (acct.name ?? '') : '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [forget, setForget] = useState(false);
  const register = mode === 'register';
  const rules = passwordRules(password);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const name = username.trim();
    if (register) {
      const problem = usernameProblem(name) ?? passwordProblem(password) ?? (password !== confirm ? 'The two passwords don’t match.' : null);
      if (problem) return setError(problem);
    } else if (!name || !password) {
      return setError('Enter your username and password.');
    }
    setBusy(true);
    setError(null);
    try {
      await logIn(mode, name, password);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const switchTo = (m: 'login' | 'register') => {
    setMode(m);
    setError(null);
    setConfirm('');
  };

  const clearBrowser = async () => {
    if ((await logOut(false)) === 'unsaved') setForget(true);
  };

  return (
    <form className="acct-form" onSubmit={submit} noValidate>
      <div className="acct-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={!register} onClick={() => switchTo('login')}>Log in</button>
        <button type="button" role="tab" aria-selected={register} onClick={() => switchTo('register')}>Create account</button>
      </div>
      {expired && !register && (
        <p className="acct-note top">
          Your session as <b>{acct.name}</b> ended. Log in again to keep saving progress to your account.
        </p>
      )}
      <label>
        <span>Username</span>
        <input
          name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false}
          maxLength={24} value={username} onChange={(e) => setUsername(e.target.value)} autoFocus={!username}
        />
      </label>
      <label>
        <span>Password</span>
        <input
          type="password" name="password" autoComplete={register ? 'new-password' : 'current-password'} maxLength={64}
          value={password} onChange={(e) => setPassword(e.target.value)} autoFocus={!!username}
        />
      </label>
      {register && (
        <>
          <label>
            <span>Confirm password</span>
            <input type="password" name="confirm" autoComplete="new-password" maxLength={64} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </label>
          <ul className="acct-rules" aria-label="Password needs">
            {rules.map((r) => (
              <li key={r.rule} className={r.ok ? 'ok' : ''}>
                <Icon name={r.ok ? 'check' : 'dot'} size={12} weight={2.6} />
                {r.rule}
              </li>
            ))}
          </ul>
        </>
      )}
      {error && <div className="acct-err" role="alert">{error}</div>}
      <button className="btn primary" type="submit" disabled={busy}>
        {busy ? (register ? 'Creating account…' : 'Logging in…') : register ? 'Create account' : 'Log in'}
      </button>
      <p className="acct-note">Your Roadmap ticks and Flashcards reviews are saved to your account and follow you to other browsers. You stay logged in for 7 days.</p>
      {expired && (
        forget ? (
          <div className="acct-warn" role="alert">
            <p>Some changes here never reached {acct.name}’s account. Clearing this browser loses them.</p>
            <div>
              <button type="button" className="btn" onClick={() => setForget(false)}>Keep</button>
              <button type="button" className="btn danger" onClick={() => void logOut(true)}>Clear anyway</button>
            </div>
          </div>
        ) : (
          <button type="button" className="acct-link" onClick={() => void clearBrowser()}>
            Not {acct.name}? Log out and clear this browser
          </button>
        )
      )}
    </form>
  );
}
