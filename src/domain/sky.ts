/**
 * Sky state model: sun/moon position, a visual "phase" of the sky, and the
 * palette that goes with it.
 *
 * The altitude thresholds below (-0.833 horizon with refraction, 6 civil,
 * -12 nautical, -18 astronomical twilight) are VISUAL conventions used to
 * decide how the sky should look. They are not fiqh: prayer times always come
 * from the masjid, never from this module. The masjid's Fajr (if supplied) only
 * nudges the visual phase so the sky agrees with the schedule on screen.
 *
 * Pure: `now` is always passed in.
 */
import { getMoonIllumination, getMoonPosition, getMoonTimes, getPosition, getTimes } from 'suncalc';

import { MASJID } from '../config/masjid';
import { skyPalettes, type Palette, type SkyPhase } from '../ui/theme/palettes';
import { localDateOf, wallTimeToInstant } from './time';

export interface SkyInput {
  now: Date;
  latitude: number;
  longitude: number;
  /** Today's Fajr athan (masjid), if known. */
  fajr?: Date | null;
  /** Start of the last third of the current night, if known. */
  lastThird?: Date | null;
}

export interface SkyState {
  phase: SkyPhase;
  sun: {
    altitudeDeg: number;
    azimuthDeg: number;
    aboveHorizon: boolean;
    /** 0 at sunrise to 1 at sunset; null at night. */
    dayProgress: number | null;
  };
  moon: {
    altitudeDeg: number;
    azimuthDeg: number;
    aboveHorizon: boolean;
    illumination: number;
    phase: number;
    waxing: boolean;
    rise: Date | null;
    set: Date | null;
    astronomical: true;
  };
  /** Best-effort (1 minute resolution) next instant the phase changes. */
  nextPhaseChangeAt: Date | null;
}

const HORIZON = -0.833;
const HOUR = 3_600_000;

export function paletteForPhase(phase: SkyPhase): Palette {
  return skyPalettes[phase];
}

interface DayInfo {
  solarNoon: Date;
  sunrise: Date | null;
  sunset: Date | null;
  utcOffsetMin: number;
  refDate: Date;
}

const dayCache = new Map<string, DayInfo>();

function dayInfo(now: Date, lat: number, lng: number): DayInfo {
  const key = `${localDateOf(now, MASJID.timeZone)}|${lat}|${lng}`;
  const hit = dayCache.get(key);
  if (hit) return hit;
  const date = key.split('|')[0]!;
  const noonLocal = wallTimeToInstant(date, '12:00', MASJID.timeZone);
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const utcOffsetMin = Math.round((Date.UTC(y, m - 1, d, 12) - noonLocal.getTime()) / 60000);
  const t = getTimes(noonLocal, lat, lng, 0, utcOffsetMin);
  const info: DayInfo = {
    solarNoon: t.solarNoon,
    sunrise: t.sunrise,
    sunset: t.sunset,
    utcOffsetMin,
    refDate: noonLocal,
  };
  if (dayCache.size > 8) dayCache.clear();
  dayCache.set(key, info);
  return info;
}

function phaseAt(input: SkyInput): { phase: SkyPhase; altitudeDeg: number; azimuthDeg: number } {
  const { now, latitude, longitude, fajr, lastThird } = input;
  const pos = getPosition(now, latitude, longitude);
  const alt = pos.altitude;
  const { solarNoon } = dayInfo(now, latitude, longitude);
  const t = now.getTime();
  const noon = solarNoon.getTime();
  const rising = t < noon;
  const done = (phase: SkyPhase) => ({ phase, altitudeDeg: alt, azimuthDeg: pos.azimuth });

  if (alt < -18) {
    if (rising && lastThird && t >= lastThird.getTime() && (!fajr || t < fajr.getTime())) {
      return done('lastThird');
    }
    if (rising && fajr && t >= fajr.getTime()) return done('fajrTwilight');
    return done('night');
  }
  if (Math.abs(t - noon) <= HOUR) return done('midday');
  if (rising) {
    if (alt < HORIZON) {
      if (fajr && t >= fajr.getTime()) return done('fajrTwilight');
      return done(alt < -12 ? 'preDawn' : 'fajrTwilight');
    }
    return done(alt < 6 ? 'sunrise' : 'morning');
  }
  if (alt >= 15) return done('afternoon');
  if (alt >= 6) return done('goldenHour');
  if (alt >= HORIZON) return done('sunset');
  return done('eveningTwilight');
}

export function getSkyState(input: SkyInput): SkyState {
  const { now, latitude, longitude } = input;
  const { phase, altitudeDeg, azimuthDeg } = phaseAt(input);
  const day = dayInfo(now, latitude, longitude);
  const aboveHorizon = altitudeDeg >= HORIZON;

  let dayProgress: number | null = null;
  if (aboveHorizon && day.sunrise && day.sunset) {
    const a = day.sunrise.getTime();
    const b = day.sunset.getTime();
    dayProgress = Math.min(1, Math.max(0, (now.getTime() - a) / (b - a)));
  }

  const mp = getMoonPosition(now, latitude, longitude);
  const mi = getMoonIllumination(now);
  const mt = getMoonTimes(day.refDate, latitude, longitude, day.utcOffsetMin);

  // Best-effort scan for the next phase change.
  let nextPhaseChangeAt: Date | null = null;
  const end = now.getTime() + 24 * HOUR;
  for (let t = now.getTime() + 60_000; t <= end; t += 60_000) {
    if (phaseAt({ ...input, now: new Date(t) }).phase !== phase) {
      nextPhaseChangeAt = new Date(t);
      break;
    }
  }

  return {
    phase,
    sun: { altitudeDeg, azimuthDeg, aboveHorizon, dayProgress },
    moon: {
      altitudeDeg: mp.altitude,
      azimuthDeg: mp.azimuth,
      aboveHorizon: mp.altitude >= 0,
      illumination: mi.fraction,
      phase: mi.phase,
      waxing: mi.waxing,
      rise: mt.rise ?? null,
      set: mt.set ?? null,
      astronomical: true,
    },
    nextPhaseChangeAt,
  };
}
