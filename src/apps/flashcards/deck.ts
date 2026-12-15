/**
 * The coding deck as the server hands it over (built by ~/workspace/interview-cards/build/build-deck.mjs).
 * It lives only in memory while Flashcards is unlocked; nothing here is ever written to storage.
 */
export type Difficulty = 'Easy' | 'Medium' | 'Hard';
/** A diff line to the next submission: unchanged, added, removed, or '…' for skipped unchanged lines. */
export type DiffLine = [' ' | '+' | '-' | '…', string];

export interface Submission {
  id: string;
  /** Submitted at, ms epoch. */
  at: number;
  /** "Accepted", "Wrong Answer", "Runtime Error", "Time Limit Exceeded", … */
  status: string;
  lang: string;
  passed: number | null;
  total: number | null;
  runtime: string | null;
  memory: string | null;
  /** The failing test case (wrong submissions only). */
  input: string | null;
  output: string | null;
  expected: string | null;
  error: string | null;
  code: string;
  /** What the mistake was (wrong submissions only). */
  note: string | null;
  /** How the code changed in the next submission (wrong submissions only). */
  diff: DiffLine[] | null;
}

export interface Problem {
  /** Card id, e.g. "lc-269". Stable: review progress is keyed by it. */
  id: string;
  number: number;
  slug: string;
  title: string;
  difficulty: Difficulty;
  premium: boolean;
  tags: string[];
  /** LeetCode's statement, HTML. Render only through sanitize(). */
  content: string;
  keyIdea: string | null;
  /** Oldest first. */
  submissions: Submission[];
}

export interface Deck {
  version: number;
  name: string;
  builtAt: string;
  exportedAt: string;
  problems: Problem[];
}

const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);
const strOrNull = (v: unknown) => (typeof v === 'string' ? v : null);
const numOrNull = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const DIFFS: Difficulty[] = ['Easy', 'Medium', 'Hard'];

function parseSubmission(raw: unknown): Submission | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  const at = numOrNull(s.at);
  if (at === null || typeof s.status !== 'string') return null;
  const diff = Array.isArray(s.diff)
    ? s.diff.filter((l): l is DiffLine => Array.isArray(l) && [' ', '+', '-', '…'].includes(l[0]) && typeof l[1] === 'string')
    : null;
  return {
    id: str(s.id),
    at,
    status: s.status,
    lang: str(s.lang),
    passed: numOrNull(s.passed),
    total: numOrNull(s.total),
    runtime: strOrNull(s.runtime),
    memory: strOrNull(s.memory),
    input: strOrNull(s.input),
    output: strOrNull(s.output),
    expected: strOrNull(s.expected),
    error: strOrNull(s.error),
    code: str(s.code),
    note: strOrNull(s.note),
    diff,
  };
}

/** Check a deck from the server, dropping anything malformed instead of failing on it. */
export function parseDeck(raw: unknown): Deck {
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as Deck).problems)) throw new Error('The deck could not be read.');
  const d = raw as Record<string, unknown>;
  const problems: Problem[] = [];
  for (const item of d.problems as unknown[]) {
    if (!item || typeof item !== 'object') continue;
    const p = item as Record<string, unknown>;
    const number = numOrNull(p.number);
    if (number === null || typeof p.id !== 'string' || typeof p.title !== 'string') continue;
    const submissions = (Array.isArray(p.submissions) ? p.submissions : []).map(parseSubmission).filter((s): s is Submission => s !== null);
    if (!submissions.length) continue;
    problems.push({
      id: p.id,
      number,
      slug: str(p.slug),
      title: p.title,
      difficulty: DIFFS.includes(p.difficulty as Difficulty) ? (p.difficulty as Difficulty) : 'Medium',
      premium: p.premium === true,
      tags: Array.isArray(p.tags) ? p.tags.filter((t): t is string => typeof t === 'string') : [],
      content: str(p.content),
      keyIdea: strOrNull(p.keyIdea),
      submissions: submissions.sort((a, b) => a.at - b.at),
    });
  }
  return { version: numOrNull(d.version) ?? 1, name: str(d.name, 'coding'), builtAt: str(d.builtAt), exportedAt: str(d.exportedAt), problems };
}

export const isAccepted = (s: Submission) => s.status === 'Accepted';
export const mistakes = (p: Problem) => p.submissions.filter((s) => !isAccepted(s));
/** The final accepted submission (the latest one), or null if never solved. */
export const finalAccepted = (p: Problem) => p.submissions.findLast(isAccepted) ?? null;
export const lastSubmittedAt = (p: Problem) => p.submissions.at(-1)!.at;

export type Kind = 'mistakes' | 'unsolved' | 'clean';
/** clean: accepted with no wrong submission. */
export function kindOf(p: Problem): Kind {
  if (!finalAccepted(p)) return 'unsolved';
  return mistakes(p).length ? 'mistakes' : 'clean';
}

export const problemUrl = (p: Problem) => `https://leetcode.com/problems/${p.slug}/`;

/** Search by number prefix ("26") or words in the title or tags. */
export function matches(p: Problem, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (/^\d+$/.test(q)) return String(p.number).startsWith(q);
  const hay = `${p.title} ${p.tags.join(' ')}`.toLowerCase();
  return q.split(/\s+/).every((w) => hay.includes(w));
}

/** Short verdict labels for chips. */
export const VERDICT_SHORT: Record<string, string> = {
  Accepted: 'AC',
  'Wrong Answer': 'WA',
  'Runtime Error': 'RE',
  'Time Limit Exceeded': 'TLE',
  'Memory Limit Exceeded': 'MLE',
  'Compile Error': 'CE',
  'Output Limit Exceeded': 'OLE',
  'Restrictions Failed': 'RF',
};
export const verdictShort = (status: string) => VERDICT_SHORT[status] ?? status.split(/\s+/).map((w) => w[0]).join('');
