import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { Platform } from 'react-native';

import { demoScheduleEnabled } from '../data/demoSource';
import recorded from '../data/fixtures/boilerlink-msa.json';
import {
  fetchMsaEvents,
  msaEventsQueryKey,
  parseMsaEvents,
  type MsaEvent,
} from '../data/msaEventsSource';
import { addMonths } from '../domain/time';

const ONE_HOUR = 60 * 60 * 1000;

export type MsaEventsState =
  | { status: 'loading'; events: [] }
  | { status: 'ready'; events: MsaEvent[] }
  /** Offline, BoilerLink down, or a web browser (BoilerLink blocks cross-site requests). */
  | { status: 'unavailable'; events: [] };

/** Events touching a local month (YYYY-MM). */
export function eventsInMonth(events: readonly MsaEvent[], month: string): MsaEvent[] {
  const first = `${month}-01`;
  const next = `${addMonths(month, 1)}-01`;
  return events.filter((e) => e.startDate < next && e.endDate >= first);
}

/** Purdue MSA events for the month on screen, live from BoilerLink. */
export function useMsaEvents(month: string): MsaEventsState {
  const demo = demoScheduleEnabled();
  // The web demo replays a recorded BoilerLink reply, like the demo prayer schedule.
  const demoEvents = useMemo(
    () => (demo ? eventsInMonth(parseMsaEvents(recorded), month) : null),
    [demo, month],
  );
  const live = !demo && Platform.OS !== 'web';
  const q = useQuery({
    queryKey: msaEventsQueryKey(month),
    queryFn: ({ signal }) => fetchMsaEvents(month, signal),
    staleTime: ONE_HOUR,
    retry: 1,
    enabled: live,
  });
  if (demoEvents) return { status: 'ready', events: demoEvents };
  if (!live || q.isError) return { status: 'unavailable', events: [] };
  if (q.data) return { status: 'ready', events: q.data };
  return { status: 'loading', events: [] };
}
