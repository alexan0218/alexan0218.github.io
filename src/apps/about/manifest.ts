import { lazy } from 'react';
import type { AppManifest } from '@/os/types';

export default {
  id: 'about',
  name: 'About',
  icon: 'about',
  description: 'Who Alex is, what he has worked on, and where to find him.',
  component: lazy(() => import('./About')),
  defaultSize: { w: 720, h: 520 },
  memory: 60,
  minSize: { w: 380, h: 360 },
} satisfies AppManifest;
