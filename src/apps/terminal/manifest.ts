import { lazy } from 'react';
import type { AppManifest } from '@/os/types';

export default {
  id: 'terminal',
  name: 'Terminal',
  icon: 'terminal',
  accentIcon: true,
  requiresAdmin: true,
  description: 'Command line for the site owner. Unlocks with a passkey.',
  component: lazy(() => import('./Terminal')),
  defaultSize: { w: 760, h: 480 },
  memory: 90,
  minSize: { w: 360, h: 260 },
  multiInstance: true,
} satisfies AppManifest;
