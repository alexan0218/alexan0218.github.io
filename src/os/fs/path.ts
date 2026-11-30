export const HOME = '/home/alex';

/** Resolve `p` against `cwd` into a normalized absolute path. Supports ~, ., .. */
export function resolvePath(cwd: string, p: string): string {
  let input = p.trim();
  if (input === '~' || input.startsWith('~/')) input = HOME + input.slice(1);
  const parts = (input.startsWith('/') ? input : `${cwd}/${input}`).split('/');
  const out: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return '/' + out.join('/');
}

export const dirname = (p: string) => {
  const i = p.lastIndexOf('/');
  return i <= 0 ? '/' : p.slice(0, i);
};
export const basename = (p: string) => p.slice(p.lastIndexOf('/') + 1);
export const split = (p: string) => p.split('/').filter(Boolean);
export const isInside = (p: string, dir: string) => p === dir || p.startsWith(dir === '/' ? '/' : dir + '/');
/** Show paths under HOME with ~. */
export const pretty = (p: string) => (isInside(p, HOME) ? '~' + p.slice(HOME.length) : p);
