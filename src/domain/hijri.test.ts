import {
  HIJRI_MONTHS,
  calculateHijri,
  formatHijri,
  hijriFor,
  hijriMonthGrid,
  hijriToGregorian,
} from './hijri';
import { addLocalDays } from './time';

describe('calculateHijri', () => {
  it('matches hijri-converter reference: 1987-03-01 = 1 Rajab 1407', () => {
    const h = calculateHijri('1987-03-01', 0);
    expect(h).toEqual({ day: 1, month: 7, monthName: 'Rajab', year: 1407, source: 'calculated' });
  });
  it('shifts with offset', () => {
    expect(calculateHijri('1987-03-01', 1).day).toBe(2);
    expect(calculateHijri('1987-03-01', -1)).toMatchObject({
      month: 6,
      monthName: 'Jumada al-Thani',
    });
  });
  it('clamps offset to +-2', () => {
    expect(calculateHijri('1987-03-01', 9)).toEqual(calculateHijri('1987-03-01', 2));
    expect(calculateHijri('1987-03-01', -9)).toEqual(calculateHijri('1987-03-01', -2));
  });
});

describe('hijriToGregorian', () => {
  it('matches hijri-converter reference: 1 Rajab 1407 = 1987-03-01', () => {
    expect(hijriToGregorian(1407, 7, 1, 0)).toBe('1987-03-01');
  });
  it('applies offset inversely', () => {
    expect(hijriToGregorian(1407, 7, 1, 1)).toBe('1987-02-28');
  });
  it('returns null for invalid or out-of-range input', () => {
    expect(hijriToGregorian(1448, 7, 31, 0)).toBeNull();
    expect(hijriToGregorian(1448, 13, 1, 0)).toBeNull();
    expect(hijriToGregorian(3000, 1, 1, 0)).toBeNull();
  });
  it('round-trips 2026-01-01..2028-12-31', () => {
    let d = '2026-01-01';
    while (d <= '2028-12-31') {
      const h = calculateHijri(d, 0);
      expect(hijriToGregorian(h.year, h.month, h.day, 0)).toBe(d);
      d = addLocalDays(d, 1);
    }
  });
});

describe('hijriFor', () => {
  const masjid = { day: 14, month: 7, monthName: 'Rajab', year: 1448 };
  it('shows the masjid date unchanged when there is no adjustment', () => {
    expect(hijriFor('2026-12-23', masjid, 0)).toEqual({ ...masjid, source: 'masjid' });
  });
  it.each([
    [2, 16],
    [1, 15],
    [-1, 13],
    [-2, 12],
  ])('shifts the masjid date by an adjustment of %i', (offset, day) => {
    expect(hijriFor('2026-12-23', masjid, offset)).toEqual({
      ...masjid,
      day,
      source: 'calculated',
    });
  });
  it('shifts from the masjid date, not from our own calculation', () => {
    // We calculate 14 Rajab for this date; a masjid that says 13 is adjusted from 13.
    expect(hijriFor('2026-12-23', { ...masjid, day: 13 }, 1).day).toBe(14);
  });
  it('carries the shift across month and year ends', () => {
    const at = (day: number, month: number, year: number, offset: number) => {
      const h = hijriFor(
        '2026-12-09',
        { day, month, monthName: HIJRI_MONTHS[month - 1]!, year },
        offset,
      );
      return [h.day, h.monthName, h.year];
    };
    expect(at(29, 6, 1448, 1)).toEqual([1, 'Rajab', 1448]);
    expect(at(1, 7, 1448, -1)).toEqual([29, 'Jumada al-Thani', 1448]);
    expect(at(1, 1, 1448, -1).slice(1)).toEqual(['Dhul-Hijjah', 1447]);
    // The masjid may sight a 30th day in a month our table gives 29.
    expect(at(30, 6, 1448, 1)).toEqual([1, 'Rajab', 1448]);
    expect(at(30, 6, 1448, 2)).toEqual([2, 'Rajab', 1448]);
    expect(at(30, 6, 1448, -1)).toEqual([29, 'Jumada al-Thani', 1448]);
  });
  it('clamps the shift to +-2', () => {
    expect(hijriFor('2026-12-23', masjid, 9).day).toBe(16);
  });
  it('null falls back to calculated', () => {
    expect(hijriFor('1987-03-01', null, 0)).toMatchObject({
      day: 1,
      month: 7,
      source: 'calculated',
    });
  });
  it('normalises month names', () => {
    const h = hijriFor('2026-12-23', { ...masjid, month: 6, monthName: 'jumada al-thani' }, 0);
    expect(h.monthName).toBe('Jumada al-Thani');
    expect(hijriFor('2026-12-23', { ...masjid, monthName: 'Jumada Al Thani' }, 0).monthName).toBe(
      'Jumada al-Thani',
    );
    expect(hijriFor('2026-12-23', { ...masjid, monthName: 'Shaban' }, 0).monthName).toBe("Sha'ban");
  });
  it('keeps unknown names', () => {
    expect(hijriFor('2026-12-23', { ...masjid, monthName: 'Foo' }, 0).monthName).toBe('Foo');
  });
});

describe('hijriMonthGrid / formatHijri', () => {
  it('has 29 or 30 consecutive days', () => {
    for (let m = 1; m <= 12; m++) {
      const g = hijriMonthGrid(1448, m, 0);
      expect([29, 30]).toContain(g.length);
      g.forEach((e, i) => {
        expect(e.hijriDay).toBe(i + 1);
        if (i > 0) expect(e.date).toBe(addLocalDays(g[i - 1]!.date, 1));
      });
    }
  });
  it('formats', () => {
    expect(formatHijri({ day: 14, month: 7, monthName: 'Rajab', year: 1448 })).toBe(
      '14 Rajab 1448',
    );
    expect(HIJRI_MONTHS).toHaveLength(12);
  });
});

describe('agreement with published masjid data', () => {
  // ISGL's Dec 2026 Hijri dates (Masjidal fixture) are an independent check on the
  // Umm al-Qura table. If the masjid later diverges due to moon sighting, the app
  // still shows the masjid's value; this test only guards the calculation itself.
  it('matches ISGL for every day of Dec 2026', () => {
    const fx = require('../../functions/test/fixtures/masjidal-2026-12.json') as {
      data: { timings: { hijri_date: string; hijri_month: string }[] };
    };
    fx.data.timings.forEach((t, i) => {
      const date = `2026-12-${String(i + 1).padStart(2, '0')}`;
      const [day, year] = t.hijri_date.split(',').map((s) => parseInt(s, 10));
      const c = calculateHijri(date, 0);
      expect({ date, day: c.day, year: c.year, monthName: c.monthName }).toEqual({
        date,
        day,
        year,
        monthName: t.hijri_month,
      });
    });
  });
});
