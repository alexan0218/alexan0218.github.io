import type { AppManifest } from './types';

// Every app folder exports its manifest as default from manifest.ts. Adding a folder adds an app.
const modules = import.meta.glob<{ default: AppManifest }>('../apps/*/manifest.ts', { eager: true });

export const apps: AppManifest[] = Object.values(modules)
  .map((m) => m.default)
  .sort((a, b) => a.name.localeCompare(b.name));

const byId = new Map(apps.map((a) => [a.id, a]));

export function getApp(id: string): AppManifest | undefined {
  return byId.get(id);
}

/** Resolve a loose app name from a deep link (`?open=time-machine`, `?open=TimeMachine`, `?open=tomato`). */
export function findApp(query: string): AppManifest | undefined {
  const q = query.toLowerCase().replace(/[\s_-]/g, '');
  return apps.find((a) => a.id === q || a.name.toLowerCase().replace(/[\s_-]/g, '') === q);
}
