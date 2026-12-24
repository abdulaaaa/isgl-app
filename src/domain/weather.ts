// Pure weather model (no React). WMO weather codes as documented by Open-Meteo.

export type WeatherCondition =
  'clear' | 'partlyCloudy' | 'overcast' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'thunder';
export type WeatherIntensity = 'light' | 'moderate' | 'heavy';

export interface Weather {
  condition: WeatherCondition;
  intensity: WeatherIntensity;
  /** Freezing drizzle/rain (codes 56, 57, 66, 67): drawn as rain with an icy tint. */
  freezing: boolean;
  /** 0..1 */
  cloudCover: number;
  temperatureF: number;
  isDay: boolean;
  observedAt: Date;
}

type Classified = Pick<Weather, 'condition' | 'intensity' | 'freezing'>;

const L = 'light';
const M = 'moderate';
const H = 'heavy';

function c(condition: WeatherCondition, intensity: WeatherIntensity, freezing = false): Classified {
  return { condition, intensity, freezing };
}

const CODES: Record<number, Classified> = {
  0: c('clear', M),
  1: c('clear', M), // mainly clear: treated as clear
  2: c('partlyCloudy', M),
  3: c('overcast', M),
  45: c('fog', M),
  48: c('fog', M),
  51: c('drizzle', L),
  53: c('drizzle', M),
  55: c('drizzle', H),
  56: c('drizzle', L, true),
  57: c('drizzle', H, true),
  61: c('rain', L),
  63: c('rain', M),
  65: c('rain', H),
  66: c('rain', L, true),
  67: c('rain', H, true),
  71: c('snow', L),
  73: c('snow', M),
  75: c('snow', H),
  77: c('snow', L),
  80: c('rain', L),
  81: c('rain', M),
  82: c('rain', H),
  85: c('snow', L),
  86: c('snow', H),
  95: c('thunder', M),
  96: c('thunder', H),
  99: c('thunder', H),
};

export function classifyWeatherCode(code: number, cloudCover01: number): Classified {
  const known = CODES[code];
  if (known) return { ...known };
  const condition: WeatherCondition =
    cloudCover01 < 0.25 ? 'clear' : cloudCover01 < 0.7 ? 'partlyCloudy' : 'overcast';
  return c(condition, M);
}

const BASE_LABEL: Record<WeatherCondition, string> = {
  clear: 'Clear',
  partlyCloudy: 'Partly cloudy',
  overcast: 'Overcast',
  fog: 'Fog',
  drizzle: 'drizzle',
  rain: 'rain',
  snow: 'snow',
  thunder: 'Thunderstorm',
};

export function weatherLabel(w: Classified): string {
  const base = BASE_LABEL[w.condition];
  if (w.condition !== 'drizzle' && w.condition !== 'rain' && w.condition !== 'snow') return base;
  const prefix = w.freezing
    ? 'Freezing '
    : w.intensity === 'moderate'
      ? ''
      : `${cap(w.intensity)} `;
  const label = `${prefix}${base}`;
  return cap(label);
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const CONDITIONS: readonly WeatherCondition[] = [
  'clear',
  'partlyCloudy',
  'overcast',
  'fog',
  'drizzle',
  'rain',
  'snow',
  'thunder',
];
const CLOUD_FOR: Record<WeatherCondition, number> = {
  clear: 0.05,
  partlyCloudy: 0.5,
  overcast: 0.95,
  fog: 0.9,
  drizzle: 0.9,
  rain: 0.95,
  snow: 0.95,
  thunder: 1,
};

/** EXPO_PUBLIC_DEMO_WEATHER = condition, optionally ":light" / ":heavy". Invalid -> null. */
export function demoWeather(envValue: string | undefined, now: Date): Weather | null {
  if (!envValue) return null;
  const [name, suffix, ...rest] = envValue.trim().split(':');
  const condition = CONDITIONS.find((x) => x === name);
  if (!condition || rest.length > 0) return null;
  if (suffix !== undefined && suffix !== 'light' && suffix !== 'heavy') return null;
  return {
    condition,
    intensity: suffix ?? 'moderate',
    freezing: false,
    cloudCover: CLOUD_FOR[condition],
    temperatureF: condition === 'snow' ? 25 : 60,
    isDay: true,
    observedAt: now,
  };
}
