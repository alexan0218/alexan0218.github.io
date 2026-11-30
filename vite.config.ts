/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));

/** Exposes the list of files under public/legacy as `virtual:legacy-manifest`, for the VFS. */
function legacyManifest(): Plugin {
  const id = 'virtual:legacy-manifest';
  const resolved = '\0' + id;
  return {
    name: 'legacy-manifest',
    resolveId: (s) => (s === id ? resolved : undefined),
    load(s) {
      if (s !== resolved) return;
      const base = join(root, 'public/legacy');
      const files: { path: string; size: number }[] = [];
      const walk = (dir: string) => {
        for (const name of readdirSync(dir).sort()) {
          if (name.startsWith('.')) continue;
          const full = join(dir, name);
          const st = statSync(full);
          if (st.isDirectory()) walk(full);
          else files.push({ path: '/legacy/' + relative(base, full).split('\\').join('/'), size: st.size });
        }
      };
      walk(base);
      return `export default ${JSON.stringify(files)};`;
    },
  };
}

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string };

export default defineConfig({
  plugins: [react(), tailwind(), legacyManifest()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString().slice(0, 10)),
  },
  resolve: { alias: { '@': join(root, 'src') } },
  build: { chunkSizeWarningLimit: 2500 },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
