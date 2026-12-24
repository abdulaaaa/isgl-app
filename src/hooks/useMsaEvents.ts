import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { Platform } from 'react-native';

import { demoScheduleEnabled } from '../data/demoSource';
import recorded from '../data/fixtures/boilerlink-msa.json';
import {
  fetchMsaEvents,
  msaEventsQueryKey,
  msaEventsUrl,
  msaEventsWebUrl,
  parseMsaEvents,
  type MsaEvent,
} from '../data/msaEventsSource';
import { addMonths } from '../domain/time';

/** Opening the app re-checks, but no more often than this. */
const ONE_MINUTE = 60 * 1000;

export type MsaEventsState =
  | { status: 'loading'; events: [] }
  | { status: 'ready'; events: MsaEvent[] }
  /** Offline, or BoilerLink down. */
  | { status: 'unavailable'; events: [] };

/** Events touching a local month (YYYY-MM). */
export function eventsInMonth(events: readonly MsaEvent[], month: string): MsaEvent[] {
  const first = `${month}-01`;
  const next = `${addMonths(month, 1)}-01`;
  return events.filter((e) => e.startDate < next && e.endDate >= first);
}

/** Purdue MSA events for the month on screen, live from BoilerLink (via our own site on web). */
export function useMsaEvents(month: string): MsaEventsState {
  const demo = demoScheduleEnabled();
  // The web demo replays a recorded BoilerLink reply, like the demo prayer schedule.
  const demoEvents = useMemo(
    () => (demo ? eventsInMonth(parseMsaEvents(recorded), month) : null),
    [demo, month],
  );
  const q = useQuery({
    queryKey: msaEventsQueryKey(month),
    queryFn: ({ signal }) =>
      fetchMsaEvents(
        month,
        signal,
        Platform.OS === 'web' ? msaEventsWebUrl(month) : msaEventsUrl(month),
      ),
    staleTime: ONE_MINUTE,
    retry: 1,
    enabled: !demo,
  });
  if (demoEvents) return { status: 'ready', events: demoEvents };
  // A failed re-check keeps the events already fetched.
  if (q.data) return { status: 'ready', events: q.data };
  if (q.isError) return { status: 'unavailable', events: [] };
  return { status: 'loading', events: [] };
}
