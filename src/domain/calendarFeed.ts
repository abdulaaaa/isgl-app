// Prayer times as a subscribable calendar (iCalendar, RFC 5545). Pure: shared by the app, which
// builds the subscription link, and the prayerCalendar function, which serves the feed from the
// stored schedule. A calendar app that subscribes re-reads the feed on its own, so a time ISGL
// changes reaches the user's calendar without them doing anything.
import { z } from 'zod';

import type { MonthScheduleDoc } from '../../shared/schema';
import { DUE_TO_SCHOOL } from '../../shared/school';
import { MASJID } from '../config/masjid';
import { wallTimeToInstant } from './time';
import { isNotableShift } from './timeShift';

const FEED_PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type FeedPrayer = (typeof FEED_PRAYERS)[number];
export type FeedItem = FeedPrayer | 'jumuah';
export const FEED_ITEMS: readonly FeedItem[] = [...FEED_PRAYERS, 'jumuah'];

export const FEED_MINUTES_BEFORE = [0, 5, 10, 15] as const;
export const FEED_DURATIONS = [15, 20, 30, 45, 60] as const;

export const calendarFeedOptionsSchema = z.object({
  /** Prayers (and Jumu'ah) that get an event. At least one. */
  items: z.array(z.enum(FEED_ITEMS as [FeedItem, ...FeedItem[]])).min(1),
  /** Which time the event is built around. Jumu'ah always uses the congregation time. */
  anchor: z.enum(['iqamah', 'athan']),
  /** The event starts this long before the anchor, so the user has time to get there. */
  minutesBefore: z.literal(FEED_MINUTES_BEFORE),
  durationMinutes: z.literal(FEED_DURATIONS),
});
export type CalendarFeedOptions = z.infer<typeof calendarFeedOptionsSchema>;

export const defaultCalendarFeedOptions = (): CalendarFeedOptions => ({
  items: [...FEED_ITEMS],
  anchor: 'iqamah',
  minutesBefore: 5,
  durationMinutes: 30,
});

const FEED_PATH = '/api/prayer-times.ics';
const FEED_ORIGIN = 'https://isgl-prayer.web.app';
const UID_DOMAIN = 'isgl-prayer.web.app';

/** Query string for the options, in a fixed order so the CDN caches one copy per choice. */
export function feedQuery(o: CalendarFeedOptions): string {
  const items = FEED_ITEMS.filter((i) => o.items.includes(i));
  return `p=${items.join(',')}&at=${o.anchor}&before=${o.minutesBefore}&len=${o.durationMinutes}`;
}

function feedUrl(o: CalendarFeedOptions, origin: string = FEED_ORIGIN): string {
  return `${origin}${FEED_PATH}?${feedQuery(o)}`;
}

/** Links that open each calendar app's own "subscribe" screen for the feed. */
export function subscribeLinks(o: CalendarFeedOptions) {
  const https = feedUrl(o);
  const webcal = https.replace(/^https:/, 'webcal:');
  return {
    https,
    webcal,
    google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`,
    outlook:
      'https://outlook.live.com/calendar/0/addfromweb?url=' +
      encodeURIComponent(https) +
      '&name=' +
      encodeURIComponent(`${MASJID.shortName} prayer times`),
  };
}

/**
 * Options from a request's query. A subscribed calendar keeps its URL for years, so a bad or
 * missing value falls back to its default instead of failing the whole feed.
 */
export function parseFeedQuery(q: Record<string, unknown>): CalendarFeedOptions {
  const d = defaultCalendarFeedOptions();
  const str = (v: unknown) => (typeof v === 'string' ? v : undefined);
  const num = (v: unknown) => {
    const s = str(v);
    return s !== undefined && /^\d{1,3}$/.test(s) ? Number(s) : NaN;
  };
  const p = str(q.p);
  const items = p ? FEED_ITEMS.filter((i) => p.split(',').includes(i)) : d.items;
  const before = num(q.before);
  const len = num(q.len);
  return {
    items: items.length > 0 ? items : d.items,
    anchor: str(q.at) === 'athan' ? 'athan' : str(q.at) === 'iqamah' ? 'iqamah' : d.anchor,
    minutesBefore: (FEED_MINUTES_BEFORE as readonly number[]).includes(before)
      ? (before as CalendarFeedOptions['minutesBefore'])
      : d.minutesBefore,
    durationMinutes: (FEED_DURATIONS as readonly number[]).includes(len)
      ? (len as CalendarFeedOptions['durationMinutes'])
      : d.durationMinutes,
  };
}

const LABEL: Record<FeedPrayer, string> = {
  fajr: 'Fajr',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  maghrib: 'Maghrib',
  isha: 'Isha',
};

const MINUTE_MS = 60_000;

/** "6:40 AM" from "06:40". */
function wallTo12h(t: string): string {
  const [h, m] = t.split(':').map(Number) as [number, number];
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** 20261224T113000Z */
function icsUtc(at: Date): string {
  return at
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}

/** RFC 5545 TEXT escaping. */
function esc(s: string): string {
  return s
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/** Fold to 75 octets per line (RFC 5545 §3.1) without splitting a UTF-8 character. */
function fold(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let cur = '';
  let curBytes = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    const limit = out.length === 0 ? 75 : 74; // continuation lines start with a space
    if (curBytes + b > limit) {
      out.push(cur);
      cur = '';
      curBytes = 0;
    }
    cur += ch;
    curBytes += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}

interface FeedEvent {
  uid: string;
  start: Date;
  end: Date;
  summary: string;
  description: string;
}

export interface BuildFeedInput {
  months: MonthScheduleDoc[];
  options: CalendarFeedOptions;
  /** Used for DTSTAMP and to drop days long past. */
  now: Date;
  /** Days before today that stay in the feed (calendar apps delete events that disappear). */
  keepPastDays?: number;
}

/** Build the .ics text. Only ISGL's own published times are used; nothing is calculated. */
export function buildPrayerCalendar(input: BuildFeedInput): string {
  const { months, options, now } = input;
  const keepPastDays = input.keepPastDays ?? 7;
  const cutoff = now.getTime() - keepPastDays * 86_400_000;
  const days = [...months]
    .sort((a, b) => a.month.localeCompare(b.month))
    .flatMap((m) => m.days.map((d) => ({ d, tz: m.timezone })));

  const events: FeedEvent[] = [];
  const lastIqamah: Partial<Record<FeedPrayer, string | null>> = {};
  let lastJumuah: string[] | null = null;

  for (const { d, tz } of days) {
    for (const prayer of FEED_PRAYERS) {
      const athan = d.athan[prayer];
      const iqamah = d.iqamah[prayer];
      const prev = lastIqamah[prayer];
      const forSchool = prayer === 'dhuhr' && d.dhuhrForSchool === true;
      // Monday goes back to the usual time, which is no change.
      if (!forSchool) lastIqamah[prayer] = iqamah;
      if (!options.items.includes(prayer)) continue;
      // Jumu'ah replaces Dhuhr at the masjid on Fridays when the user also wants Jumu'ah.
      const isFriday = d.jumuah.length > 0;
      if (prayer === 'dhuhr' && isFriday && options.items.includes('jumuah')) continue;

      const anchorWall = options.anchor === 'iqamah' ? (iqamah ?? athan) : athan;
      if (!anchorWall) continue;
      const anchorAt = wallTimeToInstant(d.date, anchorWall, tz);
      if (anchorAt.getTime() < cutoff) continue;

      const lines: string[] = [];
      if (athan) lines.push(`Athan ${wallTo12h(athan)}`);
      const why = forSchool ? ` ${DUE_TO_SCHOOL}` : '';
      lines.push(iqamah ? `Iqamah ${wallTo12h(iqamah)}${why}` : 'Iqamah: not published');
      if (options.anchor === 'iqamah' && !iqamah) {
        lines.push('No Iqamah time is published for this day, so this event is at the Athan.');
      }
      if (iqamah && prev && isNotableShift(prev, iqamah)) {
        lines.push(`⚠️ Iqamah changed today (was ${wallTo12h(prev)}).`);
      }
      events.push({
        uid: `${d.date}-${prayer}@${UID_DOMAIN}`,
        start: new Date(anchorAt.getTime() - options.minutesBefore * MINUTE_MS),
        end: new Date(
          anchorAt.getTime() + (options.durationMinutes - options.minutesBefore) * MINUTE_MS,
        ),
        summary: `🕌 ${LABEL[prayer]}`,
        description: lines.join('\n'),
      });
    }

    if (d.jumuah.length > 0) {
      const before = lastJumuah;
      const changed =
        before !== null && d.jumuah.some((j, i) => before[i] && isNotableShift(before[i]!, j.time));
      lastJumuah = d.jumuah.map((j) => j.time);
      if (!options.items.includes('jumuah')) continue;
      d.jumuah.forEach((j, i) => {
        const at = wallTimeToInstant(d.date, j.time, tz);
        if (at.getTime() < cutoff) return;
        const lines = [`${j.label} ${wallTo12h(j.time)}`];
        if (j.khateeb) lines.push(`Khateeb: ${j.khateeb}`);
        if (j.topic) lines.push(`Topic: ${j.topic}`);
        if (changed) lines.push('⚠️ Jumu\u2019ah times changed from last week.');
        events.push({
          uid: `${d.date}-jumuah-${i + 1}@${UID_DOMAIN}`,
          start: new Date(at.getTime() - options.minutesBefore * MINUTE_MS),
          end: new Date(
            at.getTime() + (options.durationMinutes - options.minutesBefore) * MINUTE_MS,
          ),
          summary: d.jumuah.length > 1 ? `🕌 ${j.label}` : '🕌 Jumu\u2019ah',
          description: lines.join('\n'),
        });
      });
    }
  }

  const footer =
    `\n\nTimes from ${MASJID.shortName} via Masjidal. ` +
    'This calendar updates itself when ISGL changes a time.';
  const stamp = icsUtc(now);
  const out = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ISGL//Prayer Times//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc(`${MASJID.shortName} prayer times`)}`,
    `X-WR-CALDESC:${esc(`Prayer times at the ${MASJID.name}`)}`,
    `X-WR-TIMEZONE:${MASJID.timeZone}`,
    // Hints for clients that honour them (Apple, Outlook); Google refreshes on its own schedule.
    'REFRESH-INTERVAL;VALUE=DURATION:PT6H',
    'X-PUBLISHED-TTL:PT6H',
  ];
  for (const e of events) {
    out.push(
      'BEGIN:VEVENT',
      `UID:${e.uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${icsUtc(e.start)}`,
      `DTEND:${icsUtc(e.end)}`,
      `SUMMARY:${esc(e.summary)}`,
      `LOCATION:${esc(`${MASJID.name}, ${MASJID.address}`)}`,
      `DESCRIPTION:${esc(e.description + footer)}`,
      'TRANSP:OPAQUE',
      'END:VEVENT',
    );
  }
  out.push('END:VCALENDAR');
  return out.map(fold).join('\r\n') + '\r\n';
}
