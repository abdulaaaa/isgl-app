/** How far the campus behind the masjid rises while the page is scrolled to its end. */
export const FAR_RISE = 18;
/** The trees are redrawn at most this often: a slow sway needs no more. */
export const SWAY_TICK_MS = 50;
/** One full round of the wind. Both waves below fit into it a whole number of times. */
export const SWAY_LOOP_MS = 24_000;

/**
 * How far the trees lean, as the tangent of the angle: mostly one way, with uneven gusts.
 * `lag` (0 to 1) keeps two rows of trees out of step.
 */
export function lean(ms: number, lag: number): number {
  'worklet';
  const turn = 2 * Math.PI * (ms / SWAY_LOOP_MS + lag);
  return 0.03 + 0.026 * Math.sin(turn * 3) + 0.014 * Math.sin(turn * 7);
}

/** The far campus's offset when `remaining` px of the page are still below the window. */
export function farOffset(remaining: number, height: number): number {
  'worklet';
  if (height <= 0) return 0;
  return FAR_RISE * Math.min(Math.max(remaining / height, 0), 1);
}
