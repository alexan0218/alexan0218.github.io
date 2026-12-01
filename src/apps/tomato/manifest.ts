import { lazy } from 'react';
import type { AppManifest } from '@/os/types';
import { TomatoService, useTomatoProgress } from './Service';

export default {
  id: 'tomato',
  name: 'Tomato',
  icon: 'tomato',
  description: 'Focus timer. Grow a tomato on the vine and keep a jar of each day’s work.',
  component: lazy(() => import('./Tomato')),
  defaultSize: { w: 1000, h: 660 },
  memory: 420,
  minSize: { w: 380, h: 520 },
  solidBody: true,
  service: TomatoService,
  useProgress: useTomatoProgress,
} satisfies AppManifest;
