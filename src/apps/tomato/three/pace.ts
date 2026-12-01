/**
 * Render pacing. The scene draws at half rate while nothing much moves (a slow sway), and at full rate for a
 * while after anything calls `wake` (a drag, a drop, the harvest). Saves a weak GPU most of its work.
 */
let awakeUntil = 0;

export const wake = (ms = 1200) => {
  awakeUntil = Math.max(awakeUntil, performance.now() + ms);
};

export const awake = () => performance.now() < awakeUntil;
