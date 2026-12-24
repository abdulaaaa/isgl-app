import type { DayScheduleDoc } from '../../shared/schema';
import {
  addLocalDays,
  addMonths,
  daysInMonth,
  localDateOf,
  monthOf,
  resolveDay,
  wallTimeToInstant,
  weekdayOf,
} from './time';

const TZ = 'America/Indiana/Indianapolis';

describe('wallTimeToInstant', () => {
  it('resolves 06:42 on 2026-03-08 (EST->EDT day, after the gap) to EDT', () => {
    expect(wallTimeToInstant('2026-03-08', '06:42', TZ).toISOString()).toBe(
      '2026-03-08T10:42:00.000Z',
    );
  });
  it('resolves 06:42 on 2026-11-01 (after fall-back) to EST', () => {
    expect(wallTimeToInstant('2026-11-01', '06:42', TZ).toISOString()).toBe(
      '2026-11-01T11:42:00.000Z',
    );
  });
  it('moves a nonexistent spring-forward time forward by the gap (02:30 -> 03:30 EDT)', () => {
    expect(wallTimeToInstant('2026-03-08', '02:30', TZ).toISOString()).toBe(
      '2026-03-08T07:30:00.000Z',
    );
  });
  it('resolves an ambiguous fall-back time to the earlier (EDT) instant', () => {
    expect(wallTimeToInstant('2026-11-01', '01:30', TZ).toISOString()).toBe(
      '2026-11-01T05:30:00.000Z',
    );
  });
  it('handles a wall time whose UTC instant falls on the next UTC day', () => {
    expect(wallTimeToInstant('2026-12-24', '20:30', TZ).toISOString()).toBe(
      '2026-12-25T01:30:00.000Z',
    );
  });
  it('handles midnight and a winter time', () => {
    expect(wallTimeToInstant('2026-12-23', '00:00', TZ).toISOString()).toBe(
      '2026-12-23T05:00:00.000Z',
    );
  });
});

describe('localDateOf', () => {
  it('uses the masjid zone, not UTC', () => {
    expect(localDateOf(new Date('2026-12-25T01:30:00Z'), TZ)).toBe('2026-12-24');
    expect(localDateOf(new Date('2026-12-25T05:00:00Z'), TZ)).toBe('2026-12-25');
  });
});

describe('date arithmetic', () => {
  it('addLocalDays rolls over month and year', () => {
    expect(addLocalDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addLocalDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(addLocalDays('2028-02-28', 1)).toBe('2028-02-29');
  });
  it('addLocalDays is stable across DST dates', () => {
    expect(addLocalDays('2026-03-07', 1)).toBe('2026-03-08');
    expect(addLocalDays('2026-11-01', 1)).toBe('2026-11-02');
  });
  it('daysInMonth', () => {
    expect(daysInMonth('2028-02')).toBe(29);
    expect(daysInMonth('2027-02')).toBe(28);
    expect(daysInMonth('2026-12')).toBe(31);
    expect(daysInMonth('2026-04')).toBe(30);
  });
  it('monthOf and addMonths', () => {
    expect(monthOf('2026-12-25')).toBe('2026-12');
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2027-01', -1)).toBe('2026-12');
    expect(addMonths('2026-01', 13)).toBe('2027-02');
  });
  it('weekdayOf (0=Sun)', () => {
    expect(weekdayOf('2026-12-25')).toBe(5);
    expect(weekdayOf('2026-12-27')).toBe(0);
    expect(weekdayOf('2026-12-26')).toBe(6);
  });
});

function doc(date: string): DayScheduleDoc {
  return {
    date,
    hijri: { day: 14, month: 7, monthName: 'Rajab', year: 1448 },
    athan: {
      fajr: '06:31',
      sunrise: '07:52',
      dhuhr: '12:37',
      asr: '15:03',
      maghrib: '17:24',
      isha: null,
    },
    iqamah: { fajr: '07:05', dhuhr: '13:30', asr: '15:30', maghrib: '17:34', isha: '19:30' },
    jumuah: [
      { label: "1st Jumu'ah", time: '12:45', khateeb: 'Sohail' },
      { label: "2nd Jumu'ah", time: '13:30' },
    ],
  };
}

describe('resolveDay', () => {
  it('populates jumuah on Friday 2026-12-25', () => {
    const r = resolveDay(doc('2026-12-25'), TZ);
    expect(r.weekday).toBe(5);
    expect(r.isFriday).toBe(true);
    expect(r.jumuah.map((j) => j.at.toISOString())).toEqual([
      '2026-12-25T17:45:00.000Z',
      '2026-12-25T18:30:00.000Z',
    ]);
    expect(r.jumuah.map((j) => j.label)).toEqual(["1st Jumu'ah", "2nd Jumu'ah"]);
    expect(r.jumuah.map((j) => j.khateeb)).toEqual(['Sohail', null]);
    expect(r.athan.fajr?.toISOString()).toBe('2026-12-25T11:31:00.000Z');
    expect(r.athan.isha).toBeNull();
    expect(r.iqamah.isha?.toISOString()).toBe('2026-12-26T00:30:00.000Z');
    expect(r.hijri?.monthName).toBe('Rajab');
  });
  it('leaves jumuah empty on a non-Friday', () => {
    const r = resolveDay(doc('2026-12-24'), TZ);
    expect(r.isFriday).toBe(false);
    expect(r.jumuah).toEqual([]);
  });
});
