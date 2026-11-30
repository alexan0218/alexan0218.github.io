export interface Parsed {
  argv: string[];
  /** Output redirection target, if any. */
  redirect?: { path: string; append: boolean };
}

/** Split a command line into words, honoring '…', "…" and backslash escapes, plus > / >> redirection. */
export function parseLine(line: string): Parsed {
  const words: string[] = [];
  let cur = '';
  let has = false;
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) {
      if (c === quote) quote = null;
      else if (c === '\\' && quote === '"' && i + 1 < line.length) cur += line[++i];
      else cur += c;
      continue;
    }
    if (c === '"' || c === "'") {
      quote = c;
      has = true;
    } else if (c === '\\' && i + 1 < line.length) {
      cur += line[++i];
      has = true;
    } else if (c === '>') {
      if (has) words.push(cur);
      cur = '';
      has = false;
      words.push(line[i + 1] === '>' ? (i++, '>>') : '>');
    } else if (/\s/.test(c)) {
      if (has) words.push(cur);
      cur = '';
      has = false;
    } else {
      cur += c;
      has = true;
    }
  }
  if (quote) throw new Error('unterminated quote');
  if (has) words.push(cur);

  const r = words.findIndex((w) => w === '>' || w === '>>');
  if (r === -1) return { argv: words };
  const path = words[r + 1];
  if (!path || path === '>' || path === '>>') throw new Error('missing file after >');
  return { argv: [...words.slice(0, r), ...words.slice(r + 2)], redirect: { path, append: words[r] === '>>' } };
}

/** Split argv into flags (single letters, e.g. -rf → r,f) and positional args. */
export function flags(args: string[]): { f: Set<string>; rest: string[] } {
  const f = new Set<string>();
  const rest: string[] = [];
  for (const a of args) {
    if (a.startsWith('-') && a.length > 1 && !/^-\d/.test(a)) for (const ch of a.slice(1)) f.add(ch);
    else rest.push(a);
  }
  return { f, rest };
}
