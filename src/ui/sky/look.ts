// What the sky shows, for both renderers: Skia on phones (Sky.tsx) and canvas on the web
// (Sky.web.tsx). No React and no Skia.
import type { SkyState } from '../../domain/sky';
import type { Weather } from '../../domain/weather';
import { MAX_CONTENT_WIDTH } from '../tabs';
import type { Palette, SkyPhase } from '../theme';
import { placeMoon, skyMoonRadius, sunPosition, type Point } from './geometry';
import { lookForWeather } from './weatherLook';

/** Length of the shared clock loop. Twinkle cycles are whole numbers per loop. */
export const SKY_CLOCK_MS = 120_000;
/** The clock is written at most every 50 ms (about 20 fps). */
export const SKY_TICK_MS = 50;

const STAR_LEVEL: Record<SkyPhase, number> = {
  preDawn: 0.9,
  fajrTwilight: 0.4,
  sunrise: 0,
  morning: 0,
  midday: 0,
  afternoon: 0,
  goldenHour: 0,
  sunset: 0,
  eveningTwilight: 0.3,
  night: 1,
  lastThird: 1,
};

export const MOON_THROUGH_CLOUD = 0.3;

export type Look = {
  palette: Palette;
  stars: number;
  sun: number;
  moon: number;
  cover: number;
  tone: 'light' | 'grey' | 'dark';
  rain: number;
  snow: number;
  fog: number;
  lightning: number;
};

export const sameLook = (a: Look, b: Look) =>
  a.palette === b.palette &&
  a.stars === b.stars &&
  a.sun === b.sun &&
  a.moon === b.moon &&
  a.cover === b.cover &&
  a.tone === b.tone &&
  a.rain === b.rain &&
  a.snow === b.snow &&
  a.fog === b.fog &&
  a.lightning === b.lightning;

/** Which of the sets of colours below goes with a palette. */
export const toneOf = (p: Palette) =>
  p.blackAndGold ? 'gold' : p.scheme === 'dark' ? 'night' : 'day';

export const CLOUD_TONES = {
  day: { light: '#FFFFFF', grey: '#9AA3B2', dark: '#4A5163' },
  night: { light: '#8E9AB8', grey: '#4B5470', dark: '#262C40' },
  gold: { light: '#5A4622', grey: '#40331C', dark: '#2A2216' },
} as const;
export const RAIN_COLOR = { day: '#5B6B85', night: '#AFC3E6', gold: '#CFB991' } as const;
export const SNOW_COLOR = { day: '#FFFFFF', night: '#E8EEFA', gold: '#F3E9CF' } as const;

export type Scene = {
  look: Look;
  sun: Point;
  moon: Point;
  radius: number;
  moonRadius: number;
};

export function sceneFor(
  { sun, moon, phase }: SkyState,
  palette: Palette,
  weather: Weather | null,
  width: number,
  height: number,
): Scene {
  // The dark appearance by day is plain dark: a bright sun would shine through the cards and hide
  // the times on them.
  const darkByDay = palette.scheme === 'dark' && sun.aboveHorizon;
  const wl = lookForWeather(weather, darkByDay ? 'night' : phase);
  const moonUp = moon.aboveHorizon && !sun.aboveHorizon;
  // Under heavy cloud the moon glows faintly through instead of vanishing, so its phase still shows.
  const clouded = wl.cloudCover > 0.85 ? MOON_THROUGH_CLOUD : 1;
  const moonRadius = skyMoonRadius(width, height);
  const moonPos = placeMoon(moon.altitudeDeg, moonRadius, width, height, MAX_CONTENT_WIDTH);
  return {
    look: {
      palette,
      stars: STAR_LEVEL[phase] * wl.dimStars,
      sun: sun.aboveHorizon && !darkByDay && !wl.hideSun ? 1 : 0,
      moon: moonUp && moonPos.where === 'beside' ? clouded : 0,
      cover: wl.cloudCover,
      // The pale clouds would hide the times too.
      tone: darkByDay && wl.cloudTone === 'light' ? 'grey' : wl.cloudTone,
      rain: wl.rain,
      snow: wl.snow,
      fog: wl.fog,
      lightning: wl.lightning,
    },
    sun: sunPosition(sun.dayProgress, sun.altitudeDeg, width, height),
    moon: moonPos,
    radius: Math.min(width, height) * 0.24,
    moonRadius,
  };
}
