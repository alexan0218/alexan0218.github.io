import { lazy } from 'react';
import type { AppManifest } from '@/os/types';

export default {
  id: 'settings',
  name: 'Settings',
  icon: 'settings',
  description: 'Wallpaper, accent color, glass and motion.',
  component: lazy(() => import('./Settings')),
  defaultSize: { w: 620, h: 560 },
  memory: 40,
  minSize: { w: 360, h: 380 },
} satisfies AppManifest;
