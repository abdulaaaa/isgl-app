import { useQuery } from '@tanstack/react-query';

import { fetchWeather, WEATHER_QUERY_KEY } from '../data/weatherSource';
import { demoWeather, type Weather } from '../domain/weather';

const TWENTY_MIN = 20 * 60 * 1000;

/** Current weather at the masjid; null while loading, offline or on error. */
export function useWeather(): Weather | null {
  const demo = demoWeather(process.env.EXPO_PUBLIC_DEMO_WEATHER, new Date());
  const { data } = useQuery({
    queryKey: WEATHER_QUERY_KEY,
    queryFn: () => fetchWeather(),
    staleTime: TWENTY_MIN,
    refetchInterval: TWENTY_MIN,
    retry: 1,
    enabled: !demo,
  });
  return demo ?? data ?? null;
}
