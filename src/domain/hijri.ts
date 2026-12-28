import { toGregorian, toHijri } from 'hijri-converter';
import type { ResolvedHijri } from './types';
import { addLocalDays } from './time';

export const HIJRI_MONTHS: readonly string[] = [
  'Muharram',
  'Safar',
  'Rabi al-Awwal',
  'Rabi al-Thani',
  'Jumada al-Awwal',
  'Jumada al-Thani',
  'Rajab',
  "Sha'ban",
  'Ramadan',
  'Shawwal',
  "Dhul-Qa'dah",
  'Dhul-Hijjah',
];

export interface HijriDate extends ResolvedHijri {
  source: 'masjid' | 'calculated';
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

function clampOffset(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(-2, Math.min(2, Math.round(n)));
}

function squash(s: string): string {
  return s.toLowerCase().replace(/[^a-z]/g, '');
}

/** Map a masjid-supplied month name onto HIJRI_MONTHS when it matches ignoring case/punctuation. */
function normalizeMonthName(name: string): string {
  const key = squash(name);
  return HIJRI_MONTHS.find((m) => squash(m) === key) ?? name;
}

export function calculateHijri(date: string, offsetDays: number): HijriDate {
  const shifted = addLocalDays(date, clampOffset(offsetDays));
  const [y, m, d] = shifted.split('-').map(Number) as [number, number, number];
  const { hy, hm, hd } = toHijri(y, m, d);
  return {
    day: hd,
    month: hm,
    monthName: HIJRI_MONTHS[hm - 1] ?? String(hm),
    year: hy,
    source: 'calculated',
  };
}

export function hijriToGregorian(
  y: number,
  m: number,
  d: number,
  offsetDays: number,
): string | null {
  if (![y, m, d].every(Number.isInteger) || m < 1 || m > 12 || d < 1 || d > 30) return null;
  try {
    const { gy, gm, gd } = toGregorian(y, m, d);
    if (!Number.isFinite(gy) || !Number.isFinite(gm) || !Number.isFinite(gd)) return null;
    const back = toHijri(gy, gm, gd);
    if (back.hy !== y || back.hm !== m || back.hd !== d) return null;
    return addLocalDays(`${pad(gy, 4)}-${pad(gm)}-${pad(gd)}`, -clampOffset(offsetDays));
  } catch {
    return null;
  }
}

/** Move a masjid-supplied date by whole days, or null when it is outside the conversion table. */
function shiftHijri(h: ResolvedHijri, days: number): HijriDate | null {
  const date = hijriToGregorian(h.year, h.month, h.day, 0);
  if (date) return calculateHijri(date, days);
  // The masjid can sight a 30th day in a month our table gives 29: count from the 29th instead.
  // Moving forward skips no day (the table goes straight to the 1st); moving back lands one later.
  const last = h.day === 30 ? hijriToGregorian(h.year, h.month, 29, 0) : null;
  return last ? calculateHijri(last, days > 0 ? days : days + 1) : null;
}

/**
 * The Hijri date to show. The masjid's own date is the starting point where it has one, our
 * calculation otherwise; the user's adjustment moves either. An adjusted date is no longer the
 * masjid's, so it counts as calculated.
 */
export function hijriFor(
  date: string,
  masjid: ResolvedHijri | null,
  offsetDays: number,
): HijriDate {
  if (!masjid) return calculateHijri(date, offsetDays);
  const shifted = clampOffset(offsetDays) === 0 ? null : shiftHijri(masjid, offsetDays);
  return (
    shifted ?? { ...masjid, monthName: normalizeMonthName(masjid.monthName), source: 'masjid' }
  );
}

export function hijriMonthGrid(
  y: number,
  m: number,
  offsetDays: number,
): { date: string; hijriDay: number }[] {
  const out: { date: string; hijriDay: number }[] = [];
  for (let d = 1; d <= 30; d++) {
    const date = hijriToGregorian(y, m, d, offsetDays);
    if (date === null) break;
    out.push({ date, hijriDay: d });
  }
  return out;
}

export function formatHijri(h: ResolvedHijri): string {
  return `${h.day} ${h.monthName} ${h.year}`;
}
