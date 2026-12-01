import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Icon } from '@/os/icons';
import { useWindows } from '@/os/store/windows';
import type { AppProps } from '@/os/types';
import './timemachine.css';

export const SNAPSHOTS = [
  { label: 'Home', path: '/legacy/index.html' },
  { label: 'Gallery', path: '/legacy/portfolio.html' },
  { label: 'Project 1', path: '/legacy/project1.html' },
  { label: 'Project 2', path: '/legacy/project2.html' },
];

const HOME = SNAPSHOTS[0].path;

/** Only paths inside /legacy are allowed; anything else falls back to the old home page. */
export function normalizeLegacy(input: string): string {
  let p = input.trim();
  try {
    if (/^https?:/i.test(p)) p = new URL(p).pathname;
  } catch {
    return HOME;
  }
  if (!p.startsWith('/')) p = '/' + p;
  if (!p.startsWith('/legacy/')) p = '/legacy' + p;
  if (p.includes('..')) return HOME;
  if (p === '/legacy/' || p === '/legacy') return HOME;
  return p;
}

export default function TimeMachine({ windowId, args }: AppProps) {
  const setArgs = useWindows((s) => s.setArgs);
  const [stack, setStack] = useState<{ list: string[]; i: number }>(() => ({ list: [normalizeLegacy(args.path ?? HOME)], i: 0 }));
  const current = stack.list[stack.i];
  const [address, setAddress] = useState(current);
  const [nonce, setNonce] = useState(0);
  // The side panel shows each old site as a heading; its pages start collapsed under it.
  const [listOpen, setListOpen] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);

  // Opened again with a new path (a deep link, or an old URL redirected by 404.html).
  useEffect(() => {
    const p = normalizeLegacy(args.path ?? HOME);
    setStack((s) => (s.list[s.i] === p ? s : { list: [...s.list.slice(0, s.i + 1), p], i: s.i + 1 }));
  }, [args.path]);

  useEffect(() => {
    setAddress(current);
    if (args.path !== current) setArgs(windowId, { ...args, path: current });
  }, [current]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (p: string) => {
    const n = normalizeLegacy(p);
    setStack((s) => (s.list[s.i] === n ? s : { list: [...s.list.slice(0, s.i + 1), n], i: s.i + 1 }));
  };

  // Follow navigation inside the old site (links clicked in the frame).
  const onLoad = () => {
    try {
      const loc = frame.current?.contentWindow?.location;
      if (loc && loc.pathname !== current && loc.pathname.startsWith('/legacy/')) go(loc.pathname);
      if (loc && !loc.pathname.startsWith('/legacy/') && loc.pathname !== 'blank') go(HOME);
    } catch {
      /* cross-origin: ignore */
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    go(address);
  };

  return (
    <div className="tm">
      <nav className="tm-snaps" aria-label="Old sites">
        <button
          type="button"
          className="tm-section"
          aria-expanded={listOpen}
          aria-controls={`tm-pages-${windowId}`}
          onClick={() => setListOpen((o) => !o)}
        >
          <Icon name="forward" size={13} weight={2.4} className="tm-chevron" />
          The 2019 site
        </button>
        {listOpen && (
          <div className="tm-pages" id={`tm-pages-${windowId}`} role="group" aria-label="The 2019 site">
            {SNAPSHOTS.map((s) => (
              <button key={s.path} aria-current={s.path === current ? 'page' : undefined} onClick={() => go(s.path)}>
                {s.label}
              </button>
            ))}
          </div>
        )}
      </nav>
      <div className="tm-browser">
        <form className="tm-bar" onSubmit={submit}>
          <button type="button" aria-label="Back" disabled={stack.i === 0} onClick={() => setStack((s) => ({ ...s, i: s.i - 1 }))}>
            <Icon name="back" size={16} weight={2.2} />
          </button>
          <button type="button" aria-label="Forward" disabled={stack.i >= stack.list.length - 1} onClick={() => setStack((s) => ({ ...s, i: s.i + 1 }))}>
            <Icon name="forward" size={16} weight={2.2} />
          </button>
          <button type="button" aria-label="Reload" onClick={() => setNonce((n) => n + 1)}>
            <Icon name="reload" size={16} weight={2} />
          </button>
          <label className="sr-only" htmlFor={`addr-${windowId}`}>Address</label>
          <input id={`addr-${windowId}`} value={address} onChange={(e) => setAddress(e.target.value)} spellCheck={false} autoCapitalize="off" />
          <span className="tm-year">2019</span>
        </form>
        <select className="tm-select" value={SNAPSHOTS.some((s) => s.path === current) ? current : ''} onChange={(e) => go(e.target.value)} aria-label="Jump to page">
          <option value="" disabled>Jump to a page…</option>
          {SNAPSHOTS.map((s) => (
            <option key={s.path} value={s.path}>{s.label}</option>
          ))}
        </select>
        <iframe
          key={`${current}-${nonce}`}
          ref={frame}
          className="tm-frame"
          title={`Old site: ${current}`}
          src={current}
          onLoad={onLoad}
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        />
      </div>
    </div>
  );
}
