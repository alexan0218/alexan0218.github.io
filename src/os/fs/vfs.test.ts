import { describe, expect, it } from 'vitest';
import { resolvePath, pretty } from './path';
import { Vfs, type KV } from './vfs';

const memKV = (): KV & { data: Map<string, unknown> } => {
  const data = new Map<string, unknown>();
  return { data, get: async (k) => structuredClone(data.get(k)), set: async (k, v) => void data.set(k, structuredClone(v)) };
};

const make = (kv = memKV()) =>
  new Vfs(kv, [{ path: '/legacy/index.html', size: 10 }, { path: '/system/version', size: 6, content: 'v1.0\n' }], async (p) => `fetched:${p}`);

describe('path', () => {
  it('resolves ~, . and ..', () => {
    expect(resolvePath('/home/alex', '~/notes/../todo.txt')).toBe('/home/alex/todo.txt');
    expect(resolvePath('/legacy', '../../..')).toBe('/');
    expect(resolvePath('/', 'legacy/./css')).toBe('/legacy/css');
    expect(pretty('/home/alex/notes')).toBe('~/notes');
  });
});

describe('vfs', () => {
  it('lists the root mounts and seeded home', async () => {
    const fs = make();
    expect((await fs.list('/')).map((s) => s.path)).toEqual(['/home', '/legacy', '/system']);
    expect((await fs.list('/home/alex')).map((s) => s.path)).toContain('/home/alex/todo.txt');
  });

  it('writes, appends, copies, moves and removes in home', async () => {
    const fs = make();
    await fs.write('/home/alex/a.txt', 'hi');
    await fs.write('/home/alex/a.txt', ' there', true);
    expect(await fs.read('/home/alex/a.txt')).toBe('hi there');
    await fs.mkdir('/home/alex/x/y', true);
    await fs.cp('/home/alex/a.txt', '/home/alex/x/y');
    expect(await fs.read('/home/alex/x/y/a.txt')).toBe('hi there');
    await fs.cp('/home/alex/x', '/home/alex/z', true);
    expect(await fs.stat('/home/alex/x')).toBeUndefined();
    expect((await fs.stat('/home/alex/z/y'))?.type).toBe('dir');
    await expect(fs.rm('/home/alex/z')).rejects.toThrow('Is a directory');
    await fs.rm('/home/alex/z', true);
    expect(await fs.stat('/home/alex/z')).toBeUndefined();
  });

  it('refuses writes outside home and reads legacy files through the fetcher', async () => {
    const fs = make();
    await expect(fs.write('/legacy/new.html', 'x')).rejects.toThrow('Read-only');
    await expect(fs.rm('/system/version')).rejects.toThrow('Read-only');
    await expect(fs.rm('/home/alex', true)).rejects.toThrow('Read-only');
    expect(await fs.read('/legacy/index.html')).toBe('fetched:/legacy/index.html');
    expect(await fs.read('/system/version')).toBe('v1.0\n');
    await fs.cp('/legacy/index.html', '/home/alex');
    expect(await fs.read('/home/alex/index.html')).toBe('fetched:/legacy/index.html');
  });

  it('persists home across instances and can reset', async () => {
    const kv = memKV();
    const a = make(kv);
    await a.write('/home/alex/keep.txt', 'saved');
    const b = make(kv);
    expect(await b.read('/home/alex/keep.txt')).toBe('saved');
    await b.reset();
    expect(await make(kv).stat('/home/alex/keep.txt')).toBeUndefined();
  });
});
