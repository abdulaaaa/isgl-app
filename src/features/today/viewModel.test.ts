import { decDays, decExtras } from '../../notifications/fixtures.testutil';
import {
  buildNightRows,
  buildTodayRows,
  formatDateHeading,
  formatShortDate,
  formatTime,
  staleness,
  spokenTalk,
  upcomingJumuah,
  upcomingJumuahDate,
} from './viewModel';

const day = (date: string) => decDays.find((d) => d.date === date)!;
const dec23 = day('2026-12-23');
const dec25 = day('2026-12-25');
const at = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00-05:00`);
const states = (rows: ReturnType<typeof buildTodayRows>) =>
  Object.fromEntries(rows.map((r) => [r.id, r.state]));

describe('formatTime', () => {
  it('formats in the masjid zone with a plain space', () => {
    expect(formatTime(at('2026-12-23', '06:42'))).toBe('6:42 AM');
    expect(formatTime(at('2026-12-23', '15:08'))).toBe('3:08 PM');
    expect(formatTime(at('2026-12-23', '12:05'))).toBe('12:05 PM');
    expect(formatTime(at('2026-12-23', '00:05'))).toBe('12:05 AM');
  });
  it('returns an em dash for null', () => {
    expect(formatTime(null)).toBe('\u2014');
  });
  it('does not depend on the process time zone', () => {
    // 2026-12-23T11:42Z is 6:42 AM in Indianapolis whatever TZ the test process uses.
    expect(formatTime(new Date('2026-12-23T11:42:00Z'))).toBe('6:42 AM');
    expect(formatTime(new Date('2026-12-23T11:42:00Z'), 'Asia/Tokyo')).toBe('8:42 PM');
  });
});

describe('date formatting', () => {
  it('formats headings from a YYYY-MM-DD string', () => {
    expect(formatDateHeading('2026-12-23')).toBe('Wednesday 23 December');
    expect(formatShortDate('2026-12-25')).toBe('Fri 25 Dec');
  });
});

describe('buildTodayRows', () => {
  const extras = { duha: decExtras['2026-12-23']!.duha };
  const rows = (now: Date) => buildTodayRows(dec23, extras, now, true);

  it('lists fajr, sunrise, duha, dhuhr, asr, maghrib, isha with both columns', () => {
    const r = rows(at('2026-12-23', '11:30'));
    expect(r.map((x) => x.id)).toEqual([
      'fajr',
      'sunrise',
      'duha',
      'dhuhr',
      'asr',
      'maghrib',
      'isha',
    ]);
    const asr = r.find((x) => x.id === 'asr')!;
    expect(asr.athan).toBe('3:08 PM');
    expect(asr.iqamah).toBe('3:30 PM');
    const sunrise = r.find((x) => x.id === 'sunrise')!;
    expect(sunrise.athan).toBe('8:08 AM');
    expect(sunrise.iqamah).toBeNull();
  });

  it('marks duha as calculated and omits it when unavailable', () => {
    expect(rows(at('2026-12-23', '11:30')).find((x) => x.id === 'duha')!.calculated).toBe(true);
    const none = buildTodayRows(dec23, { duha: null }, at('2026-12-23', '11:30'), true);
    expect(none.map((x) => x.id)).not.toContain('duha');
  });

  it('midmorning: fajr/sunrise done, duha current, dhuhr next', () => {
    expect(states(rows(at('2026-12-23', '11:30')))).toEqual({
      fajr: 'passed',
      sunrise: 'passed',
      duha: 'current',
      dhuhr: 'next',
      asr: 'future',
      maghrib: 'future',
      isha: 'future',
    });
  });

  it('before fajr nothing is current and fajr is next', () => {
    expect(states(rows(at('2026-12-23', '05:00')))).toEqual({
      fajr: 'next',
      sunrise: 'future',
      duha: 'future',
      dhuhr: 'future',
      asr: 'future',
      maghrib: 'future',
      isha: 'future',
    });
  });

  it('afternoon: asr current, maghrib next', () => {
    const s = states(rows(at('2026-12-23', '16:00')));
    expect(s.dhuhr).toBe('passed');
    expect(s.asr).toBe('current');
    expect(s.maghrib).toBe('next');
    expect(s.isha).toBe('future');
  });

  it('after isha: isha current, nothing next', () => {
    const s = states(rows(at('2026-12-23', '21:00')));
    expect(s.maghrib).toBe('passed');
    expect(s.isha).toBe('current');
    expect(Object.values(s)).not.toContain('next');
  });

  it('is exact at the athan instant', () => {
    expect(states(rows(at('2026-12-23', '12:47'))).dhuhr).toBe('current');
    expect(states(rows(new Date(at('2026-12-23', '12:47').getTime() - 1))).dhuhr).toBe('next');
  });

  it('uses state none for non-today dates', () => {
    const r = buildTodayRows(dec23, extras, at('2026-12-22', '11:30'), false);
    expect(new Set(r.map((x) => x.state))).toEqual(new Set(['none']));
    expect(r.find((x) => x.id === 'asr')!.a11yLabel).toBe('Asr. Athan 3:08 PM, Iqamah 3:30 PM.');
  });

  it('builds spoken labels with state', () => {
    const r = rows(at('2026-12-23', '11:30'));
    expect(r.find((x) => x.id === 'dhuhr')!.a11yLabel).toBe(
      'Dhuhr. Athan 12:47 PM, Iqamah 1:30 PM. Next.',
    );
    expect(r.find((x) => x.id === 'fajr')!.a11yLabel).toBe(
      'Fajr. Athan 6:46 AM, Iqamah 7:15 AM. Time has passed.',
    );
    expect(r.find((x) => x.id === 'duha')!.a11yLabel).toMatch(/^Duha\. .* calculated\. Now\.$/);
    expect(r.find((x) => x.id === 'asr')!.a11yLabel).toBe('Asr. Athan 3:08 PM, Iqamah 3:30 PM.');
  });
});

describe('buildTodayRows on Friday', () => {
  const extras = { duha: decExtras['2026-12-25']!.duha };
  const rows = (now: Date) => buildTodayRows(dec25, extras, now, true);

  it("replaces Dhuhr with a Jumu'ah row that lists congregations, not a Dhuhr iqamah", () => {
    const r = rows(at('2026-12-25', '09:00'));
    expect(r.map((x) => x.id)).toEqual([
      'fajr',
      'sunrise',
      'duha',
      'jumuah',
      'asr',
      'maghrib',
      'isha',
    ]);
    const j = r.find((x) => x.id === 'jumuah')!;
    expect(j.label).toBe("Jumu'ah");
    expect(j.athan).toBe('12:48 PM');
    expect(j.iqamah).toBeNull();
    expect(j.congregations).toEqual([
      { label: "1st Jumu'ah", time: '12:45 PM', khateeb: 'Unknown' },
      { label: "2nd Jumu'ah", time: '1:30 PM', khateeb: 'Unknown' },
    ]);
    expect(j.a11yLabel).toBe(
      "Jumu'ah. Dhuhr Athan 12:48 PM. Congregations: 1st Jumu'ah 12:45 PM, khateeb Unknown; 2nd Jumu'ah 1:30 PM, khateeb Unknown. Next.",
    );
  });

  it('becomes current from the first congregation, even before Dhuhr athan', () => {
    expect(states(rows(at('2026-12-25', '12:46'))).jumuah).toBe('current');
    expect(states(rows(at('2026-12-25', '12:30'))).jumuah).toBe('next');
    expect(states(rows(at('2026-12-25', '14:00'))).jumuah).toBe('current');
    expect(states(rows(at('2026-12-25', '15:30'))).jumuah).toBe('passed');
  });
});

describe('buildNightRows', () => {
  it('labels midnight and last third as calculated', () => {
    const x = decExtras['2026-12-23']!;
    const r = buildNightRows({ midnight: at('2026-12-24', '00:07'), lastThird: x.lastThird });
    expect(r.map((n) => n.id)).toEqual(['midnight', 'lastThird']);
    expect(r[0]!.label).toBe('Islamic midnight');
    expect(r[0]!.time).toBe('12:07 AM');
    expect(r[1]!.label).toBe('Last third of the night');
    expect(r[0]!.a11yLabel).toBe('Islamic midnight. 12:07 AM, calculated.');
  });
  it('omits unavailable times', () => {
    expect(buildNightRows({ midnight: null, lastThird: null })).toEqual([]);
  });
});

describe('upcomingJumuahDate', () => {
  it('is the next Friday on or after today', () => {
    expect(upcomingJumuahDate('2026-12-23', at('2026-12-23', '11:30'), dec23)).toBe('2026-12-25');
    expect(upcomingJumuahDate('2026-12-26', at('2026-12-26', '11:30'), null)).toBe('2027-01-01');
  });
  it('stays on Friday until the last congregation has passed', () => {
    expect(upcomingJumuahDate('2026-12-25', at('2026-12-25', '09:00'), dec25)).toBe('2026-12-25');
    expect(upcomingJumuahDate('2026-12-25', at('2026-12-25', '13:29'), dec25)).toBe('2026-12-25');
    expect(upcomingJumuahDate('2026-12-25', at('2026-12-25', '13:31'), dec25)).toBe('2027-01-01');
  });
  it('stays on Friday when its data is not yet known', () => {
    expect(upcomingJumuahDate('2026-12-25', at('2026-12-25', '13:31'), null)).toBe('2026-12-25');
  });
});

describe('upcomingJumuah', () => {
  it('is not published yet, rather than not held, while the day has only Athan times', () => {
    const none = { ...dec25, jumuah: [] };
    const iqamah = { fajr: null, dhuhr: null, asr: null, maghrib: null, isha: null };
    const status = (day: typeof dec25) =>
      upcomingJumuah({ status: 'ready', day }, '2026-12-25').status;
    expect(status(none)).toBe('none');
    expect(status({ ...none, iqamah })).toBe('unpublished');
  });
  it('summarises congregations and the date', () => {
    const j = upcomingJumuah({ status: 'ready', day: dec25 }, '2026-12-25');
    expect(j).toEqual({
      status: 'ready',
      date: '2026-12-25',
      dateLabel: 'Fri 25 Dec',
      congregations: [
        { label: "1st Jumu'ah", time: '12:45 PM', khateeb: 'Unknown' },
        { label: "2nd Jumu'ah", time: '1:30 PM', khateeb: 'Unknown' },
      ],
    });
  });
  it('shows the khateeb name when one is set', () => {
    const named = {
      ...dec25,
      jumuah: dec25.jumuah.map((j, i) => ({ ...j, khateeb: i === 0 ? 'Sohail' : null })),
    };
    const j = upcomingJumuah({ status: 'ready', day: named }, '2026-12-25');
    expect(j.status === 'ready' && j.congregations.map((c) => c.khateeb)).toEqual([
      'Sohail',
      'Unknown',
    ]);
  });
  it('gives the topic with each talk, on screen and out loud, only when there is one', () => {
    const day = { ...dec25, jumuah: dec25.jumuah.map((j) => ({ ...j, topic: 'Example topic' })) };
    const j = upcomingJumuah({ status: 'ready', day }, '2026-12-25');
    const talks = j.status === 'ready' ? j.congregations : [];
    expect(talks.map((c) => c.topic)).toEqual(['Example topic', 'Example topic']);
    expect(spokenTalk(talks[0]!)).toBe('khateeb Unknown, topic Example topic');
    expect(spokenTalk({ ...talks[0]!, topic: undefined })).toBe('khateeb Unknown');
  });
  it('reports unpublished and loading honestly', () => {
    expect(upcomingJumuah({ status: 'unpublished', day: null }, '2027-01-01').status).toBe(
      'unpublished',
    );
    expect(upcomingJumuah({ status: 'error', day: null }, '2027-01-01').status).toBe('error');
    expect(upcomingJumuah({ status: 'loading', day: null }, '2027-01-01').status).toBe('loading');
  });
});

describe('staleness', () => {
  const now = new Date('2026-12-23T16:30:00Z');
  it('is quiet for fresh live data', () => {
    expect(
      staleness(
        { lastSyncedAt: '2026-12-23T10:30:00Z', isFromCache: false, isOffline: false },
        now,
      ),
    ).toBeNull();
  });
  it('is quiet for recent saved times (reopening the app is not news)', () => {
    expect(
      staleness({ lastSyncedAt: '2026-12-23T13:30:00Z', isFromCache: true, isOffline: false }, now),
    ).toBeNull();
  });
  it('shows relative time when offline or older than 36 hours', () => {
    expect(
      staleness({ lastSyncedAt: '2026-12-23T16:10:00Z', isFromCache: false, isOffline: true }, now),
    ).toBe('Showing saved times \u00b7 updated 20 minutes ago');
    expect(
      staleness({ lastSyncedAt: '2026-12-20T16:30:00Z', isFromCache: true, isOffline: false }, now),
    ).toBe('Showing saved times \u00b7 updated 3 days ago');
  });
  it('shows when older than 36 hours even if marked live', () => {
    expect(
      staleness(
        { lastSyncedAt: '2026-12-21T16:30:00Z', isFromCache: false, isOffline: false },
        now,
      ),
    ).toBe('Showing saved times \u00b7 updated 2 days ago');
    expect(
      staleness(
        { lastSyncedAt: '2026-12-22T04:30:00Z', isFromCache: false, isOffline: false },
        now,
      ),
    ).toBeNull();
  });
  it('handles an unknown sync time', () => {
    expect(staleness({ lastSyncedAt: null, isFromCache: true, isOffline: false }, now)).toBe(
      'Showing saved times',
    );
  });
});

describe('upcomingJumuah states', () => {
  it('distinguishes a failed load from an unpublished day', () => {
    expect(upcomingJumuah({ status: 'error', day: null }, '2026-12-25').status).toBe('error');
    expect(upcomingJumuah({ status: 'unpublished', day: null }, '2026-12-25').status).toBe(
      'unpublished',
    );
  });
  it('reports "none" when the day is published but lists no congregations', () => {
    const noJumuah = { ...dec25, jumuah: [] };
    expect(upcomingJumuah({ status: 'ready', day: noJumuah }, '2026-12-25').status).toBe('none');
  });
  it('lists congregations when present', () => {
    const info = upcomingJumuah({ status: 'ready', day: dec25 }, '2026-12-25');
    expect(info.status === 'ready' && info.congregations.map((c) => c.time)).toEqual([
      '12:45 PM',
      '1:30 PM',
    ]);
  });
});

describe('Sunday School', () => {
  it('is given as the reason beside that day\u2019s Dhuhr only', () => {
    const sunday = { ...day('2026-12-13'), dhuhrForSchool: true as const };
    const rows = buildTodayRows(sunday, { duha: null }, at('2026-12-13', '09:00'), false);
    const dhuhr = rows.find((r) => r.id === 'dhuhr')!;
    expect(dhuhr.note).toBe('Iqamah due to Sunday School');
    expect(dhuhr.a11yLabel).toMatch(/, due to Sunday School\.$/);
    expect(rows.filter((r) => r.note)).toHaveLength(1);
  });
});
