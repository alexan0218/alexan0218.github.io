import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { getFs, type Vfs } from '@/os/fs/vfs';
import { basename, dirname, HOME, pretty, resolvePath } from '@/os/fs/path';
import { COMMANDS, commandNames, type Ctx } from './commands';
import { parseLine } from './parse';
import './terminal.css';

interface Line {
  id: number;
  kind: 'in' | 'out' | 'err';
  text: string;
  cwd?: string;
}

const HIST_KEY = 'alexos.term.history';
const loadHistory = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(HIST_KEY) ?? '[]');
  } catch {
    return [];
  }
};

let lineId = 0;

export default function Terminal() {
  const [fs, setFs] = useState<Vfs | null>(null);
  const [cwd, setCwd] = useState(HOME);
  const [lines, setLines] = useState<Line[]>(() => [
    { id: lineId++, kind: 'out', text: `alexOS terminal. Type "help" to see commands.` },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const history = useRef<string[]>(loadHistory());
  const hIndex = useRef<number>(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    getFs().then(setFs);
  }, []);
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [lines]);

  const push = (kind: Line['kind'], text: string, at?: string) => setLines((l) => [...l, { id: lineId++, kind, text, cwd: at }].slice(-800));

  const run = async (raw: string) => {
    const line = raw.trim();
    push('in', raw, cwd);
    if (!line || !fs) return;
    history.current = [...history.current.filter((h) => h !== line), line].slice(-200);
    try {
      localStorage.setItem(HIST_KEY, JSON.stringify(history.current));
    } catch {
      /* ignore */
    }
    hIndex.current = -1;
    setBusy(true);
    let captured = '';
    try {
      const parsed = parseLine(line);
      const [name, ...args] = parsed.argv;
      if (!name) return;
      const cmd = COMMANDS.find((c) => c.name === name);
      if (!cmd) throw new Error(`${name}: command not found. Type "help".`);
      const ctx: Ctx = {
        fs,
        cwd,
        setCwd,
        history: history.current,
        clear: () => setLines([]),
        out: (s) => (parsed.redirect ? (captured += s + '\n') : push('out', s)),
      };
      await cmd.run(args, ctx);
      if (parsed.redirect) await fs.write(resolvePath(cwd, parsed.redirect.path), captured, parsed.redirect.append);
    } catch (e) {
      push('err', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const complete = async () => {
    if (!fs) return;
    const words = input.split(/\s+/);
    const last = words[words.length - 1];
    let candidates: string[];
    if (words.length === 1) candidates = commandNames.filter((c) => c.startsWith(last));
    else {
      const full = resolvePath(cwd, last.endsWith('/') ? last + 'x' : last || 'x');
      const dir = last.includes('/') || last.startsWith('~') ? dirname(full) : cwd;
      const prefix = last.endsWith('/') ? '' : basename(full);
      const base = last.slice(0, last.length - prefix.length);
      try {
        const items = await fs.list(dir);
        candidates = items.filter((s) => basename(s.path).startsWith(prefix)).map((s) => base + basename(s.path) + (s.type === 'dir' ? '/' : ''));
      } catch {
        candidates = [];
      }
    }
    if (candidates.length === 1) {
      words[words.length - 1] = candidates[0];
      setInput(words.join(' ') + (words.length === 1 ? ' ' : ''));
    } else if (candidates.length > 1) {
      push('in', input, cwd);
      push('out', candidates.join('  '));
      let common = candidates[0];
      for (const c of candidates) while (!c.startsWith(common)) common = common.slice(0, -1);
      if (common.length > last.length) {
        words[words.length - 1] = common;
        setInput(words.join(' '));
      }
    }
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const v = input;
      setInput('');
      void run(v);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      void complete();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const h = history.current;
      if (!h.length) return;
      let i = hIndex.current === -1 ? h.length : hIndex.current;
      i = e.key === 'ArrowUp' ? Math.max(0, i - 1) : i + 1;
      if (i >= h.length) {
        hIndex.current = -1;
        setInput('');
      } else {
        hIndex.current = i;
        setInput(h[i]);
      }
    } else if (e.ctrlKey && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      setLines([]);
    } else if (e.ctrlKey && e.key.toLowerCase() === 'c') {
      e.preventDefault();
      push('in', input + '^C', cwd);
      setInput('');
    }
  };

  const prompt = (at: string) => (
    <span className="term-prompt">
      alex@an <b>{pretty(at)}</b> %
    </span>
  );

  return (
    <div className="term" ref={scrollRef} onClick={() => window.getSelection()?.isCollapsed && inputRef.current?.focus()}>
      {lines.map((l) => (
        <div key={l.id} className={`term-line ${l.kind}`}>
          {l.kind === 'in' && prompt(l.cwd ?? HOME)} {l.text}
        </div>
      ))}
      <div className="term-line in term-input">
        {prompt(cwd)}
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKey}
          disabled={!fs || busy}
          autoFocus
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          aria-label="Command"
        />
      </div>
    </div>
  );
}
