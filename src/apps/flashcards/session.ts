import { kindOf, type Deck } from './deck';
import { isDue, type CardState } from './schedule';

/** How many cards a review can have. */
export const SESSION_SIZES = [3, 5, 10] as const;

/**
 * Today's candidates: cards due now (never reviewed, or due on or before today). A card graded for
 * 3 days from now stays out until that day. First-try solves join only when `includeClean`.
 */
export function duePool(deck: Deck, cards: Record<string, CardState>, includeClean: boolean, now: number): string[] {
  return deck.problems.filter((p) => (includeClean || kindOf(p) !== 'clean') && isDue(cards[p.id], now)).map((p) => p.id);
}

/** A fresh random draw of up to `size` cards from the pool (Fisher–Yates on a copy). Every start draws again. */
export function pickSession(pool: readonly string[], size: number, random: () => number = Math.random): string[] {
  const a = [...pool];
  const n = Math.min(size, a.length);
  for (let i = 0; i < n; i++) {
    const j = i + Math.floor(random() * (a.length - i));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}

export interface SizeOption {
  size: number;
  enabled: boolean;
  /** "3 cards", or "All 2" when fewer than the smallest size are due. */
  label: string;
}

/** The size choices for a pool of `due` cards: sizes larger than what's due are shown but disabled. */
export function sizeOptions(due: number): SizeOption[] {
  if (due <= 0) return [];
  if (due < SESSION_SIZES[0]) return [{ size: due, enabled: true, label: `All ${due}` }];
  return SESSION_SIZES.map((size) => ({ size, enabled: size <= due, label: `${size} cards` }));
}
