import { lazy } from 'react';
import type { AppManifest } from '@/os/types';

export default {
  id: 'timemachine',
  name: 'Time Machine',
  icon: 'timemachine',
  description: 'Browse the 2019 version of this site.',
  component: lazy(() => import('./TimeMachine')),
  defaultSize: { w: 1040, h: 680 },
  memory: 180,
  minSize: { w: 420, h: 360 },
} satisfies AppManifest;
