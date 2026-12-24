import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { fetchWeather, WEATHER_QUERY_KEY } from '../data/weatherSource';
import { demoWeather, type Weather } from '../domain/weather';

const TWENTY_MIN = 20 * 60 * 1000;
/** Opening the app re-checks, but Open-Meteo is free, so no more often than this. */
const FIVE_MIN = 5 * 60 * 1000;

/** Current weather at the masjid; null while loading, offline or on error. */
export function useWeather(): Weather | null {
  const env = process.env.EXPO_PUBLIC_DEMO_WEATHER;
  // Memoised so the demo reading is a stable object, not a new one every render.
  const demo = useMemo(() => demoWeather(env, new Date()), [env]);
  const { data } = useQuery({
    queryKey: WEATHER_QUERY_KEY,
    queryFn: () => fetchWeather(),
    staleTime: FIVE_MIN,
    refetchInterval: TWENTY_MIN,
    retry: 1,
    enabled: !demo,
  });
  return demo ?? data ?? null;
}
