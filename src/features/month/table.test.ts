import { makeDay } from '../../data/testUtils';
import {
  a11yTime,
  buildMonthRows,
  formatCellTime,
  hijriSpan,
  rowA11yLabel,
  type MonthRow,
} from './table';

const day = (date: string, fajrIqamah = '06:30') => {
  const d = makeDay(date);
  return { ...d, iqamah: { ...d.iqamah, fajr: fajrIqamah } };
};

describe('formatCellTime / a11yTime', () => {
  it.each([
    ['13:30', '1:30', '1:30 PM'],
    ['06:31', '6:31', '6:31 AM'],
    ['00:05', '12:05', '12:05 AM'],
    ['12:00', '12:00', '12:00 PM'],
  ])('%s', (t, cell, a11y) => {
    expect(formatCellTime(t)).toBe(cell);
    expect(a11yTime(t)).toBe(a11y);
  });
  it('renders null as an en dash', () => expect(formatCellTime(null)).toBe('\u2013'));
});

describe('buildMonthRows', () => {
  const doc = {
    days: [day('2026-12-14'), day('2026-12-15', '07:15'), day('2026-12-16', '07:15')],
  };
  const rows = buildMonthRows(doc, { todayDate: '2026-12-15', hijriOffset: 0 });

  it('flags iqamah changes against the previous day within the month only', () => {
    expect(rows.map((r) => r.iqamahChanged)).toEqual([[], ['fajr'], []]);
  });
  it('flags today and past days', () => {
    expect(rows.map((r) => [r.isToday, r.isPast])).toEqual([
      [false, true],
      [true, false],
      [false, false],
    ]);
  });
  it('flags Fridays and keeps jumuah only on them', () => {
    const fri = buildMonthRows(
      { days: [day('2026-12-24'), day('2026-12-25')] },
      { todayDate: '2026-12-01', hijriOffset: 0 },
    );
    expect(fri.map((r) => r.isFriday)).toEqual([false, true]);
    expect(fri[0]!.jumuah).toEqual([]);
    expect(fri[1]!.jumuah).toHaveLength(1);
  });
  it('uses the masjid hijri date', () => {
    expect(rows[0]!.hijri).toMatchObject({ day: 10, monthName: 'Rajab', source: 'masjid' });
  });
});

describe('hijriSpan', () => {
  const r = (monthName: string, year: number) =>
    ({ hijri: { day: 1, month: 1, monthName, year, source: 'masjid' } }) as MonthRow;
  it('collapses a single month', () =>
    expect(hijriSpan([r('Rajab', 1448), r('Rajab', 1448)])).toBe('Rajab 1448'));
  it('spans two months', () =>
    expect(hijriSpan([r('Jumada al-Thani', 1448), r('Rajab', 1448)])).toBe(
      'Jumada al-Thani \u2013 Rajab 1448',
    ));
  it('spans a year boundary', () =>
    expect(hijriSpan([r('Dhul-Hijjah', 1447), r('Muharram', 1448)])).toBe(
      'Dhul-Hijjah 1447 \u2013 Muharram 1448',
    ));
});

describe('rowA11yLabel', () => {
  const [row] = buildMonthRows(
    {
      days: [
        {
          ...day('2026-12-25', '07:15'),
          athan: { ...day('x').athan, fajr: '06:47', sunrise: '08:09' },
          jumuah: [
            { label: 'First', time: '12:45' },
            { label: 'Second', time: '13:30' },
          ],
        },
      ],
    },
    { todayDate: '2026-12-25', hijriOffset: 0 },
  ) as [MonthRow];
  const withChange = { ...row, iqamahChanged: ['fajr' as const] };

  it('reads date, hijri, both times, sunrise and jumuah', () => {
    const label = rowA11yLabel(withChange, 'both');
    expect(label).toContain('Today. Friday, December 25. 10 Rajab.');
    expect(label).toContain('Fajr athan 6:47 AM, iqamah 7:15 AM');
    expect(label).toContain('Sunrise 8:09 AM');
    expect(label).toContain('Dhuhr athan 12:20 PM, iqamah 1:30 PM');
    expect(label).toContain('Jumu\u2019ah 12:45 PM and 1:30 PM');
    expect(label).toContain('Iqamah changes: Fajr');
  });
  it('respects the view', () => {
    const iq = rowA11yLabel(withChange, 'iqamah');
    expect(iq).toContain('Fajr iqamah 7:15 AM');
    expect(iq).not.toContain('athan');
    expect(iq).not.toContain('Sunrise');
    const at = rowA11yLabel(withChange, 'athan');
    expect(at).not.toContain('iqamah');
    expect(at).not.toContain('Iqamah changes');
    expect(at).toContain('Sunrise 8:09 AM');
  });
});

describe('Sunday School', () => {
  const sunday = day('2026-12-13');
  const school = {
    ...sunday,
    iqamah: { ...sunday.iqamah, dhuhr: '14:10' },
    dhuhrForSchool: true as const,
  };
  const rows = buildMonthRows(
    { days: [day('2026-12-12'), school, day('2026-12-14')] },
    { todayDate: '2026-12-01', hijriOffset: 0 },
  );

  it('marks the Sunday as changed, not the Monday that goes back', () => {
    expect(rows.map((r) => r.iqamahChanged)).toEqual([[], ['dhuhr'], []]);
  });
  it('is read out as the reason', () => {
    expect(rowA11yLabel(rows[1]!, 'athan')).toContain('Dhuhr iqamah 2:10 PM due to Sunday School');
    expect(rowA11yLabel(rows[2]!, 'athan')).not.toContain('School');
  });
});
