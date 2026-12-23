import { act, renderHook, waitFor } from '@testing-library/react-native';

import { appStorage } from '../state/storage';
import { persistQueryClientSave } from '@tanstack/react-query-persist-client';

import { createAppPersister, PERSIST_BUSTER, PERSIST_KEY, shouldPersistQuery } from './persist';
import { createQueryClient } from './queryClient';
import { fakeSource, makeMonth, SYNC_META, wrapper } from './testUtils';
import { useDaySchedule } from './useDaySchedule';
import { monthQueryOptions, SYNC_META_KEY, useMonthSchedule } from './useMonthSchedule';
import { ScheduleValidationError } from './scheduleSource';

jest.mock('@react-native-community/netinfo', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

const DEC = makeMonth(
  '2026-12',
  Array.from({ length: 31 }, (_, i) => i + 1),
);
const JAN = makeMonth('2027-01', [1, 2, 3]);

beforeEach(() => appStorage.clearAll());

describe('useMonthSchedule', () => {
  it('loads and exposes a validated month with lastSyncedAt', async () => {
    const source = fakeSource({ '2026-12': DEC });
    // Hold the response so 'loading' is observed deterministically (RNTL 14 renders
    // asynchronously, and an instantly-resolving fake can already be 'ready').
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const getMonth = source.getMonth.getMockImplementation()!;
    source.getMonth.mockImplementation(async (m) => {
      await gate;
      return getMonth(m);
    });
    const { W } = wrapper(source);
    const { result } = await renderHook(() => useMonthSchedule('2026-12'), { wrapper: W });
    expect(result.current.status).toBe('loading');
    await act(async () => release());
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const s = result.current;
    if (s.status !== 'ready') throw new Error('unreachable');
    expect(s.month.days).toHaveLength(31);
    expect(s.lastSyncedAt).toBe(SYNC_META.lastSyncedAt);
    expect(s.isFromCache).toBe(false);
  });

  it('exposes an error state (no times) when the source rejects with a validation error', async () => {
    const source = fakeSource({});
    source.getMonth.mockRejectedValue(new ScheduleValidationError('schedule 2026-12', 'bad'));
    const { W } = wrapper(source);
    const { result } = await renderHook(() => useMonthSchedule('2026-12'), { wrapper: W });
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current).not.toHaveProperty('month');
    expect(source.getMonth).toHaveBeenCalledTimes(1); // no retry on validation errors
  });

  it('returns unpublished when the month does not exist', async () => {
    const { W } = wrapper(fakeSource({}));
    const { result } = await renderHook(() => useMonthSchedule('2027-03'), { wrapper: W });
    await waitFor(() =>
      expect(result.current).toEqual({ status: 'unpublished', month: '2027-03' }),
    );
  });

  it('prefetches the next month once the current one loads', async () => {
    const source = fakeSource({ '2026-12': DEC, '2027-01': JAN });
    const { W, client } = wrapper(source);
    await renderHook(() => useMonthSchedule('2026-12'), { wrapper: W });
    await waitFor(() => expect(source.getMonth).toHaveBeenCalledWith('2027-01'));
    await waitFor(() => expect(client.getQueryData(['schedule', 1, '2027-01'])).toEqual(JAN));
  });

  it('loads a past month on demand', async () => {
    const june = makeMonth('2026-06', [1, 2]);
    const source = fakeSource({ '2026-06': june });
    const { W } = wrapper(source);
    const { result } = await renderHook(() => useMonthSchedule('2026-06'), { wrapper: W });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(source.getMonth).toHaveBeenCalledWith('2026-06');
  });
});

describe('persistence', () => {
  async function seed() {
    // Populate a client as a previous session would have, then save it (no rendering).
    const source = fakeSource({ '2026-12': DEC, '2027-01': JAN });
    const client = createQueryClient();
    await client.prefetchQuery(monthQueryOptions(source, '2026-12'));
    await client.prefetchQuery({ queryKey: SYNC_META_KEY, queryFn: () => source.getSyncMeta() });
    // Save the same way the provider does, without waiting on its 1s throttle.
    await persistQueryClientSave({
      queryClient: client,
      persister: createAppPersister(appStorage, 0),
      buster: PERSIST_BUSTER,
      dehydrateOptions: { shouldDehydrateQuery: shouldPersistQuery },
    });
    await new Promise((r) => setTimeout(r, 20));
    expect(appStorage.getString(PERSIST_KEY)).toBeDefined();
  }

  it('serves the persisted month with lastSyncedAt after restart while offline', async () => {
    await seed();
    const offline = fakeSource({});
    offline.getMonth.mockRejectedValue(new Error('network down'));
    offline.getSyncMeta.mockRejectedValue(new Error('network down'));
    const { W } = wrapper(offline, createQueryClient());
    const { result } = await renderHook(() => useMonthSchedule('2026-12'), { wrapper: W });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const s = result.current;
    if (s.status !== 'ready') throw new Error('unreachable');
    expect(s.isFromCache).toBe(true);
    expect(s.lastSyncedAt).toBe(SYNC_META.lastSyncedAt);
    expect(s.month.hash).toBe('h-2026-12');
  });

  it('drops a corrupt cache and refetches', async () => {
    appStorage.set(PERSIST_KEY, '{not json');
    const source = fakeSource({ '2026-12': DEC });
    const { W } = wrapper(source);
    const { result } = await renderHook(() => useMonthSchedule('2026-12'), { wrapper: W });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(source.getMonth).toHaveBeenCalledWith('2026-12');
  });

  it('never shows a schema-invalid persisted entry', async () => {
    await seed();
    const raw = JSON.parse(appStorage.getString(PERSIST_KEY)!);
    for (const q of raw.clientState.queries) {
      if (q.queryKey[0] === 'schedule' && q.queryKey[2] === '2026-12') {
        q.state.data.days[0].athan.fajr = '25:99';
      }
    }
    appStorage.set(PERSIST_KEY, JSON.stringify(raw));
    const source = fakeSource({ '2026-12': DEC });
    let release!: () => void;
    source.getMonth.mockImplementation(() => new Promise((r) => (release = () => r(DEC))));
    const { W } = wrapper(source);
    const { result } = await renderHook(() => useMonthSchedule('2026-12'), { wrapper: W });
    await waitFor(() => expect(source.getMonth).toHaveBeenCalled());
    expect(result.current.status).toBe('loading');
    await act(async () => release());
    await waitFor(() => expect(result.current.status).toBe('ready'));
  });

  it('drops a cache written by a different schema version (buster)', async () => {
    await seed();
    const raw = JSON.parse(appStorage.getString(PERSIST_KEY)!);
    raw.buster = '0';
    appStorage.set(PERSIST_KEY, JSON.stringify(raw));
    const source = fakeSource({ '2026-12': DEC });
    let release!: () => void;
    source.getMonth.mockImplementation(() => new Promise((r) => (release = () => r(DEC))));
    const { W } = wrapper(source);
    const { result } = await renderHook(() => useMonthSchedule('2026-12'), { wrapper: W });
    await waitFor(() => expect(source.getMonth).toHaveBeenCalled());
    expect(result.current.status).toBe('loading');
    await act(async () => release());
    await waitFor(() => expect(result.current.status).toBe('ready'));
  });
});

describe('useDaySchedule', () => {
  it('takes nextDay from the next month when published', async () => {
    const source = fakeSource({ '2026-12': DEC, '2027-01': JAN });
    const { W } = wrapper(source);
    const { result } = await renderHook(() => useDaySchedule('2026-12-31'), { wrapper: W });
    await waitFor(() => expect(result.current.nextDay).not.toBeNull());
    expect(result.current.status).toBe('ready');
    expect(result.current.day?.date).toBe('2026-12-31');
    expect(result.current.nextDay?.date).toBe('2027-01-01');
  });

  it('has a null nextDay when the next month is unpublished', async () => {
    const source = fakeSource({ '2026-12': DEC });
    const { W } = wrapper(source);
    const { result } = await renderHook(() => useDaySchedule('2026-12-31'), { wrapper: W });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await waitFor(() => expect(source.getMonth).toHaveBeenCalledWith('2027-01'));
    expect(result.current.nextDay).toBeNull();
  });

  it('is unpublished for a date missing from a ready month', async () => {
    const source = fakeSource({ '2026-12': makeMonth('2026-12', [1, 2]) });
    const { W } = wrapper(source);
    const { result } = await renderHook(() => useDaySchedule('2026-12-20'), { wrapper: W });
    await waitFor(() => expect(result.current.status).toBe('unpublished'));
    expect(result.current.day).toBeNull();
  });
});
