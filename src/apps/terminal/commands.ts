import { apps, findApp } from '@/os/registry';
import { ACCENTS, WALLPAPERS, useSystem } from '@/os/store/system';
import { useWindows } from '@/os/store/windows';
import { allowedKeys } from '@/os/auth/passkey';
import type { Vfs, Stat } from '@/os/fs/vfs';
import { basename, HOME, pretty, resolvePath } from '@/os/fs/path';
import { flags } from './parse';

export interface Ctx {
  fs: Vfs;
  cwd: string;
  setCwd: (p: string) => void;
  out: (s: string) => void;
  clear: () => void;
  history: string[];
}

export interface Command {
  name: string;
  usage: string;
  summary: string;
  run: (args: string[], ctx: Ctx) => Promise<void> | void;
}

const abs = (ctx: Ctx, p: string) => resolvePath(ctx.cwd, p);
const need = (args: string[], n: number, usage: string) => {
  if (args.length < n) throw new Error(`usage: ${usage}`);
};

const fmtSize = (n: number) => (n < 1024 ? `${n}` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)}K` : `${(n / 1024 / 1024).toFixed(1)}M`);
const fmtDate = (t: number) => (t ? new Date(t).toLocaleString('en-US', { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }) : '            ');
const lsName = (s: Stat) => basename(s.path) + (s.type === 'dir' ? '/' : '');

export const COMMANDS: Command[] = [
  {
    name: 'help',
    usage: 'help [command]',
    summary: 'List commands, or show how to use one.',
    run(args, ctx) {
      if (args[0]) {
        const c = COMMANDS.find((x) => x.name === args[0]);
        if (!c) throw new Error(`help: no such command: ${args[0]}`);
        ctx.out(`${c.usage}\n  ${c.summary}`);
        return;
      }
      const w = Math.max(...COMMANDS.map((c) => c.name.length)) + 2;
      ctx.out(COMMANDS.map((c) => `${c.name.padEnd(w)}${c.summary}`).join('\n'));
    },
  },
  {
    name: 'ls',
    usage: 'ls [-l] [path...]',
    summary: 'List a directory.',
    async run(args, ctx) {
      const { f, rest } = flags(args);
      const targets = rest.length ? rest : ['.'];
      for (const [i, t] of targets.entries()) {
        const p = abs(ctx, t);
        const items = await ctx.fs.list(p);
        if (targets.length > 1) ctx.out(`${i ? '\n' : ''}${pretty(p)}:`);
        if (f.has('l')) {
          ctx.out(items.map((s) => `${s.type === 'dir' ? 'd' : '-'}${s.readonly ? 'r-' : 'rw'}  ${fmtSize(s.size).padStart(6)}  ${fmtDate(s.mtime)}  ${lsName(s)}`).join('\n') || '');
        } else if (items.length) ctx.out(items.map(lsName).join('  '));
      }
    },
  },
  {
    name: 'cd',
    usage: 'cd [path]',
    summary: 'Change directory (default ~).',
    async run(args, ctx) {
      const p = abs(ctx, args[0] ?? HOME);
      const s = await ctx.fs.stat(p);
      if (!s) throw new Error(`cd: no such directory: ${args[0]}`);
      if (s.type !== 'dir') throw new Error(`cd: not a directory: ${args[0]}`);
      ctx.setCwd(p);
    },
  },
  { name: 'pwd', usage: 'pwd', summary: 'Print the current directory.', run: (_a, ctx) => ctx.out(ctx.cwd) },
  {
    name: 'cat',
    usage: 'cat <file...>',
    summary: 'Print files.',
    async run(args, ctx) {
      need(args, 1, this.usage);
      for (const a of args) ctx.out((await ctx.fs.read(abs(ctx, a))).replace(/\n$/, ''));
    },
  },
  {
    name: 'mkdir',
    usage: 'mkdir [-p] <dir...>',
    summary: 'Make directories.',
    async run(args, ctx) {
      const { f, rest } = flags(args);
      need(rest, 1, this.usage);
      for (const d of rest) await ctx.fs.mkdir(abs(ctx, d), f.has('p'));
    },
  },
  {
    name: 'touch',
    usage: 'touch <file...>',
    summary: 'Create empty files or update their time.',
    async run(args, ctx) {
      need(args, 1, this.usage);
      for (const a of args) await ctx.fs.touch(abs(ctx, a));
    },
  },
  {
    name: 'rm',
    usage: 'rm [-r] <path...>',
    summary: 'Remove files (and directories with -r).',
    async run(args, ctx) {
      const { f, rest } = flags(args);
      need(rest, 1, this.usage);
      for (const p of rest) await ctx.fs.rm(abs(ctx, p), f.has('r') || f.has('R'));
    },
  },
  {
    name: 'mv',
    usage: 'mv <from> <to>',
    summary: 'Move or rename.',
    async run(args, ctx) {
      need(args, 2, this.usage);
      await ctx.fs.cp(abs(ctx, args[0]), abs(ctx, args[1]), true);
    },
  },
  {
    name: 'cp',
    usage: 'cp [-r] <from> <to>',
    summary: 'Copy files (directories need -r).',
    async run(args, ctx) {
      const { f, rest } = flags(args);
      need(rest, 2, this.usage);
      const from = abs(ctx, rest[0]);
      if ((await ctx.fs.stat(from))?.type === 'dir' && !f.has('r') && !f.has('R')) throw new Error(`cp: ${rest[0]} is a directory (use -r)`);
      await ctx.fs.cp(from, abs(ctx, rest[1]));
    },
  },
  { name: 'echo', usage: 'echo [text...] [> file]', summary: 'Print text (or write it to a file).', run: (args, ctx) => ctx.out(args.join(' ')) },
  {
    name: 'tree',
    usage: 'tree [path]',
    summary: 'Show a directory tree.',
    async run(args, ctx) {
      const root = abs(ctx, args[0] ?? '.');
      const lines = [pretty(root)];
      let count = 0;
      const walk = async (p: string, prefix: string) => {
        const items = await ctx.fs.list(p);
        for (const [i, s] of items.entries()) {
          if (++count > 400) return;
          const last = i === items.length - 1;
          lines.push(`${prefix}${last ? '└── ' : '├── '}${lsName(s)}`);
          if (s.type === 'dir') await walk(s.path, prefix + (last ? '    ' : '│   '));
        }
      };
      await walk(root, '');
      if (count > 400) lines.push('… (truncated)');
      ctx.out(lines.join('\n'));
    },
  },
  {
    name: 'open',
    usage: 'open <app | /legacy/path>',
    summary: 'Open an app, or an old page in Time Machine.',
    async run(args, ctx) {
      need(args, 1, this.usage);
      const target = args.join(' ');
      const app = findApp(target);
      if (app) {
        useWindows.getState().open(app.id);
        return;
      }
      const p = abs(ctx, target);
      if (p.startsWith('/legacy/') && (await ctx.fs.stat(p))?.type === 'file') {
        useWindows.getState().open('timemachine', { path: p });
        return;
      }
      throw new Error(`open: no app or old page called "${target}". Try: apps`);
    },
  },
  {
    name: 'apps',
    usage: 'apps',
    summary: 'List installed apps.',
    run(_a, ctx) {
      const w = Math.max(...apps.map((a) => a.id.length)) + 2;
      ctx.out(apps.map((a) => `${a.id.padEnd(w)}${a.description}${a.requiresAdmin ? ' (admin)' : ''}`).join('\n'));
    },
  },
  { name: 'whoami', usage: 'whoami', summary: 'Print the current user.', run: (_a, ctx) => ctx.out('alex (admin)') },
  { name: 'date', usage: 'date', summary: 'Print the date and time.', run: (_a, ctx) => ctx.out(new Date().toString()) },
  { name: 'clear', usage: 'clear', summary: 'Clear the screen (or press Ctrl+L).', run: (_a, ctx) => ctx.clear() },
  {
    name: 'history',
    usage: 'history',
    summary: 'Show previous commands.',
    run: (_a, ctx) => ctx.out(ctx.history.map((h, i) => `${String(i + 1).padStart(4)}  ${h}`).join('\n')),
  },
  {
    name: 'wallpaper',
    usage: 'wallpaper [name]',
    summary: 'List wallpapers, or switch to one.',
    run(args, ctx) {
      if (!args[0]) {
        const cur = useSystem.getState().wallpaper;
        ctx.out(WALLPAPERS.map((w) => `${w.id === cur ? '*' : ' '} ${w.id.padEnd(14)}${w.name}, ${w.place}`).join('\n'));
        return;
      }
      const w = WALLPAPERS.find((x) => x.id === args[0]);
      if (!w) throw new Error(`wallpaper: unknown wallpaper "${args[0]}"`);
      useSystem.getState().set({ wallpaper: w.id });
    },
  },
  {
    name: 'accent',
    usage: 'accent [name]',
    summary: 'List accent colors, or switch to one.',
    run(args, ctx) {
      if (!args[0]) {
        const cur = useSystem.getState().accent;
        ctx.out(ACCENTS.map((a) => `${a.id === cur ? '*' : ' '} ${a.id.padEnd(8)}${a.hex}  ${a.name}`).join('\n'));
        return;
      }
      const a = ACCENTS.find((x) => x.id === args[0]);
      if (!a) throw new Error(`accent: unknown color "${args[0]}"`);
      useSystem.getState().set({ accent: a.id });
    },
  },
  {
    name: 'passkeys',
    usage: 'passkeys',
    summary: 'List the passkeys that can unlock admin apps on this site.',
    run(_a, ctx) {
      const keys = allowedKeys();
      ctx.out(keys.length ? keys.map((k) => `${k.id.slice(0, 16)}…  alg ${k.alg}  ${k.rpId}  ${k.label ?? ''}`).join('\n') : 'No passkeys configured for this site.');
      ctx.out('Add one: create it from the lock screen on the new device, then add it to src/os/auth/admin.config.ts.');
    },
  },
  {
    name: 'lock',
    usage: 'lock',
    summary: 'End the admin session and lock admin apps.',
    run(_a, ctx) {
      ctx.out('Locked.');
      setTimeout(() => useSystem.getState().set({ adminUntil: 0 }), 300);
    },
  },
];

export const commandNames = COMMANDS.map((c) => c.name);
