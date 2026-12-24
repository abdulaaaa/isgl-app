import { z } from 'zod';

import { MASJID } from '../config/masjid';
import { classifyWeatherCode, type Weather } from '../domain/weather';

/** Not persisted: shouldPersistQuery only keeps 'schedule' / 'syncMeta' heads. */
export const WEATHER_QUERY_KEY = ['weather', 'current'] as const;

export function weatherUrl(lat: number, lng: number): string {
  const q = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lng),
    current: 'temperature_2m,weather_code,cloud_cover,is_day',
    temperature_unit: 'fahrenheit',
    timezone: 'auto',
  });
  return `https://api.open-meteo.com/v1/forecast?${q.toString()}`;
}

const ResponseSchema = z.object({
  current: z.object({
    time: z.string().min(1),
    temperature_2m: z.number(),
    weather_code: z.number(),
    cloud_cover: z.number().min(0).max(100),
    is_day: z.union([z.literal(0), z.literal(1)]),
  }),
});

export function parseWeather(json: unknown): Weather {
  const { current } = ResponseSchema.parse(json);
  const cloudCover = current.cloud_cover / 100;
  // current.time is local to the masjid (timezone=auto) with no offset; only used as a freshness stamp.
  const parsed = new Date(current.time);
  return {
    ...classifyWeatherCode(current.weather_code, cloudCover),
    cloudCover,
    temperatureF: current.temperature_2m,
    isDay: current.is_day === 1,
    observedAt: Number.isNaN(parsed.getTime()) ? new Date() : parsed,
  };
}

export async function fetchWeather(fetchImpl: typeof fetch = fetch): Promise<Weather> {
  const res = await fetchImpl(weatherUrl(MASJID.latitude, MASJID.longitude));
  if (!res.ok) throw new Error(`Weather request failed (${res.status})`);
  return parseWeather(await res.json());
}
