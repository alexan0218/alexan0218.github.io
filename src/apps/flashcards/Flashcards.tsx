import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useLiveAccountName } from '@/os/account/store';
import { Icon } from '@/os/icons';
import type { AppProps } from '@/os/types';
import { unlockDeck } from './api';
import {
  finalAccepted, isAccepted, kindOf, matches, mistakes, problemUrl, verdictShort,
  type Deck, type DiffLine, type Difficulty, type Kind, type Mark, type Problem, type Solution, type Submission,
} from './deck';
import { sanitize } from './sanitize';
import { dueLabel, GRADE_LABEL, GRADES, intervalLabel, isDue, nextInterval, type Grade } from './schedule';
import { duePool, pickSession, sizeOptions } from './session';
import { useFlashcards } from './store';
import './flashcards.css';

type View =
  | { screen: 'home' }
  | { screen: 'coding' }
  | { screen: 'pick' }
  | { screen: 'card'; ids: string[]; index: number; mode: 'review' | 'browse'; graded: number }
  | { screen: 'done'; graded: number };

const fmtDate = (ms: number) => new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** Inline `code` in notes. */
function inline(text: string): ReactNode {
  return text.split(/(`[^`]+`)/g).map((part, i) => (part.startsWith('`') && part.endsWith('`') && part.length > 2 ? <code key={i}>{part.slice(1, -1)}</code> : <Fragment key={i}>{part}</Fragment>));
}

/** Today's candidates under the current settings (see session.ts). */
function useDuePool(deck: Deck): string[] {
  const cards = useFlashcards((s) => s.cards);
  const includeClean = useFlashcards((s) => s.includeClean);
  return duePool(deck, cards, includeClean, Date.now());
}

/** Focus a screen's wrapper when it opens, so its keyboard shortcuts work without a click first. */
function useAutoFocus<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  return ref;
}

const isTyping = (t: EventTarget) => t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
const isControl = (t: EventTarget) => t instanceof HTMLElement && !!t.closest('button, a, summary, input, select, textarea');

export default function Flashcards(_: AppProps) {
  const [deck, setDeck] = useState<Deck | null>(null);
  const [view, setView] = useState<View>({ screen: 'home' });

  const lock = () => {
    setDeck(null);
    setView({ screen: 'home' });
  };

  if (!deck) {
    return (
      <div className="fc">
        <Locked onUnlock={setDeck} />
      </div>
    );
  }

  return (
    <div className="fc">
      {view.screen === 'home' && <Home deck={deck} onOpen={() => setView({ screen: 'coding' })} onLock={lock} />}
      {view.screen === 'coding' && (
        <CodingDeck
          deck={deck}
          onBack={() => setView({ screen: 'home' })}
          onLock={lock}
          onPick={() => setView({ screen: 'pick' })}
          onStart={(ids, index, mode) => setView({ screen: 'card', ids, index, mode, graded: 0 })}
        />
      )}
      {view.screen === 'pick' && (
        <Pick deck={deck} onBack={() => setView({ screen: 'coding' })} onStart={(ids) => setView({ screen: 'card', ids, index: 0, mode: 'review', graded: 0 })} />
      )}
      {view.screen === 'card' && <CardSession key={view.ids[view.index]} deck={deck} view={view} setView={setView} />}
      {view.screen === 'done' && <Done deck={deck} graded={view.graded} onAgain={() => setView({ screen: 'pick' })} onBack={() => setView({ screen: 'coding' })} />}
    </div>
  );
}

function Locked({ onUnlock }: { onUnlock: (d: Deck) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const unlock = async () => {
    setBusy(true);
    setError(null);
    try {
      onUnlock(await unlockDeck('coding'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="fc-locked">
      <div className="fc-lock">
        <div className={`fid${busy ? ' busy' : ''}`}>
          <Icon name="face" size={48} weight={1.6} />
        </div>
        <h2>Flashcards</h2>
        <p>Alex’s interview prep cards. They’re private, so they open only with Alex’s passkey.</p>
        {error && (
          <div className="fc-err" role="alert">
            {error}
          </div>
        )}
        <button className="btn primary" onClick={unlock} disabled={busy} autoFocus>
          {busy ? 'Waiting for your passkey…' : 'Unlock with passkey'}
        </button>
      </div>
    </div>
  );
}

function Home({ deck, onOpen, onLock }: { deck: Deck; onOpen: () => void; onLock: () => void }) {
  const due = useDuePool(deck).length;
  const withMistakes = deck.problems.filter((p) => kindOf(p) === 'mistakes').length;
  const ref = useAutoFocus<HTMLDivElement>();
  const account = useLiveAccountName();
  return (
    <div className="fc-home" ref={ref} tabIndex={-1}>
      <header className="fc-top">
        <h1>Flashcards</h1>
        <button className="fc-ghost" onClick={onLock}>
          <Icon name="lock" size={16} /> Lock
        </button>
      </header>
      <div className="fc-tiles">
        <button className="fc-tile" onClick={onOpen}>
          <span className="fc-tile-icon">
            <Icon name="code" size={24} />
          </span>
          <b>Coding</b>
          <span>
            {deck.problems.length} problems · {withMistakes} with mistakes
          </span>
          <em className={due ? 'due' : ''}>{due ? `${due} due` : 'Nothing due'}</em>
        </button>
        <button className="fc-tile" disabled>
          <span className="fc-tile-icon">
            <Icon name="design" size={24} />
          </span>
          <b>System design</b>
          <span>Concepts and classic designs</span>
          <em>Coming later</em>
        </button>
      </div>
      <p className="fc-foot">
        From your LeetCode history, exported {deck.exportedAt ? fmtDate(Date.parse(deck.exportedAt)) : 'recently'}. {account ? `Review progress is saved to your account (${account}).` : 'Review progress stays in this browser; log in (top left) to save it to an account.'}
      </p>
    </div>
  );
}

type KindFilter = 'all' | Kind;
const KIND_LABEL: Record<KindFilter, string> = { all: 'All', mistakes: 'With mistakes', unsolved: 'Not solved', clean: 'First try' };
const DIFFS: Difficulty[] = ['Easy', 'Medium', 'Hard'];

function mistakeSummary(p: Problem): string {
  const counts = new Map<string, number>();
  for (const s of mistakes(p)) counts.set(verdictShort(s.status), (counts.get(verdictShort(s.status)) ?? 0) + 1);
  return [...counts].map(([v, n]) => `${n} ${v}`).join(' · ');
}

function CodingDeck({
  deck, onBack, onLock, onPick, onStart,
}: { deck: Deck; onBack: () => void; onLock: () => void; onPick: () => void; onStart: (ids: string[], index: number, mode: 'review' | 'browse') => void }) {
  const cards = useFlashcards((s) => s.cards);
  const [query, setQuery] = useState('');
  const [diff, setDiff] = useState<Difficulty | null>(null);
  const [kind, setKind] = useState<KindFilter>('all');
  const search = useRef<HTMLInputElement>(null);
  const ref = useAutoFocus<HTMLDivElement>();
  const now = Date.now();
  const due = useDuePool(deck);
  const list = deck.problems.filter((p) => (!diff || p.difficulty === diff) && (kind === 'all' || kindOf(p) === kind) && matches(p, query));
  const counts = { mistakes: 0, unsolved: 0, clean: 0 } as Record<Kind, number>;
  for (const p of deck.problems) counts[kindOf(p)]++;

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === '/' && !isTyping(e.target)) {
      e.preventDefault();
      search.current?.focus();
    } else if (e.key === 'Escape') {
      if (isTyping(e.target) && query) setQuery('');
      else onBack();
    }
  };

  return (
    <div className="fc-deck" ref={ref} tabIndex={-1} onKeyDown={onKeyDown}>
      <header className="fc-top">
        <button className="fc-ghost" onClick={onBack} aria-label="Back to decks">
          <Icon name="back" size={18} /> Decks
        </button>
        <button className="fc-ghost" onClick={onLock}>
          <Icon name="lock" size={16} /> Lock
        </button>
      </header>
      <section className="fc-hero">
        <div>
          <h1>Coding</h1>
          <p>
            {deck.problems.length} problems · {counts.mistakes} with mistakes · {counts.unsolved} not solved · {counts.clean} first try
          </p>
        </div>
        <div className="fc-start">
          <button className="btn primary" disabled={!due.length} onClick={onPick}>
            {due.length ? 'Start review' : 'Nothing due today'}
          </button>
          <span className="fc-start-note">{due.length} due today</span>
        </div>
      </section>
      <div className="fc-filters">
        <input ref={search} className="fc-search" placeholder="Search number, title or topic" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search problems" />
        <div className="fc-chips" role="group" aria-label="Difficulty">
          {DIFFS.map((d) => (
            <button key={d} className={`fc-chip${diff === d ? ' on' : ''}`} aria-pressed={diff === d} onClick={() => setDiff(diff === d ? null : d)}>
              <i className={`fc-dot ${d}`} /> {d}
            </button>
          ))}
        </div>
        <div className="fc-chips" role="group" aria-label="Kind">
          {(Object.keys(KIND_LABEL) as KindFilter[]).map((k) => (
            <button key={k} className={`fc-chip${kind === k ? ' on' : ''}`} aria-pressed={kind === k} onClick={() => setKind(k)}>
              {KIND_LABEL[k]}
            </button>
          ))}
        </div>
      </div>
      <ul className="fc-list">
        {list.map((p, i) => {
          const k = kindOf(p);
          const st = cards[p.id];
          return (
            <li key={p.id}>
              <button className="fc-row" onClick={() => onStart(list.map((x) => x.id), i, 'browse')}>
                <span className="fc-num">{p.number}</span>
                <i className={`fc-dot ${p.difficulty}`} title={p.difficulty} />
                <span className="fc-title">{p.title}</span>
                <span className={`fc-kind ${k}`}>{k === 'mistakes' ? mistakeSummary(p) : k === 'unsolved' ? 'not solved' : 'first try'}</span>
                <span className={`fc-when${isDue(st, now) ? ' due' : ''}`}>{st ? dueLabel(st, now) : 'new'}</span>
              </button>
            </li>
          );
        })}
        {!list.length && <li className="fc-empty">No problems match.</li>}
      </ul>
    </div>
  );
}

const PROMPT: Record<Kind, string> = {
  mistakes: 'What went wrong last time, and what fixed it?',
  unsolved: 'Where did you get stuck, and what’s the way through?',
  clean: 'What’s the key idea?',
};

function CardSession({ deck, view, setView }: { deck: Deck; view: Extract<View, { screen: 'card' }>; setView: (v: View) => void }) {
  const p = deck.problems.find((x) => x.id === view.ids[view.index])!;
  const state = useFlashcards((s) => s.cards[p.id]);
  const gradeCard = useFlashcards((s) => s.grade);
  const [revealed, setRevealed] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const ref = useAutoFocus<HTMLDivElement>();
  const html = useMemo(() => sanitize(p.content), [p.content]);
  const kind = kindOf(p);
  const browse = view.mode === 'browse';
  const last = view.index === view.ids.length - 1;

  const go = (index: number) => setView({ ...view, index });
  const back = () => setView({ screen: 'coding' });
  const reveal = () => {
    setRevealed(true);
    scroller.current?.scrollTo({ top: 0 });
    // The Show answer button goes away with the reveal; keep focus in the card for 1/2/3 and Esc.
    ref.current?.focus({ preventScroll: true });
  };
  const grade = (g: Grade) => {
    gradeCard(p.id, g);
    const graded = view.graded + 1;
    if (last) setView(browse ? { ...view, graded } : { screen: 'done', graded });
    else setView({ ...view, index: view.index + 1, graded });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (isTyping(e.target)) return;
    if (e.key === 'Escape') back();
    else if ((e.key === ' ' || e.key === 'Enter') && !revealed && !isControl(e.target)) {
      e.preventDefault();
      reveal();
    } else if (revealed && ['1', '2', '3'].includes(e.key)) grade(GRADES[Number(e.key) - 1]);
    else if (browse && e.key === 'ArrowRight' && !last) go(view.index + 1);
    else if (browse && e.key === 'ArrowLeft' && view.index > 0) go(view.index - 1);
  };

  return (
    <div className="fc-card-wrap" ref={ref} tabIndex={-1} onKeyDown={onKeyDown}>
      <header className="fc-top">
        <button className="fc-ghost" onClick={back}>
          <Icon name="back" size={18} /> Coding
        </button>
        <span className="fc-pos">
          {browse ? 'Browsing' : 'Review'} · {view.index + 1} / {view.ids.length}
        </span>
        {browse ? (
          <span className="fc-nav">
            <button className="fc-ghost" disabled={view.index === 0} onClick={() => go(view.index - 1)} aria-label="Previous card">
              <Icon name="back" size={18} />
            </button>
            <button className="fc-ghost" disabled={last} onClick={() => go(view.index + 1)} aria-label="Next card">
              <Icon name="forward" size={18} />
            </button>
          </span>
        ) : (
          <span className="fc-progress" aria-hidden="true">
            <i style={{ width: `${(view.index / view.ids.length) * 100}%` }} />
          </span>
        )}
      </header>
      <div className="fc-scroll" ref={scroller}>
        <article className="fc-card">
          <div className="fc-head">
            <span className="fc-num big">{p.number}</span>
            <h2>{p.title}</h2>
            <span className={`fc-diff ${p.difficulty}`}>{p.difficulty}</span>
            {p.premium && <span className="fc-tag">Premium</span>}
            <a className="fc-out" href={problemUrl(p)} target="_blank" rel="noopener noreferrer">
              LeetCode <Icon name="forward" size={13} />
            </a>
          </div>
          {revealed ? (
            <details className="fc-statement-fold">
              <summary>Problem statement</summary>
              <div className="fc-statement" dangerouslySetInnerHTML={{ __html: html }} />
            </details>
          ) : (
            <div className="fc-statement" dangerouslySetInnerHTML={{ __html: html }} />
          )}
          {revealed && <Back p={p} />}
        </article>
      </div>
      {!revealed && (
        <footer className="fc-grade fc-ask">
          <span className="fc-grade-q">{PROMPT[kind]}</span>
          <button className="btn primary" onClick={reveal}>
            Show answer <kbd>Space</kbd>
          </button>
        </footer>
      )}
      {revealed && (
        <footer className="fc-grade">
          <span className="fc-grade-q">{state ? `Last: ${GRADE_LABEL[state.grade]}, ${fmtDate(state.last)}` : 'How well did you remember?'}</span>
          {GRADES.map((g, i) => (
            <button key={g} className={`fc-g ${g}`} onClick={() => grade(g)}>
              <kbd>{i + 1}</kbd>
              <b>{GRADE_LABEL[g]}</b>
              <small>{intervalLabel(nextInterval(state, g))}</small>
            </button>
          ))}
        </footer>
      )}
    </div>
  );
}

function Back({ p }: { p: Problem }) {
  const wrong = mistakes(p);
  const final = finalAccepted(p);
  const summary = !final
    ? `Not solved yet · ${wrong.length} ${wrong.length === 1 ? 'attempt' : 'attempts'}`
    : wrong.length
      ? `${wrong.length} wrong ${wrong.length === 1 ? 'submission' : 'submissions'}, then accepted`
      : 'Accepted on the first try';
  return (
    <section className="fc-back" aria-label="Answer">
      <div className="fc-sum">
        <b>{summary}</b>
        <span className="fc-tags">
          {p.tags.map((t) => (
            <span key={t} className="fc-tag">
              {t}
            </span>
          ))}
        </span>
      </div>
      {p.keyIdea && (
        <div className="fc-idea">
          <span>Key idea</span>
          <p>{inline(p.keyIdea)}</p>
        </div>
      )}
      {p.solutions.map((s, i) => (
        <SolutionView key={s.id} s={s} index={i} total={p.solutions.length} />
      ))}
      {p.submissions.length > 1 && (
        <details className="fc-fold fc-history">
          <summary>All {p.submissions.length} submissions, with failing tests</summary>
          <ol className="fc-timeline">
            {p.submissions.map((s) => (
              <Attempt key={s.id} s={s} final={s === final} />
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}

function SolutionView({ s, index, total }: { s: Solution; index: number; total: number }) {
  const title = s.attempt ? 'Last attempt · not accepted' : total > 1 ? `Solution ${index + 1} of ${total}` : 'Accepted solution';
  return (
    <div className={`fc-sol${s.attempt ? ' attempt' : ''}`}>
      <div className="fc-sol-head">
        <span className="fc-verdict">{s.attempt ? '✗' : 'AC'}</span>
        <b>{title}</b>
        {s.label && <span className="fc-sol-label">{s.label}</span>}
        {(s.runtime || s.memory) && <span className="fc-mut">{[s.runtime, s.memory].filter(Boolean).join(' · ')}</span>}
        <time>{fmtDate(s.at)}</time>
      </div>
      <AnnotatedCode code={s.code} marks={s.marks} lang={s.lang} />
    </div>
  );
}

/** Python-family languages comment with #, the rest LeetCode offers mostly with //. */
const commentToken = (lang: string) => (/python|ruby|bash|shell|perl|elixir|^r$/i.test(lang) ? '#' : '//');
/** Width of a line's indentation in characters (tabs as 4). */
const indentWidth = (line: string) => [...(/^[ \t]*/.exec(line)?.[0] ?? '')].reduce((w, c) => w + (c === '\t' ? 4 : 1), 0);

/** The solution's code with each wrong try's comment above the line it got wrong. */
function AnnotatedCode({ code, marks, lang }: { code: string; marks: Mark[]; lang: string }) {
  const lines = code.split('\n');
  const at = new Map(marks.map((m) => [m.line, m]));
  const tok = commentToken(lang);
  const comments = (m: Mark | undefined, indent: number) =>
    m?.tries.map((t, k) => (
      <span key={`m${m.line}-${k}`} className="fc-mk" style={{ paddingLeft: `calc(${indent + tok.length + 1}ch + 6px)`, textIndent: `-${tok.length + 1}ch` }}>
        {tok} <b>✗ Try {t.n} · {verdictShort(t.status)}</b>
        {t.say ? <>: {inline(t.say)}</> : null}
      </span>
    ));
  return (
    <pre className="fc-code fc-anno">
      {comments(at.get(-1), 0)}
      {lines.map((l, i) => {
        const m = at.get(i);
        return (
          <Fragment key={i}>
            {comments(m, indentWidth(l))}
            <span className={m ? 'fc-ln hit' : 'fc-ln'}>{l || ' '}</span>
          </Fragment>
        );
      })}
    </pre>
  );
}

function Attempt({ s, final }: { s: Submission; final: boolean }) {
  const ok = isAccepted(s);
  return (
    <li className={`fc-att ${ok ? 'ok' : 'wrong'}${final ? ' final' : ''}`}>
      <div className="fc-att-head">
        <span className="fc-verdict">{verdictShort(s.status)}</span>
        <b>{ok ? (final ? 'Accepted · final solution' : 'Accepted') : s.status}</b>
        {!ok && s.total !== null && (
          <span className="fc-mut">
            {s.passed}/{s.total} tests
          </span>
        )}
        {ok && (s.runtime || s.memory) && <span className="fc-mut">{[s.runtime, s.memory].filter(Boolean).join(' · ')}</span>}
        <time>{fmtDate(s.at)}</time>
      </div>
      {s.note && <p className="fc-note">{inline(s.note)}</p>}
      {!ok && (s.input || s.output || s.expected || s.error) && (
        <dl className="fc-io">
          {s.input && <IO label="Input" value={s.input} />}
          {s.output && <IO label="Your output" value={s.output} />}
          {s.expected && <IO label="Expected" value={s.expected} />}
          {s.error && <IO label="Error" value={s.error} />}
        </dl>
      )}
      {!!s.diff?.length && (
        <details className="fc-fold">
          <summary>What you changed next</summary>
          <Diff lines={s.diff} />
        </details>
      )}
      <details className="fc-fold">
        <summary>{final ? 'Solution code' : 'Code'}</summary>
        <pre className="fc-code">{s.code}</pre>
      </details>
    </li>
  );
}

function IO({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>
        <pre>{value}</pre>
      </dd>
    </>
  );
}

function Diff({ lines }: { lines: DiffLine[] }) {
  return (
    <pre className="fc-code fc-diff-code">
      {lines.map(([op, text], i) => (
        <span key={i} className={op === '+' ? 'add' : op === '-' ? 'del' : op === '…' ? 'gap' : ''}>
          {op === '…' ? '  ⋯' : `${op} ${text}`}
          {'\n'}
        </span>
      ))}
    </pre>
  );
}

function Pick({ deck, onBack, onStart }: { deck: Deck; onBack: () => void; onStart: (ids: string[]) => void }) {
  const includeClean = useFlashcards((s) => s.includeClean);
  const setIncludeClean = useFlashcards((s) => s.setIncludeClean);
  const pool = useDuePool(deck);
  const options = sizeOptions(pool.length);
  const ref = useAutoFocus<HTMLDivElement>();
  // A fresh random draw every time a review starts.
  const start = (size: number) => onStart(pickSession(pool, size));

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') onBack();
    const o = options[Number(e.key) - 1];
    if (o?.enabled) start(o.size);
  };

  return (
    <div className="fc-pick" ref={ref} tabIndex={-1} onKeyDown={onKeyDown}>
      <header className="fc-top">
        <button className="fc-ghost" onClick={onBack}>
          <Icon name="back" size={18} /> Coding
        </button>
      </header>
      <div className="fc-pick-body">
        <h2>How many cards?</h2>
        <p>{pool.length ? `${pool.length} due today. Each review draws a new random set from them.` : 'Nothing is due today. Cards come back on the day they’re due.'}</p>
        <div className="fc-sizes" role="group" aria-label="Cards in this review">
          {options.map((o, i) => (
            <button key={o.size} className="fc-size" disabled={!o.enabled} onClick={() => start(o.size)} aria-label={o.label}>
              <b>{o.size}</b>
              <span>{!o.enabled ? `only ${pool.length} due` : o.label.startsWith('All') ? 'all due' : 'cards'}</span>
              <kbd>{i + 1}</kbd>
            </button>
          ))}
        </div>
        <label className="fc-check">
          <input type="checkbox" checked={includeClean} onChange={(e) => setIncludeClean(e.target.checked)} />
          Include first-try solves
        </label>
      </div>
    </div>
  );
}

function Done({ deck, graded, onAgain, onBack }: { deck: Deck; graded: number; onAgain: () => void; onBack: () => void }) {
  const left = useDuePool(deck).length;
  return (
    <div className="fc-locked">
      <div className="fc-lock">
        <div className="fid">
          <Icon name="code" size={44} weight={1.6} />
        </div>
        <h2>{left ? 'Round done' : 'All caught up'}</h2>
        <p>
          You reviewed {graded} {graded === 1 ? 'card' : 'cards'}. {left ? `${left} more ${left === 1 ? 'is' : 'are'} due today.` : 'Nothing else is due today.'}
        </p>
        <div className="fc-done-actions">
          {left > 0 && (
            <button className="btn primary" onClick={onAgain} autoFocus>
              Another round
            </button>
          )}
          <button className={left ? 'btn' : 'btn primary'} onClick={onBack} autoFocus={!left}>
            Back to Coding
          </button>
        </div>
      </div>
    </div>
  );
}
