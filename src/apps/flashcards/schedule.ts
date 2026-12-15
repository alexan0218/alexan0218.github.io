/**
 * When each card comes back. Simple spaced repetition by whole days:
 *   Forgot → tomorrow.   Shaky → the same gap again (at least a day).   Got it → 3 days, then double.
 * A card is due from local midnight of its due day. Cards never reviewed are due now.
 */
export type Grade = 'forgot' | 'shaky' | 'gotit';
export const GRADES: Grade[] = ['forgot', 'shaky', 'gotit'];
export const GRADE_LABEL: Record<Grade, string> = { forgot: 'Forgot', shaky: 'Shaky', gotit: 'Got it' };

export interface CardState {
  /** Days until the card is due again after its latest review. */
  interval: number;
  /** Local midnight of the due day, ms epoch. */
  due: number;
  /** Latest review, ms epoch. */
  last: number;
  reviews: number;
  lapses: number;
  grade: Grade;
}

export const MAX_INTERVAL = 90;
const DAY = 86_400_000;

/** Local midnight of the day `days` after the day containing `now`. */
export function dayStart(now: number, days = 0): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

export function nextInterval(prev: CardState | undefined, grade: Grade): number {
  const gap = prev?.interval ?? 0;
  if (grade === 'forgot') return 1;
  if (grade === 'shaky') return Math.max(1, gap);
  return Math.min(MAX_INTERVAL, gap < 3 ? 3 : gap * 2);
}

export function review(prev: CardState | undefined, grade: Grade, now: number): CardState {
  const interval = nextInterval(prev, grade);
  return {
    interval,
    due: dayStart(now, interval),
    last: now,
    reviews: (prev?.reviews ?? 0) + 1,
    lapses: (prev?.lapses ?? 0) + (grade === 'forgot' ? 1 : 0),
    grade,
  };
}

export const isDue = (s: CardState | undefined, now: number) => !s || s.due <= now;

/** "today", "tomorrow", "in 5 days" */
export function dueLabel(s: CardState | undefined, now: number): string {
  if (isDue(s, now)) return 'due';
  const days = Math.round((s!.due - dayStart(now)) / DAY);
  return days <= 1 ? 'tomorrow' : `in ${days} days`;
}

/** "1 day", "3 days" for the grade buttons. */
export const intervalLabel = (days: number) => (days === 1 ? '1 day' : `${days} days`);
