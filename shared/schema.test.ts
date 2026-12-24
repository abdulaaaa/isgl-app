import fixture from '../functions/test/fixtures/masjidal-2026-12.json';
import {
  DayScheduleDocSchema,
  MonthScheduleDocSchema,
  SCHEMA_VERSION,
  SyncMetaDocSchema,
  WallTimeSchema,
} from './schema';

const day = (date: string, over: Record<string, unknown> = {}) => ({
  date,
  hijri: { day: 14, month: 7, monthName: 'Rajab', year: 1448 },
  athan: {
    fajr: '06:31',
    sunrise: '07:52',
    dhuhr: '12:37',
    asr: '15:03',
    maghrib: '17:24',
    isha: '18:42',
  },
  iqamah: { fajr: '07:05', dhuhr: '13:30', asr: '15:30', maghrib: '17:34', isha: null },
  jumuah: [{ label: "1st Jumu'ah", time: '12:45' }],
  ...over,
});

const month = (days: unknown[], over: Record<string, unknown> = {}) => ({
  month: '2026-12',
  timezone: 'America/Indiana/Indianapolis',
  days,
  hash: 'abc',
  fetchedAt: '2026-12-23T12:00:00.000Z',
  schemaVersion: 1,
  ...over,
});

describe('schema', () => {
  it('exports SCHEMA_VERSION = 1', () => expect(SCHEMA_VERSION).toBe(1));

  it('WallTime accepts HH:mm and null, rejects junk', () => {
    expect(WallTimeSchema.safeParse('06:42').success).toBe(true);
    expect(WallTimeSchema.safeParse('23:59').success).toBe(true);
    expect(WallTimeSchema.safeParse(null).success).toBe(true);
    for (const bad of ['6:42', '24:00', '12:60', '12:5', '12:30 PM', 'N/A', '', 642]) {
      expect(WallTimeSchema.safeParse(bad).success).toBe(false);
    }
  });

  it("accepts an optional khateeb on each Jumu'ah congregation, but not an empty one", () => {
    const withK = (khateeb: unknown) =>
      DayScheduleDocSchema.safeParse(
        day('2026-12-25', { jumuah: [{ label: "1st Jumu'ah", time: '12:45', khateeb }] }),
      );
    expect(withK('Sohail').success).toBe(true);
    expect(withK(null).success).toBe(true);
    expect(withK(undefined).success).toBe(true);
    expect(withK('').success).toBe(false);
    const parsed = withK('Sohail');
    expect(parsed.success && parsed.data.jumuah[0]!.khateeb).toBe('Sohail');
  });

  it('accepts a valid day and month, including hijri null and no jumuah', () => {
    expect(DayScheduleDocSchema.safeParse(day('2026-12-25')).success).toBe(true);
    expect(
      DayScheduleDocSchema.safeParse(day('2026-12-25', { hijri: null, jumuah: [] })).success,
    ).toBe(true);
    expect(
      MonthScheduleDocSchema.safeParse(month([day('2026-12-01'), day('2026-12-02')])).success,
    ).toBe(true);
    expect(MonthScheduleDocSchema.safeParse(month([])).success).toBe(true);
  });

  it('rejects a timezone that is not a valid IANA zone', () => {
    for (const tz of ['Mars/Olympus_Mons', 'EST5EDTX', 'not a zone']) {
      expect(MonthScheduleDocSchema.safeParse(month([], { timezone: tz })).success).toBe(false);
    }
    expect(MonthScheduleDocSchema.safeParse(month([], { timezone: 'UTC' })).success).toBe(true);
  });

  it('accepts a month built from the fixture dates', () => {
    expect(fixture.data.timings.length).toBe(31);
    const days = Array.from({ length: 31 }, (_, i) =>
      day(`2026-12-${String(i + 1).padStart(2, '0')}`),
    );
    expect(MonthScheduleDocSchema.safeParse(month(days)).success).toBe(true);
  });

  it('rejects bad times, dates, hijri ranges', () => {
    const badAthan = { ...day('2026-12-01').athan, fajr: '6:31 AM' };
    expect(DayScheduleDocSchema.safeParse(day('2026-12-01', { athan: badAthan })).success).toBe(
      false,
    );
    expect(
      DayScheduleDocSchema.safeParse(day('2026-12-01', { jumuah: [{ label: 'x', time: null }] }))
        .success,
    ).toBe(false);
    expect(DayScheduleDocSchema.safeParse(day('Dec 1, 2026')).success).toBe(false);
    expect(DayScheduleDocSchema.safeParse(day('2026-02-30')).success).toBe(false);
    expect(
      DayScheduleDocSchema.safeParse(
        day('2026-12-01', { hijri: { day: 31, month: 7, monthName: 'x', year: 1448 } }),
      ).success,
    ).toBe(false);
  });

  it('rejects out-of-month dates', () => {
    expect(MonthScheduleDocSchema.safeParse(month([day('2027-01-01')])).success).toBe(false);
  });
  it('rejects duplicate dates', () => {
    expect(
      MonthScheduleDocSchema.safeParse(month([day('2026-12-01'), day('2026-12-01')])).success,
    ).toBe(false);
  });
  it('rejects unsorted days', () => {
    expect(
      MonthScheduleDocSchema.safeParse(month([day('2026-12-02'), day('2026-12-01')])).success,
    ).toBe(false);
  });
  it('rejects wrong schemaVersion, bad month, bad fetchedAt', () => {
    expect(MonthScheduleDocSchema.safeParse(month([], { schemaVersion: 2 })).success).toBe(false);
    expect(MonthScheduleDocSchema.safeParse(month([], { month: '2026-13' })).success).toBe(false);
    expect(MonthScheduleDocSchema.safeParse(month([], { fetchedAt: 'yesterday' })).success).toBe(
      false,
    );
  });

  it('SyncMetaDoc', () => {
    const ok = {
      lastSyncedAt: '2026-12-23T12:00:00.000Z',
      months: { '2026-12': { hash: 'abc' } },
      schemaVersion: 1,
    };
    expect(SyncMetaDocSchema.safeParse(ok).success).toBe(true);
    expect(
      SyncMetaDocSchema.safeParse({ ...ok, months: { December: { hash: 'a' } } }).success,
    ).toBe(false);
    expect(SyncMetaDocSchema.safeParse({ ...ok, schemaVersion: 2 }).success).toBe(false);
  });
});
