import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { apps } from '../registry';
import { persistStorage } from '../store/storage';
import { defaultLayout, reconcile, type FormFactor, type Layout } from './model';

const visibleAppIds = () => apps.filter((a) => !a.hidden).map((a) => a.id);

interface LayoutState {
  /** Each form factor keeps its own arrangement, like separate devices. */
  layouts: Partial<Record<FormFactor, Layout>>;
  get: (ff: FormFactor) => Layout;
  put: (ff: FormFactor, l: Layout) => void;
  reset: () => void;
}

export const useLayout = create<LayoutState>()(
  persist(
    (set, get) => ({
      layouts: {},
      get: (ff) => reconcile(get().layouts[ff] ?? defaultLayout(visibleAppIds()), visibleAppIds()),
      put: (ff, l) => set({ layouts: { ...get().layouts, [ff]: l } }),
      reset: () => set({ layouts: {} }),
    }),
    { name: 'alexos.layout', storage: persistStorage, partialize: (s) => ({ layouts: s.layouts }) },
  ),
);
