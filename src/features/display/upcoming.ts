import { localDate } from '../../../shared/fobs';
import { hasStarted, type PublicEvent } from '../../../shared/services';

export type Upcoming = PublicEvent & { state: 'now' | 'today' | 'later' };

/** What is on now or still to come, in order. */
export function upcoming(events: readonly PublicEvent[], now: Date): Upcoming[] {
  const today = localDate(now);
  return events
    .filter((e) => !hasStarted({ date: e.date, start: e.end }, now))
    .map((e) => ({
      ...e,
      state: hasStarted(e, now) ? 'now' : e.date === today ? 'today' : 'later',
    }));
}

/** How many cards of this height fit, always at least one. */
export const perPage = (space: number, card: number) => Math.max(1, Math.floor(space / card));
