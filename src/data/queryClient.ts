import { QueryClient } from '@tanstack/react-query';

/** Persisted entries expire after 60 days (see persist.ts). */
export const SIXTY_DAYS_MS = 60 * 24 * 60 * 60 * 1000;
export const STALE_TIME_MS = 6 * 60 * 60 * 1000;

/**
 * gcTime must NOT be 60 days: setTimeout caps at ~24.8 days and larger delays fire after 1 ms,
 * which would garbage-collect (and then un-persist) unobserved months immediately. Months are
 * tiny, so keep them in memory for the session and let the persister's 60-day maxAge bound them.
 */
export const IN_MEMORY_GC_TIME = Infinity;

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { gcTime: IN_MEMORY_GC_TIME, staleTime: STALE_TIME_MS } },
  });
}
