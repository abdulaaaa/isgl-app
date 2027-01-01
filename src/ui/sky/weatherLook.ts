import type { Weather, WeatherIntensity } from '../../domain/weather';
import { compositeOver, contrastRatio, type Palette, type SkyPhase } from '../theme';
import { intensityLevel } from './weather/particles';

export type WeatherLook = {
  cloudCover: number;
  cloudTone: 'light' | 'grey' | 'dark';
  rain: number;
  snow: number;
  fog: number;
  lightning: number;
  hideSun: boolean;
  /** 0..1 multiplier on the star level. */
  dimStars: number;
};

/** Decorative fair-weather clouds by phase (what the sky showed before weather existed). */
const FAIR_CLOUDS: Record<SkyPhase, number> = {
  preDawn: 0,
  fajrTwilight: 0,
  sunrise: 0.7,
  morning: 1,
  midday: 1,
  afternoon: 1,
  goldenHour: 0.8,
  sunset: 0.6,
  eveningTwilight: 0,
  night: 0,
  lastThird: 0,
};

/** Cloud deck cover used for fair-weather decoration (a few light puffs). */
const FAIR_COVER = 0.3;

export function lookForWeather(w: Weather | null, phase: SkyPhase): WeatherLook {
  const fair = FAIR_CLOUDS[phase] > 0;
  const base: WeatherLook = {
    cloudCover: fair ? FAIR_COVER * FAIR_CLOUDS[phase] : 0,
    cloudTone: 'light',
    rain: 0,
    snow: 0,
    fog: 0,
    lightning: 0,
    hideSun: false,
    dimStars: 1,
  };
  if (!w) return base;
  const i = intensityLevel(w.intensity);
  const cover = Math.min(1, Math.max(0, w.cloudCover));
  switch (w.condition) {
    case 'clear':
      return { ...base, cloudCover: Math.min(base.cloudCover, cover || base.cloudCover) };
    case 'partlyCloudy':
      return { ...base, cloudCover: Math.max(0.35, cover), cloudTone: 'light', dimStars: 0.6 };
    case 'overcast':
      return {
        ...base,
        cloudCover: Math.max(0.9, cover),
        cloudTone: 'grey',
        hideSun: true,
        dimStars: 0.1,
      };
    case 'fog':
      return { ...base, cloudCover: 0.4, cloudTone: 'grey', fog: i, hideSun: true, dimStars: 0.1 };
    case 'drizzle':
      return {
        ...base,
        cloudCover: Math.max(0.8, cover),
        cloudTone: 'grey',
        rain: i * 0.5,
        hideSun: true,
        dimStars: 0.1,
      };
    case 'rain':
      return {
        ...base,
        cloudCover: Math.max(0.9, cover),
        cloudTone: 'dark',
        rain: i,
        hideSun: true,
        dimStars: 0.1,
      };
    case 'snow':
      return {
        ...base,
        cloudCover: Math.max(0.8, cover),
        cloudTone: 'grey',
        snow: i,
        hideSun: true,
        dimStars: 0.15,
      };
    case 'thunder':
      return {
        ...base,
        cloudCover: 1,
        cloudTone: 'dark',
        rain: Math.max(0.65, i),
        lightning: i,
        hideSun: true,
        dimStars: 0,
      };
  }
}

// ---- palette -------------------------------------------------------------------------------

type Rgb = [number, number, number];

const toRgb = (hex: string): Rgb => {
  const h = hex.replace('#', '').slice(0, 6);
  return [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16)) as Rgb;
};
const toHex = (c: Rgb) =>
  '#' +
  c
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')
    .toUpperCase();
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const lumaGrey = (c: Rgb): Rgb => {
  const y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  return [y, y, y];
};

type Recipe = { grey: number; toward?: { color: string; amount: number } };

const RECIPES: Partial<Record<Weather['condition'], Recipe>> = {
  overcast: { grey: 0.45 },
  fog: { grey: 0.45 },
  drizzle: { grey: 0.5 },
  rain: { grey: 0.55 },
  thunder: { grey: 0.6, toward: { color: '#1B2336', amount: 0.35 } },
  snow: { grey: 0.5, toward: { color: '#DDE5F0', amount: 0.3 } },
};

const INTENSITY_SCALE: Record<WeatherIntensity, number> = { light: 0.75, moderate: 0.9, heavy: 1 };

function tint(hex: string, r: Recipe, strength: number, night: boolean): string {
  const c = toRgb(hex);
  let out = mix(c, lumaGrey(c), r.grey * strength);
  if (r.toward) {
    // At night the "toward" target for snow is a lifted slate rather than white.
    const target = night && r.toward.color === '#DDE5F0' ? '#3A4663' : r.toward.color;
    out = mix(out, toRgb(target), r.toward.amount * strength);
  }
  return toHex(out);
}

function colorHolds(p: Palette, under: string, withGlass: boolean): boolean {
  if (contrastRatio(p.ink, under) < 4.5 || contrastRatio(p.inkMuted, under) < 4.5) return false;
  if (!withGlass) return true;
  for (const fill of [p.glass, p.glassStrong]) {
    const seen = compositeOver(fill, under);
    if (contrastRatio(p.ink, seen) < 4.5 || contrastRatio(p.inkMuted, seen) < 4.5) return false;
  }
  return true;
}

/** Nudge a sky colour toward white (light scheme) or black until ink reads on it. */
function clampForInk(p: Palette, color: string, withGlass: boolean): string {
  const end: Rgb = p.scheme === 'light' ? [255, 255, 255] : [0, 0, 0];
  const base = toRgb(color);
  for (let t = 0; t <= 1.0001; t += 0.05) {
    const c = toHex(mix(base, end, t));
    if (colorHolds(p, c, withGlass)) return c;
  }
  return toHex(end);
}

export function applyWeatherToPalette(p: Palette, w: Weather | null): Palette {
  const recipe = w ? RECIPES[w.condition] : undefined;
  if (!w || !recipe || p.blackAndGold) return p;
  const night = p.scheme === 'dark';
  const s = INTENSITY_SCALE[w.intensity];
  const skyTop = clampForInk(p, tint(p.skyTop, recipe, s, night), true);
  const skyBottom = clampForInk(p, tint(p.skyBottom, recipe, s, night), true);
  const background = p.background === p.skyBottom ? skyBottom : clampForInk(p, p.background, false);
  return { ...p, name: `${p.name}+${w.condition}`, skyTop, skyBottom, background };
}
