/**
 * Extra Islamic times the masjid does not publish. Pure: no Date.now().
 *
 * Conventions (not rulings; all configurable by the caller):
 * - Sunrise, solar noon and sunset come from adhan for the masjid coordinates and the
 *   masjid-local date D. The calculation method does not affect them.
 * - Duha starts at (masjid sunrise for D, else calculated sunrise) + duhaOffsetMinutes.
 * - Night, 'maghrib-fajr': Maghrib of D to Fajr of D+1 (masjid times).
 *   Night, 'sunset-sunrise': calculated sunset of D to calculated sunrise of D+1.
 * - Islamic midnight = start + (end - start) / 2; last third begins at start + 2/3 of the night.
 *   Arithmetic is on absolute instants, so DST changes inside the night are handled.
 * - If a required input is missing, midnight and lastThird are null. We never guess.
 */
import { CalculationMethod, Coordinates, PrayerTimes } from 'adhan';

import { addLocalDays } from './time';
import type { ResolvedDay } from './types';

export type NightConvention = 'maghrib-fajr' | 'sunset-sunrise';

export interface ExtraTimes {
  sunriseCalculated: Date;
  solarNoon: Date;
  sunsetCalculated: Date;
  duha: Date | null;
  midnight: Date | null;
  lastThird: Date | null;
}

export interface ExtraTimesInput {
  today: ResolvedDay;
  tomorrow: ResolvedDay | null;
  latitude: number;
  longitude: number;
  timeZone: string;
  duhaOffsetMinutes: number;
  nightConvention: NightConvention;
}

const MINUTE_MS = 60_000;

function sunTimes(date: string, latitude: number, longitude: number) {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  // adhan reads the calendar date from local components, so build it from the masjid's
  // y/m/d; the result does not depend on the machine's time zone.
  const pt = new PrayerTimes(
    new Coordinates(latitude, longitude),
    new Date(y, m - 1, d),
    CalculationMethod.NorthAmerica(),
  );
  return { sunrise: pt.sunrise, noon: pt.dhuhr, sunset: pt.maghrib };
}

export function computeExtraTimes(input: ExtraTimesInput): ExtraTimes {
  const { today, tomorrow, latitude, longitude, duhaOffsetMinutes, nightConvention } = input;
  const sun = sunTimes(today.date, latitude, longitude);

  const sunrise = today.athan.sunrise ?? sun.sunrise;
  const duha = new Date(sunrise.getTime() + duhaOffsetMinutes * MINUTE_MS);

  let start: Date | null = null;
  let end: Date | null = null;
  if (nightConvention === 'maghrib-fajr') {
    start = today.athan.maghrib;
    end = tomorrow?.athan.fajr ?? null;
  } else {
    start = sun.sunset;
    end = sunTimes(addLocalDays(today.date, 1), latitude, longitude).sunrise;
  }

  let midnight: Date | null = null;
  let lastThird: Date | null = null;
  if (start && end && end.getTime() > start.getTime()) {
    const s = start.getTime();
    const len = end.getTime() - s;
    midnight = new Date(s + len / 2);
    lastThird = new Date(s + (2 * len) / 3);
  }

  return {
    sunriseCalculated: sun.sunrise,
    solarNoon: sun.noon,
    sunsetCalculated: sun.sunset,
    duha,
    midnight,
    lastThird,
  };
}
