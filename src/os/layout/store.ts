import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistStorage } from '../store/storage';
import type { FormFactor, Layout, LegacyLayout } from './model';

interface LayoutState {
  /** Each form factor keeps its own arrangement, like separate devices. Older visits may hold a LegacyLayout. */
  layouts: Partial<Record<FormFactor, Layout | LegacyLayout>>;
  put: (ff: FormFactor, l: Layout) => void;
  reset: () => void;
}

export const useLayout = create<LayoutState>()(
  persist(
    (set, get) => ({
      layouts: {},
      put: (ff, l) => set({ layouts: { ...get().layouts, [ff]: l } }),
      reset: () => set({ layouts: {} }),
    }),
    { name: 'alexos.layout', storage: persistStorage, partialize: (s) => ({ layouts: s.layouts }) },
  ),
);
