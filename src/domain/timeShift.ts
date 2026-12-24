// When a schedule change is worth telling someone about. Maghrib's Iqamah follows sunset and
// moves a minute most days; that drift is expected, so only a jump of a few minutes counts
// (Fajr 7:05 → 7:15 does, Maghrib 5:34 → 5:35 doesn't).
export const MIN_SHIFT_MINUTES = 5;

const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return h * 60 + m;
};

/** True when two "HH:mm" wall times differ by at least MIN_SHIFT_MINUTES. */
export function isNotableShift(from: string, to: string): boolean {
  return Math.abs(minutesOf(from) - minutesOf(to)) >= MIN_SHIFT_MINUTES;
}
