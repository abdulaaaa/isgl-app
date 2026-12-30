import type { MonthScheduleDoc } from '../../shared/schema';
import { buildPrayerCalendar, parseFeedQuery } from '../../src/domain/calendarFeed';
import { addMonths } from '../../src/domain/time';
import { localDate, pad, type ScheduleStore } from './sync';

export interface CalendarReply {
  status: number;
  cacheControl: string;
  contentType: string;
  body: string;
}

/**
 * The subscribable prayer-times calendar, built from the stored schedule (never Masjidal). Covers
 * last month's final week, this month and next month, as far as they are stored.
 */
export async function prayerCalendarReply(
  query: Record<string, unknown>,
  store: Pick<ScheduleStore, 'getMonth'>,
  now: Date,
  onError: (message: string) => void = () => undefined,
): Promise<CalendarReply> {
  try {
    const { y, m } = localDate(now);
    const thisMonth = `${y}-${pad(m)}`;
    const wanted = [addMonths(thisMonth, -1), thisMonth, addMonths(thisMonth, 1)];
    const months = (await Promise.all(wanted.map((k) => store.getMonth(k)))).filter(
      // Without its Iqamah times, a month would put events at the wrong time.
      (d): d is MonthScheduleDoc => d !== null && !d.athanOnly,
    );
    if (months.length === 0) throw new Error('no stored months');
    return {
      status: 200,
      // Times change at most once a day (the 02:00 sync); calendar apps poll every few hours.
      cacheControl: 'public, max-age=1800, s-maxage=3600',
      contentType: 'text/calendar; charset=utf-8',
      body: buildPrayerCalendar({ months, options: parseFeedQuery(query), now }),
    };
  } catch (e) {
    onError((e as Error).message);
    // A short-lived error: the calendar app keeps its last good copy and tries again later.
    return {
      status: 503,
      cacheControl: 'no-store',
      contentType: 'text/plain; charset=utf-8',
      body: 'Prayer times are unavailable right now.',
    };
  }
}
