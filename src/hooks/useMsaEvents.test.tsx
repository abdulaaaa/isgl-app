import {
  focusManager,
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Platform } from 'react-native';

import { eventsInMonth, useMsaEvents } from './useMsaEvents';
import { refetchStaleActive } from './useScreenFocusRefetch';

const mockDemo = { current: false };
jest.mock('../data/demoSource', () => ({ demoScheduleEnabled: () => mockDemo.current }));
jest.mock('../data/msaEventsSource', () => ({
  ...jest.requireActual('../data/msaEventsSource'),
  fetchMsaEvents: jest.fn(),
}));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { fetchMsaEvents } = require('../data/msaEventsSource') as { fetchMsaEvents: jest.Mock };

// Cleared after each test: a pending garbage-collection timer would keep Jest's worker alive.
const clients: QueryClient[] = [];
afterEach(() => clients.splice(0).forEach((c) => c.clear()));

function wrap(client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  clients.push(client);
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

const ev = (id: string, startDate: string, endDate = startDate) => ({
  id,
  name: id,
  start: `${startDate}T20:00:00.000Z`,
  end: `${endDate}T21:00:00.000Z`,
  startDate,
  endDate,
  location: null,
  url: `https://boilerlink.purdue.edu/event/${id}`,
});

describe('eventsInMonth', () => {
  it('keeps events that touch the month, including ones spanning its edges', () => {
    const list = [
      ev('a', '2026-09-30'),
      ev('b', '2026-09-30', '2026-10-01'),
      ev('c', '2026-10-31'),
      ev('d', '2026-11-01'),
    ];
    expect(eventsInMonth(list, '2026-10').map((e) => e.id)).toEqual(['b', 'c']);
  });
});

describe('useMsaEvents', () => {
  const os = Platform.OS;
  afterEach(() => {
    Platform.OS = os;
    mockDemo.current = false;
    fetchMsaEvents.mockReset();
  });

  it('fetches the month live in the app', async () => {
    Platform.OS = 'ios';
    fetchMsaEvents.mockResolvedValue([ev('x', '2026-10-09')]);
    const { result } = await renderHook(() => useMsaEvents('2026-10'), { wrapper: wrap() });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.events.map((e) => e.id)).toEqual(['x']);
    expect(fetchMsaEvents.mock.calls[0]?.[0]).toBe('2026-10');
    expect(fetchMsaEvents.mock.calls[0]?.[2]).toMatch(/^https:\/\/boilerlink\.purdue\.edu\//);
  });

  it('is unavailable when BoilerLink cannot be reached', async () => {
    Platform.OS = 'ios';
    fetchMsaEvents.mockRejectedValue(new Error('offline'));
    const { result } = await renderHook(() => useMsaEvents('2026-10'), { wrapper: wrap() });
    // The hook retries once (about a second later) before giving up.
    await waitFor(() => expect(result.current.status).toBe('unavailable'), { timeout: 4000 });
  });

  it('asks our own site in a web browser, where BoilerLink blocks the request', async () => {
    Platform.OS = 'web';
    fetchMsaEvents.mockResolvedValue([ev('feb', '2027-02-03')]);
    const { result } = await renderHook(() => useMsaEvents('2027-02'), { wrapper: wrap() });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.events.map((e) => e.id)).toEqual(['feb']);
    expect(fetchMsaEvents.mock.calls[0]?.[2]).toBe('/api/msa-events.json?month=2027-02');
  });

  it('replays the recorded BoilerLink reply in demo mode', async () => {
    Platform.OS = 'web';
    mockDemo.current = true;
    const { result } = await renderHook(() => useMsaEvents('2026-09'), { wrapper: wrap() });
    expect(result.current.status).toBe('ready');
    expect(result.current.events.map((e) => e.name)).toContain('Masjid Open House');
    expect(result.current.events.every((e) => e.startDate.startsWith('2026-09'))).toBe(true);
    expect(fetchMsaEvents).not.toHaveBeenCalled();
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
      Platform.OS = 'ios';
      fetchMsaEvents.mockResolvedValue([ev('x', '2026-10-09')]);
      const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } });
      const view = await renderHook(() => useMsaEvents('2026-10'), { wrapper: wrap(client) });
      await advance(100);
      return { ...view, client };
    }

    it.each(triggers)('re-checks on %s, at most every 1 minute', async (_name, trigger) => {
      const { client, unmount } = await setup();
      await advance(60000 - 1_000);
      await act(async () => trigger(client));
      await advance(10);
      expect(fetchMsaEvents).toHaveBeenCalledTimes(1);
      await advance(1_000);
      await act(async () => trigger(client));
      await advance(10);
      expect(fetchMsaEvents).toHaveBeenCalledTimes(2);
      await unmount();
      client.clear();
    });

    it('keeps what it has when a re-check fails', async () => {
      const { result, client, unmount } = await setup();
      fetchMsaEvents.mockRejectedValue(new Error('down'));
      await advance(60000);
      await act(async () => refetchStaleActive(client));
      await advance(5_000);
      expect(fetchMsaEvents.mock.calls.length).toBeGreaterThan(1);
      expect(result.current.status).toBe('ready');
      expect(result.current.events.map((e) => e.id)).toEqual(['x']);
      await unmount();
      client.clear();
    });
  });
});
