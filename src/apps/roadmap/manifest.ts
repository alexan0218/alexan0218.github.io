import { lazy } from 'react';
import type { AppManifest } from '@/os/types';

export default {
  id: 'roadmap',
  name: 'Roadmap',
  icon: 'roadmap',
  description:
    'LeetCode study roadmap: the 235 problems of Grind 75, Blind 75, Top Interview 150 and NeetCode 150 in 29 categories, with follow-ups. Progress stays in your browser.',
  component: lazy(() => import('./Roadmap')),
  defaultSize: { w: 1120, h: 740 },
  minSize: { w: 360, h: 480 },
  solidBody: true,
  memory: 90,
} satisfies AppManifest;
