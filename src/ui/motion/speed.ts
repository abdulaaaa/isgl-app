/** How long the small movements take, in milliseconds. Short enough never to keep anyone waiting. */
export const EXPAND_MS = 260;
export const TURN_MS = 220;
export const SWIPE_MS = 320;
/** Starts fast and settles gently, like something with weight. */
export const EASE = [0.22, 0.8, 0.24, 1] as const;
export const CSS_EASE = `cubic-bezier(${EASE.join(', ')})`;
