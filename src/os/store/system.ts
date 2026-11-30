import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistStorage } from './storage';

export const WALLPAPERS = [
  { id: 'tokyo-night', name: 'Tokyo at night', place: 'Tokyo, 2017' },
  { id: 'tokyo-sunset', name: 'Odaiba sunset', place: 'Tokyo, 2017' },
  { id: 'la-dusk', name: 'Pacific dusk', place: 'Los Angeles, 2017' },
  { id: 'antelope', name: 'Antelope Canyon', place: 'Arizona, 2017' },
  { id: 'caribbean', name: 'Caribbean water', place: 'Caribbean, 2018' },
  { id: 'fireworks', name: 'Fireworks', place: 'Orlando, 2019' },
] as const;

export const ACCENTS = [
  { id: 'amber', name: 'Streetlight', hex: '#FFB23E' },
  { id: 'neon', name: 'Neon pink', hex: '#FF6FB5' },
  { id: 'cyan', name: 'Harbor cyan', hex: '#4FD8EB' },
  { id: 'lime', name: 'Signal green', hex: '#A6E35B' },
  { id: 'violet', name: 'Violet', hex: '#A98BFF' },
] as const;

export type WallpaperId = (typeof WALLPAPERS)[number]['id'];
export type AccentId = (typeof ACCENTS)[number]['id'];

interface SystemState {
  wallpaper: WallpaperId;
  accent: AccentId;
  /** 0 = most see-through, 1 = most solid. */
  glass: number;
  reduceMotion: boolean;
  visited: boolean;
  /** Not persisted: admin session expiry (ms epoch). */
  adminUntil: number;
  /** Not persisted: home screen jiggle mode. */
  editing: boolean;
  set: (p: Partial<Omit<SystemState, 'set'>>) => void;
}

export const ADMIN_SESSION_MS = 30 * 60 * 1000;

export const useSystem = create<SystemState>()(
  persist(
    (set) => ({
      wallpaper: 'tokyo-night',
      accent: 'amber',
      glass: 0.3,
      reduceMotion: false,
      visited: false,
      adminUntil: 0,
      editing: false,
      set: (p) => set(p),
    }),
    {
      name: 'alexos.system',
      storage: persistStorage,
      partialize: (s) => ({ wallpaper: s.wallpaper, accent: s.accent, glass: s.glass, reduceMotion: s.reduceMotion, visited: s.visited }),
    },
  ),
);

export const isAdmin = (s: { adminUntil: number }) => s.adminUntil > Date.now();
