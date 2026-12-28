import { focusManager, onlineManager, type QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useCallback, useEffect, useMemo, type ReactNode } from 'react';

import { refetchStaleActive, ScreenFocusContext } from '../hooks/useScreenFocusRefetch';
import { demoScheduleEnabled, demoScheduleSource } from './demoSource';
import { takeEarlyMonth } from './earlySchedule';
import { getDb } from './firebase';
import { createAppPersister, PERSIST_BUSTER, PERSIST_MAX_AGE, shouldPersistQuery } from './persist';
import { createQueryClient } from './queryClient';
import {
  firestoreScheduleSource,
  ScheduleSourceContext,
  type ScheduleSource,
} from './scheduleSource';
import { createKhateebRefresh } from './refreshSource';
import { setupReactQueryEnvironment } from './useMonthSchedule';

/** A source whose every call fails with the config error (surfaces as an error state, no crash). */
function failingSource(error: unknown): ScheduleSource {
  const fail = () => Promise.reject(error);
  return { getMonth: fail, getSyncMeta: fail, getContent: fail, getEvents: fail };
}

/** `live` is true only for the real backend, which is the only time there is one to refresh. */
function defaultSource(): { source: ScheduleSource; live: boolean } {
  if (demoScheduleEnabled()) return { source: demoScheduleSource(), live: false };
  try {
    return { source: firestoreScheduleSource(getDb(), takeEarlyMonth), live: true };
  } catch (e) {
    return { source: failingSource(e), live: false };
  }
}

type Persister = ReturnType<typeof createAppPersister>;

/**
 * A failed re-read leaves the last good data in an 'error' query, which would not be saved, so one
 * bad request would lose the offline copy. Save it as the successful read it came from.
 */
function keepingLastGood(persister: Persister): Persister {
  return {
    ...persister,
    persistClient: (saved) =>
      persister.persistClient({
        ...saved,
        clientState: {
          ...saved.clientState,
          queries: saved.clientState.queries.map((q) =>
            q.state.status === 'error' && q.state.data !== undefined
              ? {
                  ...q,
                  state: {
                    ...q.state,
                    status: 'success' as const,
                    error: null,
                    fetchFailureReason: null,
                  },
                }
              : q,
          ),
        },
      }),
  };
}

export function QueryProvider({
  children,
  source,
  client,
  persister,
  refresh,
}: {
  children: ReactNode;
  source?: ScheduleSource;
  client?: QueryClient;
  persister?: Persister;
  /** Re-read the khateeb sheet on open. Defaults to on only with the real backend. */
  refresh?: boolean;
}) {
  const resolvedClient = useMemo(() => client ?? createQueryClient(), [client]);
  const resolvedPersister = useMemo(
    () => keepingLastGood(persister ?? createAppPersister()),
    [persister],
  );
  const resolved = useMemo(() => (source ? { source, live: false } : defaultSource()), [source]);
  const refreshes = refresh ?? resolved.live;
  const refreshKhateebs = useMemo(
    () => (refreshes ? createKhateebRefresh(resolvedClient) : null),
    [refreshes, resolvedClient],
  );

  useEffect(() => {
    if (!refreshKhateebs) return;
    setupReactQueryEnvironment();
    void refreshKhateebs();
    const offFocus = focusManager.subscribe((focused) => {
      if (focused) void refreshKhateebs();
    });
    const offOnline = onlineManager.subscribe((online) => {
      if (online) void refreshKhateebs();
    });
    return () => {
      offFocus();
      offOnline();
    };
  }, [refreshKhateebs]);

  const onScreenFocus = useCallback(() => {
    refetchStaleActive(resolvedClient);
    void refreshKhateebs?.();
  }, [resolvedClient, refreshKhateebs]);

  return (
    <ScheduleSourceContext.Provider value={resolved.source}>
      <PersistQueryClientProvider
        client={resolvedClient}
        persistOptions={{
          persister: resolvedPersister,
          buster: PERSIST_BUSTER,
          maxAge: PERSIST_MAX_AGE,
          dehydrateOptions: {
            shouldDehydrateQuery: (q) =>
              shouldPersistQuery(q) ||
              (q.state.data !== undefined &&
                shouldPersistQuery({ queryKey: q.queryKey, state: { status: 'success' } })),
          },
        }}
      >
        <ScreenFocusContext.Provider value={onScreenFocus}>{children}</ScreenFocusContext.Provider>
      </PersistQueryClientProvider>
    </ScheduleSourceContext.Provider>
  );
}
