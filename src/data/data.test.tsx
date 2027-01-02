import { focusManager, onlineManager } from '@tanstack/react-query';
import { act, render, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { appStorage } from '../state/storage';
import { persistQueryClientSave } from '@tanstack/react-query-persist-client';

import { createAppPersister, PERSIST_BUSTER, PERSIST_KEY, shouldPersistQuery } from './persist';
import { createQueryClient } from './queryClient';
import { QueryProvider } from './QueryProvider';
import { FocusedOnly } from '../ui/FocusedOnly';
import { fakeSource, makeMonth, SYNC_META, wrapper } from './testUtils';
import { useDaySchedule } from './useDaySchedule';
import {
  monthKey,
  rereadMonth,
  monthQueryOptions,
  SYNC_META_KEY,
  useMonthSchedule,
} from './useMonthSchedule';
import { ScheduleValidationError } from './scheduleSource';

jest.mock('@react-native-community/netinfo', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

const mockFocused = { current: true };
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused.current }));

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

describe('fresh data on every open', () => {
  const NEWER = { ...DEC, hash: 'h-newer' };
  const META_NEWER = { ...SYNC_META, months: { '2026-12': { hash: 'h-newer' } } };
  const MONTH = '2026-12';
  const reads = (source: ReturnType<typeof fakeSource>, month = MONTH) =>
    source.getMonth.mock.calls.filter((c) => c[0] === month).length;
  const advance = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));
  const foreground = () =>
    act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
  const reconnect = () =>
    act(async () => {
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });

  beforeEach(() => {
    jest.useFakeTimers();
    mockFocused.current = true;
  });
  afterEach(() => {
    jest.useRealTimers();
    focusManager.setFocused(undefined);
    onlineManager.setOnline(true);
  });

  async function setup(source = fakeSource({ [MONTH]: DEC })) {
    const { W, client } = wrapper(source);
    const view = await renderHook(() => useMonthSchedule(MONTH, { prefetchNext: false }), {
      wrapper: W,
    });
    await waitFor(() => expect(view.result.current.status).toBe('ready'));
    return { ...view, source, client };
  }
  const ready = (s: ReturnType<typeof useMonthSchedule>) => {
    if (s.status !== 'ready') throw new Error(s.status);
    return s;
  };

  it('renders a saved month at once, then replaces it with newer server data', async () => {
    const { client, unmount } = await setup();
    await persistQueryClientSave({
      queryClient: client,
      persister: createAppPersister(appStorage, 0),
      buster: PERSIST_BUSTER,
      dehydrateOptions: { shouldDehydrateQuery: shouldPersistQuery },
    });
    await unmount();
    await advance(5 * 60_000 + 1000);
    const source = fakeSource({ [MONTH]: NEWER });
    source.getSyncMeta.mockResolvedValue(META_NEWER);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    source.getMonth.mockImplementation(async () => {
      await gate;
      return NEWER;
    });
    const { W } = wrapper(source);
    const { result } = await renderHook(() => useMonthSchedule(MONTH, { prefetchNext: false }), {
      wrapper: W,
    });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(ready(result.current).month.hash).toBe('h-2026-12');
    expect(ready(result.current).isFromCache).toBe(true);
    await act(async () => release());
    await waitFor(() => expect(ready(result.current).month.hash).toBe('h-newer'));
    expect(ready(result.current).isFromCache).toBe(false);
  });

  it('stops saying "from cache" when the server copy is identical to the saved one', async () => {
    const { client, unmount } = await setup();
    await persistQueryClientSave({
      queryClient: client,
      persister: createAppPersister(appStorage, 0),
      buster: PERSIST_BUSTER,
      dehydrateOptions: { shouldDehydrateQuery: shouldPersistQuery },
    });
    await unmount();
    await advance(5 * 60_000 + 1000);
    const source = fakeSource({ [MONTH]: { ...DEC } });
    const { W } = wrapper(source);
    const { result } = await renderHook(() => useMonthSchedule(MONTH, { prefetchNext: false }), {
      wrapper: W,
    });
    await waitFor(() => expect(ready(result.current).isFromCache).toBe(false));
    // The list of versions was enough to know that.
    expect(source.getSyncMeta).toHaveBeenCalledTimes(1);
    expect(reads(source)).toBe(0);
  });

  it('several hooks on one screen cause one read', async () => {
    const source = fakeSource({ [MONTH]: DEC });
    const { W } = wrapper(source);
    await renderHook(
      () => [useMonthSchedule(MONTH), useMonthSchedule(MONTH), useMonthSchedule(MONTH)],
      { wrapper: W },
    );
    await advance(100);
    expect(reads(source)).toBe(1);
    expect(source.getSyncMeta).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['foreground', foreground],
    ['reconnect', reconnect],
  ])('re-reads on %s, but not within five minutes', async (_name, trigger) => {
    const { source } = await setup();
    await advance(5 * 60_000 - 1000);
    await trigger();
    await advance(10);
    expect(source.getSyncMeta).toHaveBeenCalledTimes(1);
    await advance(1_000);
    await trigger();
    await advance(10);
    // Nothing changed, so the month itself is not downloaded again.
    expect(source.getSyncMeta).toHaveBeenCalledTimes(2);
    expect(reads(source)).toBe(1);
  });

  it('re-reads when a mounted tab regains focus, but not within five minutes', async () => {
    const source = fakeSource({ [MONTH]: DEC });
    const { W } = wrapper(source);
    function Page() {
      useMonthSchedule(MONTH, { prefetchNext: false });
      return null;
    }
    const tab = () => (
      <W>
        <FocusedOnly>
          <Page />
        </FocusedOnly>
      </W>
    );
    const view = await render(tab());
    const revisit = async () => {
      mockFocused.current = false;
      await view.rerender(tab());
      mockFocused.current = true;
      await view.rerender(tab());
      await advance(10);
    };
    await advance(100);
    expect(source.getSyncMeta).toHaveBeenCalledTimes(1);
    await revisit();
    expect(source.getSyncMeta).toHaveBeenCalledTimes(1);
    await advance(5 * 60_000 + 1000);
    await revisit();
    expect(source.getSyncMeta).toHaveBeenCalledTimes(2);
    expect(reads(source)).toBe(1);
  });

  it('keeps times and checkedAt when a re-check fails, and keeps them saved', async () => {
    const { result, source, client } = await setup();
    const checkedAt = ready(result.current).checkedAt;
    expect(checkedAt).toBe(client.getQueryState(monthKey(MONTH))!.dataUpdatedAt);
    source.getMonth.mockRejectedValue(new Error('unavailable'));
    source.getSyncMeta.mockRejectedValue(new Error('unavailable'));
    await advance(5 * 60_000 + 1000);
    await foreground();
    await advance(100);
    await waitFor(() => expect(client.getQueryState(monthKey(MONTH))!.status).toBe('error'));
    const s = ready(result.current);
    expect(s.month).toEqual(DEC);
    expect(s.isFromCache).toBe(true);
    expect(s.checkedAt).toBe(checkedAt);
    // The provider's own save must not drop the month just because the last read failed.
    await advance(100);
    const saved = await createAppPersister(appStorage, 0).restoreClient();
    const month = saved!.clientState.queries.find((q) => q.queryKey[2] === MONTH);
    expect(month?.state.data).toEqual(DEC);
    expect(month?.state.dataUpdatedAt).toBe(checkedAt);
  });

  it('downloads the month when the list of versions has no entry for it', async () => {
    const { source } = await setup();
    source.getSyncMeta.mockResolvedValue(null);
    await advance(5 * 60_000 + 1000);
    await foreground();
    await advance(10);
    expect(reads(source)).toBe(2);
  });

  it('moves checkedAt forward after a successful re-read', async () => {
    const { result } = await setup();
    const before = ready(result.current).checkedAt!;
    await advance(5 * 60_000 + 1000);
    await foreground();
    await advance(10);
    expect(ready(result.current).checkedAt).toBeGreaterThan(before);
  });

  it('does not re-render or change the month when a re-read finds the same data', async () => {
    const source = fakeSource({});
    source.getMonth.mockImplementation(async () => structuredClone(DEC));
    const { W } = wrapper(source);
    let renders = 0;
    const { result } = await renderHook(
      () => {
        renders++;
        return useMonthSchedule(MONTH, { prefetchNext: false });
      },
      { wrapper: W },
    );
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await advance(5 * 60_000 + 1000);
    const month = ready(result.current).month;
    const count = renders;
    await foreground();
    await advance(10);
    expect(source.getSyncMeta).toHaveBeenCalledTimes(2);
    expect(ready(result.current).month).toBe(month);
    expect(renders).toBe(count);
  });

  it('re-reads a month whose hash no longer matches syncMeta, once per meta read', async () => {
    const { result, source } = await setup();
    // Someone else's refresh changed the month; the month copy here is still the old one.
    source.getSyncMeta.mockResolvedValue(META_NEWER);
    source.getMonth.mockResolvedValue(NEWER);
    await advance(5 * 60_000 + 1000);
    await foreground();
    await advance(100);
    expect(ready(result.current).month.hash).toBe('h-newer');

    // A lasting mismatch must not loop.
    source.getSyncMeta.mockResolvedValue({ ...SYNC_META, months: { [MONTH]: { hash: 'odd' } } });
    await advance(5 * 60_000 + 1000);
    const before = reads(source);
    await foreground();
    await advance(10_000);
    expect(reads(source) - before).toBeLessThanOrEqual(2);
  });

  it('a screen left open picks up a change by itself, and reads only the list otherwise', async () => {
    const { result, source } = await setup();
    const before = reads(source);
    await advance(5 * 60_000 + 1000);
    expect(source.getSyncMeta.mock.calls.length).toBeGreaterThan(1);
    expect(reads(source)).toBe(before);
    source.getSyncMeta.mockResolvedValue(META_NEWER);
    source.getMonth.mockResolvedValue(NEWER);
    await advance(5 * 60_000 + 1000);
    expect(ready(result.current).month.hash).toBe('h-newer');
  });

  it('a syncMeta mismatch refetches a month that is otherwise still fresh', async () => {
    const { result, source, client } = await setup();
    source.getSyncMeta.mockResolvedValue(META_NEWER);
    source.getMonth.mockResolvedValue(NEWER);
    await act(() => client.refetchQueries({ queryKey: SYNC_META_KEY }));
    await advance(10);
    expect(ready(result.current).month.hash).toBe('h-newer');
  });

  it('re-reads a month whose download was already under way when it changed', async () => {
    const { result, source, client } = await setup();
    let finishOldRead!: () => void;
    source.getMonth
      .mockImplementationOnce(() => new Promise((r) => (finishOldRead = () => r(DEC))))
      .mockResolvedValue(NEWER);
    source.getSyncMeta.mockResolvedValue(META_NEWER);
    await act(async () => {
      void rereadMonth(client, MONTH);
      await client.refetchQueries({ queryKey: SYNC_META_KEY });
    });
    await act(async () => finishOldRead());
    await advance(10);
    expect(ready(result.current).month.hash).toBe('h-newer');
  });

  describe('khateeb refresh', () => {
    const originalFetch = globalThis.fetch;
    let fetchMock: jest.Mock;
    beforeEach(() => {
      fetchMock = jest.fn(async () => ({
        ok: true,
        json: async () => ({ ok: true, changedMonths: [MONTH] }),
      }));
      globalThis.fetch = fetchMock;
    });
    afterEach(() => {
      globalThis.fetch = originalFetch;
    });

    async function open(refresh: boolean | undefined, source = fakeSource({ [MONTH]: DEC })) {
      const client = createQueryClient();
      const persister = createAppPersister(appStorage, 0);
      const W = ({ children }: { children: ReactNode }) => (
        <QueryProvider source={source} client={client} persister={persister} refresh={refresh}>
          <FocusedOnly>{children}</FocusedOnly>
        </QueryProvider>
      );
      const view = await renderHook(() => useMonthSchedule(MONTH, { prefetchNext: false }), {
        wrapper: W,
      });
      await advance(100);
      return { ...view, source, client };
    }

    it('runs on open, foreground and reconnect, at most once a minute', async () => {
      const { client, unmount } = await open(true);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await foreground();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await advance(60_000);
      await foreground();
      expect(fetchMock).toHaveBeenCalledTimes(2);
      await advance(60_000);
      await reconnect();
      expect(fetchMock).toHaveBeenCalledTimes(3);
      await unmount();
      client.clear();
    });

    const replyAfter = (ms: number) =>
      fetchMock.mockImplementation(async () => {
        await new Promise((r) => setTimeout(r, ms));
        return { ok: true, json: async () => ({ ok: true, changedMonths: [MONTH] }) };
      });

    it('re-reads the months the server says changed', async () => {
      replyAfter(500);
      const { source, client } = await open(true);
      expect(reads(source)).toBe(1);
      await advance(500);
      expect(reads(source)).toBe(2);
      client.clear();
    });

    it('does not settle for a first read that was already under way', async () => {
      replyAfter(50);
      const source = fakeSource({});
      source.getMonth
        .mockImplementationOnce(() => new Promise((r) => setTimeout(() => r(DEC), 1_000)))
        .mockResolvedValue({ ...DEC, hash: 'h-newer' });
      source.getSyncMeta.mockResolvedValue(null);
      const { result, client } = await open(true, source);
      await advance(2_000);
      expect(ready(result.current).month.hash).toBe('h-newer');
      client.clear();
    });

    it('is off when a source is injected', async () => {
      const { client } = await open(undefined);
      expect(fetchMock).not.toHaveBeenCalled();
      client.clear();
    });

    it('leaves times on screen when it fails', async () => {
      fetchMock.mockRejectedValue(new Error('down'));
      const { result, client } = await open(true);
      expect(ready(result.current).month).toEqual(DEC);
      client.clear();
    });
  });
});

describe('foreground wiring', () => {
  it.each([
    ['ios', 1],
    ['web', 0],
  ])('on %s listens to AppState %i time(s), never twice over', (os, times) => {
    jest.isolateModules(() => {
      /* eslint-disable @typescript-eslint/no-require-imports */
      const { Platform } = require('react-native');
      const query = require('@tanstack/react-query');
      const { setupReactQueryEnvironment } = require('./useMonthSchedule');
      /* eslint-enable @typescript-eslint/no-require-imports */
      const was = Platform.OS;
      Platform.OS = os;
      const replace = jest.spyOn(query.focusManager, 'setEventListener');
      setupReactQueryEnvironment();
      setupReactQueryEnvironment();
      // On web TanStack's own visibilitychange listener stays in place.
      expect(replace).toHaveBeenCalledTimes(times);
      replace.mockRestore();
      Platform.OS = was;
    });
  });
});
