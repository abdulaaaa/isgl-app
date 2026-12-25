// The public list of events: approved bookings whose owner agreed to have them listed. It changes in
// the same transaction as the booking, so an event can't stay listed after it was cancelled.
import { localDate } from '../../../shared/fobs';
import { toPublicEvent, type PublicEvent, type ServiceRequest } from '../../../shared/services';
import type { ServiceTx } from './store';

/** Far more than a year of events; it only keeps the document from growing without end. */
const MAX_LISTED = 500;

const DAY = 86_400_000;

/** Reads the list now, as reads must come first. Call the result with what has changed. */
export async function relist(
  tx: ServiceTx,
  now: number,
): Promise<(changed: ServiceRequest[]) => void> {
  const before = await tx.listed();
  // The first time, events approved before there was a list join it.
  const start = before
    ? []
    : (await tx.spacesFrom(localDate(new Date(now)))).flatMap((r) => toPublicEvent(r) ?? []);
  return (changed) => {
    const ids = new Set(changed.map((r) => r.id));
    const today = localDate(new Date(now));
    const next: PublicEvent[] = [
      ...(before ?? start).filter((e) => !ids.has(e.id)),
      ...changed.flatMap((r) => toPublicEvent(r) ?? []),
    ]
      // A month is kept, so that the Calendar still shows what has just been.
      .filter((e) => Date.parse(today) - Date.parse(e.date) <= 31 * DAY)
      .sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`))
      .slice(-MAX_LISTED);
    if (JSON.stringify(next) !== JSON.stringify(before ?? [])) tx.putListed(next, now);
  };
}
