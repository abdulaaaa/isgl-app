import { formatInTimeZone } from 'date-fns-tz';

import { MASJID } from '../config/masjid';
import { addLocalDays, localDateOf, monthOf, wallTimeToInstant } from '../domain/time';
import { demoScheduleEnabled } from './demoSource';

const DAY_MS = 86_400_000;
const FIRST = '2026-12-01';
/** Whole weeks, so weekdays (and Jumu'ah) stay right and tomorrow is always recorded too. */
const DAYS = 28;

/**
 * The demo only has times for December 2026. Any other moment becomes the same weekday and time
 * of day in that month, so the demo never opens on an empty page.
 */
export function demoTime(real: Date): Date {
  const date = localDateOf(real, MASJID.timeZone);
  if (monthOf(date) === monthOf(FIRST)) return real;
  const since = Math.round((Date.parse(date) - Date.parse(FIRST)) / DAY_MS);
  const day = addLocalDays(FIRST, ((since % DAYS) + DAYS) % DAYS);
  const minute = wallTimeToInstant(
    day,
    formatInTimeZone(real, MASJID.timeZone, 'HH:mm'),
    MASJID.timeZone,
  );
  return new Date(minute.getTime() + (real.getTime() % 60_000));
}

/** The time the prayer pages show: the real one, except in the demo. */
export const appNow = (): Date => (demoScheduleEnabled() ? demoTime(new Date()) : new Date());
