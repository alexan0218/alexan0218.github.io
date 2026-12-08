import { lazy } from 'react';
import type { AppManifest } from '@/os/types';

export default {
  id: 'levels',
  name: 'Levels',
  icon: 'levels',
  description: 'Support and resistance radar: scored price zones for a watchlist, refreshed every US trading day.',
  component: lazy(() => import('./Levels')),
  defaultSize: { w: 1140, h: 760 },
  minSize: { w: 360, h: 480 },
  solidBody: true,
  memory: 140,
} satisfies AppManifest;
