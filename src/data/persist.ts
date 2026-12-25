import type { PersistedClient, Persister } from '@tanstack/query-persist-client-core';
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';

import { PublishedContentSchema } from '../../shared/content';
import { MonthScheduleDocSchema, SCHEMA_VERSION, SyncMetaDocSchema } from '../../shared/schema';
import { appStorage } from '../state/storage';
import { demoScheduleEnabled } from './demoSource';
import { SIXTY_DAYS_MS } from './queryClient';

export const PERSIST_KEY = 'query-cache';
/** Demo mode gets its own key, so cached demo times are never mistaken for ISGL's real ones. */
export const PERSIST_BUSTER = `${SCHEMA_VERSION}${demoScheduleEnabled() ? '-demo' : ''}`;
export const PERSIST_MAX_AGE = SIXTY_DAYS_MS;

type Storage = Pick<typeof appStorage, 'getString' | 'set' | 'remove'>;

const SAVED = ['schedule', 'syncMeta', 'content'];

/** Only what everyone may read is persisted, and only once it has loaded. */
export function shouldPersistQuery(query: {
  queryKey: readonly unknown[];
  state: { status: string };
}): boolean {
  return query.state.status === 'success' && SAVED.includes(String(query.queryKey[0]));
}

function isValidEntry(queryKey: readonly unknown[], data: unknown): boolean {
  const head = queryKey[0];
  if (head === 'schedule') {
    if (data === null) return true; // unpublished
    const parsed = MonthScheduleDocSchema.safeParse(data);
    return parsed.success && parsed.data.month === queryKey[2];
  }
  if (head === 'syncMeta') return data === null || SyncMetaDocSchema.safeParse(data).success;
  if (head === 'content') return data === null || PublishedContentSchema.safeParse(data).success;
  return false;
}

/** Drops invalid persisted queries; never lets bad data reach the cache. */
export function validatePersistedClient(client: PersistedClient): PersistedClient {
  const queries = client.clientState?.queries;
  if (!Array.isArray(queries)) throw new Error('malformed persisted cache');
  return {
    ...client,
    clientState: {
      ...client.clientState,
      queries: queries.filter(
        (q) => q?.state?.status === 'success' && isValidEntry(q.queryKey ?? [], q.state.data),
      ),
    },
  };
}

export function createAppPersister(storage: Storage = appStorage, throttleTime = 1000): Persister {
  const base = createSyncStoragePersister({
    storage: {
      getItem: (k) => storage.getString(k) ?? null,
      setItem: (k, v) => storage.set(k, v),
      removeItem: (k) => storage.remove(k),
    },
    key: PERSIST_KEY,
    throttleTime,
  });
  return {
    persistClient: (c) => base.persistClient(c),
    removeClient: () => base.removeClient(),
    restoreClient: async () => {
      try {
        const restored = await base.restoreClient();
        if (!restored) return undefined;
        return validatePersistedClient(restored);
      } catch {
        // Unparseable or malformed cache: throw the whole thing away.
        await base.removeClient();
        return undefined;
      }
    },
  };
}
