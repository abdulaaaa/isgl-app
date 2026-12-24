import {
  focusManager,
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { useWeather } from './useWeather';
import { refetchStaleActive } from './useScreenFocusRefetch';

jest.mock('../data/weatherSource', () => ({
  WEATHER_QUERY_KEY: ['weather', 'current'],
  fetchWeather: jest.fn(),
}));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { fetchWeather } = require('../data/weatherSource') as { fetchWeather: jest.Mock };

// Cleared after each test: a pending garbage-collection timer would keep Jest's worker alive.
const clients: QueryClient[] = [];
afterEach(() => clients.splice(0).forEach((c) => c.clear()));

function wrap(client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  clients.push(client);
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

  describe('staying fresh', () => {
    const advance = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));
    const triggers: [string, (client: QueryClient) => void][] = [
      [
        'foreground',
        () => {
          focusManager.setFocused(false);
          focusManager.setFocused(true);
        },
      ],
      [
        'reconnect',
        () => {
          onlineManager.setOnline(false);
          onlineManager.setOnline(true);
        },
      ],
      ['tab focus', (client) => refetchStaleActive(client)],
    ];

    beforeEach(() => jest.useFakeTimers());
    afterEach(() => {
      jest.useRealTimers();
      focusManager.setFocused(undefined);
      onlineManager.setOnline(true);
    });

    async function setup() {
      delete process.env.EXPO_PUBLIC_DEMO_WEATHER;
      fetchWeather.mockResolvedValue({ temperatureF: 50 });
      const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } });
      const view = await renderHook(() => useWeather(), { wrapper: wrap(client) });
      await advance(100);
      return { ...view, client };
    }

    it.each(triggers)('re-checks on %s, at most every 5 minutes', async (_name, trigger) => {
      const { client, unmount } = await setup();
      await advance(300000 - 1_000);
      await act(async () => trigger(client));
      await advance(10);
      expect(fetchWeather).toHaveBeenCalledTimes(1);
      await advance(1_000);
      await act(async () => trigger(client));
      await advance(10);
      expect(fetchWeather).toHaveBeenCalledTimes(2);
      await unmount();
      client.clear();
    });

    it('keeps what it has when a re-check fails', async () => {
      const { result, client, unmount } = await setup();
      fetchWeather.mockRejectedValue(new Error('down'));
      await advance(300000);
      await act(async () => refetchStaleActive(client));
      await advance(5_000);
      expect(fetchWeather.mock.calls.length).toBeGreaterThan(1);
      expect(result.current).toEqual({ temperatureF: 50 });
      await unmount();
      client.clear();
    });
  });
});
