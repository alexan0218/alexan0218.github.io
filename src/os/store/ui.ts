import { create } from 'zustand';

/** Short-lived OS UI state that isn't saved: the app switcher and a one-line notice. */
interface UiState {
  switcher: boolean;
  /** Horizontal scroll of the switcher's card row, in px (0 or negative). */
  scrollX: number;
  notice: { id: number; text: string } | null;
  setSwitcher: (open: boolean) => void;
  setScrollX: (x: number) => void;
  notify: (text: string) => void;
}

let timer: ReturnType<typeof setTimeout> | null = null;

export const useUi = create<UiState>()((set) => ({
  switcher: false,
  scrollX: 0,
  notice: null,
  setSwitcher: (open) => set({ switcher: open, scrollX: 0 }),
  setScrollX: (x) => set({ scrollX: x }),
  notify: (text) => {
    if (timer) clearTimeout(timer);
    set({ notice: { id: Date.now(), text } });
    timer = setTimeout(() => set({ notice: null }), 3200);
  },
}));
