import { QueryClient } from '@tanstack/react-query';

import { ScheduleValidationError } from './scheduleSource';

/** Persisted entries expire after 60 days (see persist.ts). */
export const SIXTY_DAYS_MS = 60 * 24 * 60 * 60 * 1000;
/** Opening, foregrounding and reconnecting re-read what is older than this. */
export const STALE_TIME_MS = 5 * 60 * 1000;

/**
 * gcTime must NOT be 60 days: setTimeout caps at ~24.8 days and larger delays fire after 1 ms,
 * which would garbage-collect (and then un-persist) unobserved months immediately. Months are
 * tiny, so keep them in memory for the session and let the persister's 60-day maxAge bound them.
 */
const IN_MEMORY_GC_TIME = Infinity;

/** Retry transient failures twice; a malformed schedule won't fix itself, so never retry it. */
const retrySchedule = (failureCount: number, error: unknown) =>
  !(error instanceof ScheduleValidationError) && failureCount < 2;
const scheduleRetryDelay = (attempt: number) => Math.min(1000 * 2 ** attempt, 30_000);

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        gcTime: IN_MEMORY_GC_TIME,
        staleTime: STALE_TIME_MS,
        retry: retrySchedule,
        retryDelay: scheduleRetryDelay,
      },
    },
  });
}
