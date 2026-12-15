import { lazy } from 'react';
import type { AppManifest } from '@/os/types';

export default {
  id: 'flashcards',
  name: 'Flashcards',
  icon: 'cards',
  description:
    'Alex’s interview prep flashcards: each LeetCode problem with the mistakes made on it. Private: the cards open only with Alex’s passkey.',
  component: lazy(() => import('./Flashcards')),
  defaultSize: { w: 980, h: 760 },
  minSize: { w: 360, h: 480 },
  solidBody: true,
  memory: 80,
} satisfies AppManifest;
