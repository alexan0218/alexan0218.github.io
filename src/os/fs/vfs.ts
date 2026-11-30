import { get as idbGet, set as idbSet } from 'idb-keyval';
import { basename, dirname, HOME, isInside, resolvePath, split } from './path';

/**
 * A small POSIX-like file system.
 *   /home/alex   writable, saved in IndexedDB (this browser only)
 *   /legacy      read-only, the files of the 2019 site (fetched on read)
 *   /system      read-only, generated (apps, version)
 */

export interface FileNode {
  type: 'file';
  content: string;
  mtime: number;
}
export interface DirNode {
  type: 'dir';
  children: Record<string, Node>;
  mtime: number;
}
export type Node = FileNode | DirNode;

export interface Stat {
  path: string;
  type: 'file' | 'dir';
  size: number;
  mtime: number;
  readonly: boolean;
}

export class FsError extends Error {}

export interface KV {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
}

export interface ReadOnlyFile {
  path: string;
  size: number;
  /** Inline content, or fetched from the site when absent. */
  content?: string;
}

const KEY = 'alexos.vfs.home';

export function seedHome(): DirNode {
  const now = Date.now();
  const file = (content: string): FileNode => ({ type: 'file', content, mtime: now });
  return {
    type: 'dir',
    mtime: now,
    children: {
      'README.md': file('# ~/\n\nYour files live here, in this browser only.\nTry: ls /legacy, cat todo.txt, open tomato\n'),
      'todo.txt': file('- ship the new site\n- write the snowboard post\n- add a Photos app\n'),
      notes: { type: 'dir', mtime: now, children: { 'ideas.md': file('# Ideas\n\n- Photos app from the old albums\n- AI assistant (later)\n') } },
    },
  };
}

const dirNode = (children: Record<string, Node> = {}): DirNode => ({ type: 'dir', children, mtime: 0 });

export class Vfs {
  private home: DirNode = seedHome();
  private ready: Promise<void> | null = null;
  private readOnly: DirNode = dirNode();
  private remote = new Map<string, ReadOnlyFile>();

  constructor(
    private kv: KV,
    readOnlyFiles: ReadOnlyFile[] = [],
    private fetcher: (path: string) => Promise<string> = async (p) => {
      const r = await fetch(p);
      if (!r.ok) throw new FsError(`${p}: could not be read (${r.status})`);
      return r.text();
    },
  ) {
    for (const f of readOnlyFiles) this.addReadOnly(f);
  }

  private addReadOnly(f: ReadOnlyFile) {
    const parts = split(f.path);
    let d = this.readOnly;
    for (const part of parts.slice(0, -1)) {
      const next = d.children[part];
      if (next?.type === 'dir') d = next;
      else d = d.children[part] = dirNode();
    }
    d.children[parts[parts.length - 1]] = { type: 'file', content: f.content ?? '', mtime: 0 };
    this.remote.set(f.path, f);
  }

  init(): Promise<void> {
    this.ready ??= (async () => {
      try {
        const saved = (await this.kv.get(KEY)) as DirNode | undefined;
        if (saved?.type === 'dir') this.home = saved;
      } catch {
        /* storage unavailable: start from the seed */
      }
    })();
    return this.ready;
  }

  private async save() {
    try {
      await this.kv.set(KEY, this.home);
    } catch {
      /* ignore */
    }
  }

  async reset() {
    await this.init();
    this.home = seedHome();
    await this.save();
  }

  private isWritable(p: string) {
    return isInside(p, HOME);
  }

  /** Find the node at an absolute path. */
  private lookup(p: string): Node | undefined {
    if (isInside(p, HOME)) {
      let n: Node = this.home;
      for (const part of split(p.slice(HOME.length))) {
        if (n.type !== 'dir') return undefined;
        n = n.children[part];
        if (!n) return undefined;
      }
      return n;
    }
    if (p === '/') return dirNode({ home: dirNode({ alex: this.home }), ...this.readOnly.children });
    if (p === '/home') return dirNode({ alex: this.home });
    let n: Node = this.readOnly;
    for (const part of split(p)) {
      if (n.type !== 'dir') return undefined;
      n = n.children[part];
      if (!n) return undefined;
    }
    return n;
  }

  private parentDir(p: string): DirNode {
    const parent = this.lookup(dirname(p));
    if (!parent) throw new FsError(`${dirname(p)}: No such file or directory`);
    if (parent.type !== 'dir') throw new FsError(`${dirname(p)}: Not a directory`);
    return parent;
  }

  private mustWrite(p: string) {
    if (!this.isWritable(p) || p === HOME) throw new FsError(`${p}: Read-only file system`);
  }

  async stat(p: string): Promise<Stat | undefined> {
    await this.init();
    const n = this.lookup(p);
    if (!n) return undefined;
    const size = n.type === 'file' ? (this.remote.get(p)?.size ?? n.content.length) : Object.keys(n.children).length;
    return { path: p, type: n.type, size, mtime: n.mtime, readonly: !this.isWritable(p) };
  }

  async list(p: string): Promise<Stat[]> {
    await this.init();
    const n = this.lookup(p);
    if (!n) throw new FsError(`${p}: No such file or directory`);
    if (n.type === 'file') return [(await this.stat(p))!];
    const names = Object.keys(n.children).sort();
    return Promise.all(names.map(async (name) => (await this.stat(resolvePath(p, name)))!));
  }

  async read(p: string): Promise<string> {
    await this.init();
    const n = this.lookup(p);
    if (!n) throw new FsError(`${p}: No such file or directory`);
    if (n.type === 'dir') throw new FsError(`${p}: Is a directory`);
    const remote = this.remote.get(p);
    if (remote && remote.content === undefined) return this.fetcher(p);
    return n.content;
  }

  async write(p: string, content: string, append = false) {
    await this.init();
    this.mustWrite(p);
    const parent = this.parentDir(p);
    const existing = parent.children[basename(p)];
    if (existing?.type === 'dir') throw new FsError(`${p}: Is a directory`);
    parent.children[basename(p)] = { type: 'file', content: append && existing ? existing.content + content : content, mtime: Date.now() };
    parent.mtime = Date.now();
    await this.save();
  }

  async touch(p: string) {
    await this.init();
    const n = this.lookup(p);
    if (n) {
      if (!this.isWritable(p)) throw new FsError(`${p}: Read-only file system`);
      n.mtime = Date.now();
      await this.save();
      return;
    }
    await this.write(p, '');
  }

  async mkdir(p: string, parents = false) {
    await this.init();
    this.mustWrite(p);
    if (parents) {
      let cur = HOME;
      for (const part of split(p.slice(HOME.length))) {
        cur = `${cur}/${part}`;
        const n = this.lookup(cur);
        if (n?.type === 'file') throw new FsError(`${cur}: Not a directory`);
        if (!n) this.parentDir(cur).children[part] = { type: 'dir', children: {}, mtime: Date.now() };
      }
    } else {
      if (this.lookup(p)) throw new FsError(`${p}: File exists`);
      this.parentDir(p).children[basename(p)] = { type: 'dir', children: {}, mtime: Date.now() };
    }
    await this.save();
  }

  async rm(p: string, recursive = false) {
    await this.init();
    this.mustWrite(p);
    const n = this.lookup(p);
    if (!n) throw new FsError(`${p}: No such file or directory`);
    if (n.type === 'dir' && !recursive) throw new FsError(`${p}: Is a directory (use rm -r)`);
    delete this.parentDir(p).children[basename(p)];
    await this.save();
  }

  /** Copy (or move) a file or directory. If `to` is an existing directory, copy into it. */
  async cp(from: string, to: string, move = false) {
    await this.init();
    const src = this.lookup(from);
    if (!src) throw new FsError(`${from}: No such file or directory`);
    const dest = this.lookup(to);
    const target = dest?.type === 'dir' ? resolvePath(to, basename(from)) : to;
    if (isInside(target, from) && src.type === 'dir') throw new FsError(`cannot copy ${from} into itself`);
    this.mustWrite(target);
    if (move) this.mustWrite(from);
    const clone = async (n: Node, path: string): Promise<Node> =>
      n.type === 'file'
        ? { type: 'file', content: this.remote.has(path) ? await this.read(path) : n.content, mtime: Date.now() }
        : {
            type: 'dir',
            mtime: Date.now(),
            children: Object.fromEntries(await Promise.all(Object.entries(n.children).map(async ([k, v]) => [k, await clone(v, `${path}/${k}`)] as const))),
          };
    this.parentDir(target).children[basename(target)] = await clone(src, from);
    if (move) delete this.parentDir(from).children[basename(from)];
    await this.save();
  }
}

// ---- app-wide instance ----
let instance: Vfs | null = null;

export async function getFs(): Promise<Vfs> {
  if (!instance) {
    const [{ default: legacy }, { apps }] = await Promise.all([import('virtual:legacy-manifest'), import('../registry')]);
    const system: ReadOnlyFile[] = [
      ...apps.map((a) => {
        const content = JSON.stringify({ id: a.id, name: a.name, description: a.description, admin: !!a.requiresAdmin }, null, 2) + '\n';
        return { path: `/system/apps/${a.id}.json`, size: content.length, content };
      }),
      { path: '/system/version', size: 0, content: `alexOS ${__APP_VERSION__} (${__BUILD_TIME__})\n` },
    ];
    instance = new Vfs({ get: idbGet, set: idbSet }, [...legacy, ...system]);
  }
  await instance.init();
  return instance;
}

export async function resetFs() {
  await (await getFs()).reset();
}
