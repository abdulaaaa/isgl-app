// ISGL's own public events. Like MSA's, they aren't kept on the device, so that a cancelled event
// can't be shown from an old copy.
import { useQuery } from '@tanstack/react-query';

import type { PublicEvent } from '../../shared/services';
import { STALE_TIME_MS } from './queryClient';
import { useScheduleSource } from './scheduleSource';

export const ISGL_EVENTS = ['isglEvents'] as const;
const NONE: PublicEvent[] = [];

/** `refreshMs` is for a screen left open all day. */
export function useIsglEvents(refreshMs?: number): {
  status: 'loading' | 'ready' | 'unavailable';
  events: PublicEvent[];
} {
  const source = useScheduleSource();
  const q = useQuery({
    queryKey: ISGL_EVENTS,
    queryFn: async () => (await source.getEvents?.()) ?? NONE,
    staleTime: STALE_TIME_MS,
    refetchInterval: refreshMs ?? false,
  });
  if (q.data) return { status: 'ready', events: q.data };
  const failed = q.isError || q.fetchStatus === 'paused';
  return { status: failed ? 'unavailable' : 'loading', events: NONE };
}
