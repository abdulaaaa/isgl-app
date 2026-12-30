import { DEFAULT_CONTENT } from '../../shared/content';
import { withSchoolDhuhr } from '../../shared/school';
import { decMonth } from '../notifications/fixtures.testutil';
import {
  buildPrayerCalendar,
  defaultCalendarFeedOptions,
  feedQuery,
  parseFeedQuery,
  subscribeLinks,
  type CalendarFeedOptions,
} from './calendarFeed';

const NOW = new Date('2026-12-10T12:00:00Z');
const build = (over: Partial<CalendarFeedOptions> = {}, now = NOW) =>
  buildPrayerCalendar({
    months: [decMonth],
    options: { ...defaultCalendarFeedOptions(), ...over },
    now,
  });

/** Unfolded events as { PROP: value } maps. */
function events(ics: string): Record<string, string>[] {
  const lines = ics.replace(/\r\n /g, '').split('\r\n');
  const out: Record<string, string>[] = [];
  let cur: Record<string, string> | null = null;
  for (const l of lines) {
    if (l === 'BEGIN:VEVENT') cur = {};
    else if (l === 'END:VEVENT') {
      out.push(cur!);
      cur = null;
    } else if (cur) {
      const i = l.indexOf(':');
      cur[l.slice(0, i)] = l.slice(i + 1);
    }
  }
  return out;
}

const uid = (date: string, what: string) => `${date}-${what}@isgl-prayer.web.app`;

describe('buildPrayerCalendar', () => {
  it('is a valid calendar: CRLF line ends and every line at most 75 octets', () => {
    const ics = build();
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
    for (const line of ics.split('\r\n')) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
    expect(ics).toContain('X-WR-CALNAME:ISGL prayer times');
  });

  it('builds each event around the Iqamah, starting early by the chosen minutes', () => {
    // Dec 15: Fajr Iqamah 7:15 AM EST. 5 minutes early, 30 minutes long.
    const fajr = events(build()).find((e) => e.UID === uid('2026-12-15', 'fajr'))!;
    expect(fajr.DTSTART).toBe('20261215T121000Z');
    expect(fajr.DTEND).toBe('20261215T124000Z');
    expect(fajr.SUMMARY).toBe('🕌 Fajr');
    expect(fajr.LOCATION).toBe(
      'Islamic Society of Greater Lafayette\\, 1022 1st Street\\, West Lafayette\\, IN 47906',
    );
    expect(fajr.DESCRIPTION).toContain('Iqamah 7:15 AM');
    expect(fajr.DESCRIPTION).toContain('⚠️ Iqamah changed today (was 7:05 AM).');
  });

  it('can use the Athan instead', () => {
    const ev = events(
      build(
        { anchor: 'athan', minutesBefore: 0, durationMinutes: 15 },
        new Date('2026-12-01T12:00:00Z'),
      ),
    );
    const asr = ev.find((e) => e.UID === uid('2026-12-01', 'asr'))!;
    // Asr Athan 3:03 PM EST on Dec 1.
    expect(asr.DTSTART).toBe('20261201T200300Z');
    expect(asr.DTEND).toBe('20261201T201800Z');
  });

  it("puts Jumu'ah in place of Friday Dhuhr, one event per congregation", () => {
    const friday = decMonth.days.find((d) => d.jumuah.length > 0)!;
    const ev = events(build());
    expect(ev.some((e) => e.UID === uid(friday.date, 'dhuhr'))).toBe(false);
    friday.jumuah.forEach((j, i) => {
      const e = ev.find((x) => x.UID === uid(friday.date, `jumuah-${i + 1}`))!;
      expect(e.DESCRIPTION).toContain(j.label.replace(/,/g, '\\,'));
    });
  });

  it("adds the khutbah topic to each Jumu'ah that has one", () => {
    const days = decMonth.days.map((d) => ({
      ...d,
      jumuah: d.jumuah.map((j) => ({ ...j, topic: 'Example topic' })),
    }));
    const options = { ...defaultCalendarFeedOptions(), items: ['jumuah' as const] };
    const make = (month: typeof decMonth) =>
      events(buildPrayerCalendar({ months: [month], options, now: NOW }));
    const ev = make({ ...decMonth, days });
    expect(ev.length).toBeGreaterThan(1);
    for (const e of ev) expect(e.DESCRIPTION).toContain('Topic: Example topic');
    for (const e of make(decMonth)) expect(e.DESCRIPTION).not.toContain('Topic');
  });

  it('keeps Friday Dhuhr when Jumu’ah is not chosen', () => {
    const friday = decMonth.days.find((d) => d.jumuah.length > 0)!;
    const ev = events(build({ items: ['dhuhr'] }));
    expect(ev.some((e) => e.UID === uid(friday.date, 'dhuhr'))).toBe(true);
    expect(ev.every((e) => e.UID!.includes('-dhuhr@'))).toBe(true);
  });

  it('does not flag Maghrib following sunset as a change', () => {
    const ev = events(build({ items: ['maghrib'] }));
    expect(ev.some((e) => e.DESCRIPTION!.includes('changed'))).toBe(false);
  });

  it('drops days more than a week old and gives every event a stable, unique UID', () => {
    const ev = events(build());
    expect(ev.some((e) => e.UID === uid('2026-12-02', 'fajr'))).toBe(false);
    expect(ev.some((e) => e.UID === uid('2026-12-04', 'fajr'))).toBe(true);
    expect(new Set(ev.map((e) => e.UID)).size).toBe(ev.length);
    expect(events(build()).map((e) => e.UID)).toEqual(ev.map((e) => e.UID));
  });

  it('falls back to the Athan, and says so, when no Iqamah is published', () => {
    const month = {
      ...decMonth,
      days: decMonth.days.map((d) =>
        d.date === '2026-12-16' ? { ...d, iqamah: { ...d.iqamah, isha: null } } : d,
      ),
    };
    const ics = buildPrayerCalendar({
      months: [month],
      options: defaultCalendarFeedOptions(),
      now: NOW,
    });
    const isha = events(ics).find((e) => e.UID === uid('2026-12-16', 'isha'))!;
    expect(isha.DESCRIPTION).toContain('Iqamah: not published');
    expect(isha.DESCRIPTION).toContain('this event is at the Athan');
  });
});

describe('feed options', () => {
  it('round-trips through the query string', () => {
    const o: CalendarFeedOptions = {
      items: ['isha', 'fajr', 'jumuah'],
      anchor: 'athan',
      minutesBefore: 15,
      durationMinutes: 45,
    };
    // Fixed order, so the CDN keeps one copy per choice.
    expect(feedQuery(o)).toBe('p=fajr,isha,jumuah&at=athan&before=15&len=45');
    const q = Object.fromEntries(new URLSearchParams(feedQuery(o)));
    expect(parseFeedQuery(q)).toEqual({ ...o, items: ['fajr', 'isha', 'jumuah'] });
  });

  it('falls back to defaults for anything unusable instead of failing the feed', () => {
    expect(parseFeedQuery({})).toEqual(defaultCalendarFeedOptions());
    expect(parseFeedQuery({ p: 'nope', at: 'x', before: '7', len: '9999' })).toEqual(
      defaultCalendarFeedOptions(),
    );
    expect(parseFeedQuery({ p: ['fajr'], before: ['5'] })).toEqual(defaultCalendarFeedOptions());
  });

  it('links to each calendar app with the feed address encoded', () => {
    const l = subscribeLinks({ ...defaultCalendarFeedOptions(), items: ['fajr'] });
    expect(l.https).toBe(
      'https://isgl-prayer.web.app/api/prayer-times.ics?p=fajr&at=iqamah&before=5&len=30',
    );
    expect(l.webcal.startsWith('webcal://isgl-prayer.web.app/')).toBe(true);
    expect(new URL(l.google).searchParams.get('cid')).toBe(l.webcal);
    expect(new URL(l.outlook).searchParams.get('url')).toBe(l.https);
  });
});

it('gives Sunday School as the reason for a later Dhuhr, and Monday is no change', () => {
  const days = decMonth.days.map((d) => withSchoolDhuhr(d, DEFAULT_CONTENT.school));
  const ev = events(
    buildPrayerCalendar({
      months: [{ ...decMonth, days }],
      options: { ...defaultCalendarFeedOptions(), minutesBefore: 0 },
      now: NOW,
    }),
  );
  const dhuhr = (date: string) => ev.find((e) => e.UID === uid(date, 'dhuhr'))!;
  expect(dhuhr('2026-12-13').DTSTART).toBe('20261213T191000Z');
  expect(dhuhr('2026-12-13').DESCRIPTION).toContain('Iqamah 2:10 PM due to Sunday School');
  expect(dhuhr('2026-12-14').DESCRIPTION).not.toContain('changed');
});
