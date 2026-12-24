/** Named moon phases from the suncalc phase fraction. Pure. */

export type MoonPhaseName =
  | 'New moon'
  | 'Waxing crescent'
  | 'First quarter'
  | 'Waxing gibbous'
  | 'Full moon'
  | 'Waning gibbous'
  | 'Last quarter'
  | 'Waning crescent';

/** About one day of the 29.53 day cycle, as a fraction. */
const WINDOW = 1 / 29.53;

/** suncalc phase 0..1: 0 new, .25 first quarter, .5 full, .75 last quarter. */
export function moonPhaseName(phase: number): MoonPhaseName {
  const p = ((phase % 1) + 1) % 1;
  if (p <= WINDOW || p >= 1 - WINDOW) return 'New moon';
  if (Math.abs(p - 0.25) <= WINDOW) return 'First quarter';
  if (Math.abs(p - 0.5) <= WINDOW) return 'Full moon';
  if (Math.abs(p - 0.75) <= WINDOW) return 'Last quarter';
  if (p < 0.25) return 'Waxing crescent';
  if (p < 0.5) return 'Waxing gibbous';
  if (p < 0.75) return 'Waning gibbous';
  return 'Waning crescent';
}

export function moonSummary(
  phase: number,
  illumination: number,
): { name: MoonPhaseName; percentLit: number; a11y: string } {
  const name = moonPhaseName(phase);
  const percentLit = Math.round(Math.min(1, Math.max(0, illumination)) * 100);
  return { name, percentLit, a11y: `${name} moon, ${percentLit} percent lit` };
}
