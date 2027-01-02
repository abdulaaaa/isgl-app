import {
  focusManager,
  type QueryClient,
  onlineManager,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import NetInfo from '@react-native-community/netinfo';
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';

import { SCHEMA_VERSION, type MonthScheduleDoc } from '../../shared/schema';
import { addMonths } from '../domain/time';
import { STALE_TIME_MS } from './queryClient';
import { ScheduleValidationError, useScheduleSource, type ScheduleSource } from './scheduleSource';

export type MonthScheduleState =
  | { status: 'loading' }
  | {
      status: 'ready';
      month: MonthScheduleDoc;
      lastSyncedAt: string | null;
      isFromCache: boolean;
      isOffline: boolean;
      /** When (ms) this month was last read successfully from the server, perhaps last session. */
      checkedAt: number | null;
    }
  | { status: 'unpublished'; month: string }
  | { status: 'error'; error: Error; cached?: MonthScheduleDoc };

export const monthKey = (month: string) => ['schedule', SCHEMA_VERSION, month] as const;
export const SYNC_META_KEY = ['syncMeta'] as const;

/**
 * `keys`: months checked with the source by this QueryClient in this session (vs. restored from
 * disk). `changed`: months known to be newer on the server than here.
 */
const live = new WeakMap<
  QueryClient,
  { keys: Set<string>; changed: Set<string>; listeners: Set<() => void> }
>();
function liveState(client: QueryClient) {
  let s = live.get(client);
  if (!s) live.set(client, (s = { keys: new Set(), changed: new Set(), listeners: new Set() }));
  return s;
}

/**
 * A re-read that finds the same data changes nothing TanStack would re-render for, so "this is no
 * longer just the saved copy" needs its own signal.
 */
function useIsLive(client: QueryClient, month: string): boolean {
  const subscribe = useCallback(
    (cb: () => void) => {
      const { listeners } = liveState(client);
      listeners.add(cb);
      return () => void listeners.delete(cb);
    },
    [client],
  );
  const get = () => liveState(client).keys.has(month);
  return useSyncExternalStore(subscribe, get, get);
}

/**
 * The month held here, if the server's list still names this version of it. The list is a small
 * document that is read anyway, so an unchanged month (almost every day) is not downloaded again.
 */
async function unchanged(client: QueryClient, source: ScheduleSource, month: string) {
  const held = client.getQueryData<MonthScheduleDoc | null>(monthKey(month));
  if (!held) return null;
  const meta = await client.fetchQuery(syncMetaQueryOptions(source)).catch(() => null);
  return meta?.months[month]?.hash === held.hash ? held : null;
}

export function monthQueryOptions(source: ScheduleSource, month: string) {
  return {
    queryKey: monthKey(month),
    queryFn: async ({ client }: { client: QueryClient }) => {
      const { keys, changed, listeners } = liveState(client);
      const same = changed.has(month) ? null : await unchanged(client, source, month);
      const doc = same ?? (await source.getMonth(month));
      if (!same) changed.delete(month);
      if (!keys.has(month)) {
        keys.add(month);
        listeners.forEach((notify) => notify());
      }
      return doc;
    },
    staleTime: STALE_TIME_MS,
  };
}

/** Downloads a month again, whatever the list of versions held here says about it. */
export async function rereadMonth(client: QueryClient, month: string): Promise<void> {
  liveState(client).changed.add(month);
  await client.invalidateQueries({ queryKey: monthKey(month) });
}

/** Re-reads a month held here once if it is not the version the server lists. */
async function matchHash(client: QueryClient, month: string, hash: string): Promise<void> {
  const queryKey = monthKey(month);
  // A read already under way may have started before the change, so judge what it brings back.
  await client
    .getQueryCache()
    .find({ queryKey })
    ?.promise?.catch(() => {});
  const held = client.getQueryData<MonthScheduleDoc | null>(queryKey);
  if (held !== undefined && held?.hash !== hash) await rereadMonth(client, month);
}

/**
 * Another person's refresh may have changed a month while the refresh reply we got was a cached
 * "nothing changed", so each read of syncMeta re-reads the months whose hash differs from it. This
 * runs only when syncMeta is read, so a lasting mismatch cannot loop.
 */
function syncMetaQueryOptions(source: ScheduleSource) {
  return {
    queryKey: SYNC_META_KEY,
    queryFn: async ({ client }: { client: QueryClient }) => {
      const meta = await source.getSyncMeta();
      for (const [month, { hash }] of Object.entries(meta?.months ?? {})) {
        void matchHash(client, month, hash);
      }
      return meta;
    },
    staleTime: STALE_TIME_MS,
  };
}

let wired = false;
/** Refetch on app foreground and on reconnect. Idempotent. */
export function setupReactQueryEnvironment(): void {
  if (wired) return;
  wired = true;
  // On web TanStack already listens for the tab becoming visible.
  if (Platform.OS !== 'web') {
    focusManager.setEventListener((handleFocus) => {
      const sub = AppState.addEventListener('change', (s) => handleFocus(s === 'active'));
      return () => sub.remove();
    });
  }
  onlineManager.setEventListener((setOnline) =>
    NetInfo.addEventListener((s) =>
      setOnline(s.isConnected !== false && s.isInternetReachable !== false),
    ),
  );
}

function useIsOffline(): boolean {
  return !useSyncExternalStore(
    (cb) => onlineManager.subscribe(cb),
    () => onlineManager.isOnline(),
    () => true,
  );
}

export function useMonthSchedule(month: string, opts: { prefetchNext?: boolean } = {}) {
  const { prefetchNext = true } = opts;
  setupReactQueryEnvironment();
  const source = useScheduleSource();
  const client = useQueryClient();
  const isOffline = useIsOffline();

  const q = useQuery(monthQueryOptions(source, month));
  // A screen left open sees a change too: this small list says when a month must be read again.
  const meta = useQuery({ ...syncMetaQueryOptions(source), refetchInterval: STALE_TIME_MS });
  const isLive = useIsLive(client, month);

  const loaded = q.data !== undefined;
  useEffect(() => {
    if (prefetchNext && loaded) {
      void client.prefetchQuery(monthQueryOptions(source, addMonths(month, 1)));
    }
  }, [prefetchNext, loaded, client, source, month]);

  return toState(q, meta.data?.lastSyncedAt ?? null, isOffline, month, isLive);
}

function toState(
  q: {
    data: MonthScheduleDoc | null | undefined;
    error: unknown;
    isError: boolean;
    dataUpdatedAt: number;
  },
  lastSyncedAt: string | null,
  isOffline: boolean,
  month: string,
  isLive: boolean,
): MonthScheduleState {
  if (q.data === undefined) {
    return q.isError
      ? { status: 'error', error: q.error instanceof Error ? q.error : new Error(String(q.error)) }
      : { status: 'loading' };
  }
  if (q.data === null) return { status: 'unpublished', month };
  if (q.error instanceof ScheduleValidationError) {
    return { status: 'error', error: q.error, cached: q.data };
  }
  return {
    status: 'ready',
    month: q.data,
    lastSyncedAt,
    isFromCache: q.isError || !isLive,
    isOffline,
    // A getter, so only screens that show it re-render after each re-read.
    get checkedAt() {
      return q.dataUpdatedAt || null;
    },
  };
}
