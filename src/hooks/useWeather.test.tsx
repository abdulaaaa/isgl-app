import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { useWeather } from './useWeather';

jest.mock('../data/weatherSource', () => ({
  WEATHER_QUERY_KEY: ['weather', 'current'],
  fetchWeather: jest.fn(),
}));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { fetchWeather } = require('../data/weatherSource') as { fetchWeather: jest.Mock };

function wrap() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

describe('useWeather', () => {
  const saved = process.env.EXPO_PUBLIC_DEMO_WEATHER;
  afterEach(() => {
    process.env.EXPO_PUBLIC_DEMO_WEATHER = saved;
    fetchWeather.mockReset();
  });

  it('returns the demo weather and never fetches when the override is set', async () => {
    process.env.EXPO_PUBLIC_DEMO_WEATHER = 'snow:heavy';
    const { result, rerender } = await renderHook(() => useWeather(), { wrapper: wrap() });
    expect(result.current?.condition).toBe('snow');
    expect(result.current?.intensity).toBe('heavy');
    const first = result.current;
    await rerender({});
    expect(result.current).toBe(first);
    expect(fetchWeather).not.toHaveBeenCalled();
  });

  it('returns fetched weather without an override, and null on error', async () => {
    delete process.env.EXPO_PUBLIC_DEMO_WEATHER;
    fetchWeather.mockRejectedValueOnce(new Error('offline'));
    const { result } = await renderHook(() => useWeather(), { wrapper: wrap() });
    await waitFor(() => expect(fetchWeather).toHaveBeenCalled());
    expect(result.current).toBeNull();
  });
});
