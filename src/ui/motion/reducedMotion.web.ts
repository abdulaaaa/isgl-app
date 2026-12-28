/** Web: asks the browser, so the first download needs no Reanimated. Read once, as Reanimated does. */
export function useReducedMotion(): boolean {
  reduced ??= window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  return reduced;
}

let reduced: boolean | undefined;
