import {
  focusManager,
  type QueryClient,
  onlineManager,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import NetInfo from '@react-native-community/netinfo';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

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
    }
  | { status: 'unpublished'; month: string }
  | { status: 'error'; error: Error; cached?: MonthScheduleDoc };

export const monthKey = (month: string) => ['schedule', SCHEMA_VERSION, month] as const;
export const SYNC_META_KEY = ['syncMeta'] as const;

const retry = (failureCount: number, error: unknown) =>
  !(error instanceof ScheduleValidationError) && failureCount < 2;
const retryDelay = (attempt: number) => Math.min(1000 * 2 ** attempt, 30_000);

/** Months fetched from the source by this QueryClient in this session (vs. restored from disk). */
const live = new WeakMap<QueryClient, Set<string>>();
function liveKeys(client: QueryClient): Set<string> {
  let s = live.get(client);
  if (!s) live.set(client, (s = new Set()));
  return s;
}

export function monthQueryOptions(source: ScheduleSource, month: string) {
  return {
    queryKey: monthKey(month),
    queryFn: async ({ client }: { client: QueryClient }) => {
      const doc = await source.getMonth(month);
      liveKeys(client).add(month);
      return doc;
    },
    staleTime: STALE_TIME_MS,
    retry,
    retryDelay,
  };
}

let wired = false;
/** Refetch on app foreground and on reconnect. Idempotent. */
export function setupReactQueryEnvironment(): void {
  if (wired) return;
  wired = true;
  focusManager.setEventListener((handleFocus) => {
    const sub = AppState.addEventListener('change', (s) => handleFocus(s === 'active'));
    return () => sub.remove();
  });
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
  const meta = useQuery({
    queryKey: SYNC_META_KEY,
    queryFn: () => source.getSyncMeta(),
    staleTime: STALE_TIME_MS,
    retry,
    retryDelay,
  });

  const loaded = q.data !== undefined;
  useEffect(() => {
    if (prefetchNext && loaded) {
      void client.prefetchQuery(monthQueryOptions(source, addMonths(month, 1)));
    }
  }, [prefetchNext, loaded, client, source, month]);

  return toState(q, meta.data?.lastSyncedAt ?? null, isOffline, month, liveKeys(client).has(month));
}

function toState(
  q: {
    data: MonthScheduleDoc | null | undefined;
    error: unknown;
    isError: boolean;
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
  };
}
