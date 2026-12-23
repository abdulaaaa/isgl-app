import type { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useMemo, type ReactNode } from 'react';

import { demoScheduleEnabled, demoScheduleSource } from './demoSource';
import { getDb } from './firebase';
import { createAppPersister, PERSIST_BUSTER, PERSIST_MAX_AGE, shouldPersistQuery } from './persist';
import { createQueryClient } from './queryClient';
import {
  firestoreScheduleSource,
  ScheduleSourceContext,
  type ScheduleSource,
} from './scheduleSource';

/** A source whose every call fails with the config error (surfaces as an error state, no crash). */
function failingSource(error: unknown): ScheduleSource {
  const fail = () => Promise.reject(error);
  return { getMonth: fail, getSyncMeta: fail };
}

function defaultSource(): ScheduleSource {
  if (demoScheduleEnabled()) return demoScheduleSource();
  try {
    return firestoreScheduleSource(getDb());
  } catch (e) {
    return failingSource(e);
  }
}

export function QueryProvider({
  children,
  source,
  client,
  persister,
}: {
  children: ReactNode;
  source?: ScheduleSource;
  client?: QueryClient;
  persister?: ReturnType<typeof createAppPersister>;
}) {
  const resolvedClient = useMemo(() => client ?? createQueryClient(), [client]);
  const resolvedPersister = useMemo(() => persister ?? createAppPersister(), [persister]);
  const resolvedSource = useMemo(() => source ?? defaultSource(), [source]);
  return (
    <ScheduleSourceContext.Provider value={resolvedSource}>
      <PersistQueryClientProvider
        client={resolvedClient}
        persistOptions={{
          persister: resolvedPersister,
          buster: PERSIST_BUSTER,
          maxAge: PERSIST_MAX_AGE,
          dehydrateOptions: { shouldDehydrateQuery: shouldPersistQuery },
        }}
      >
        {children}
      </PersistQueryClientProvider>
    </ScheduleSourceContext.Provider>
  );
}
