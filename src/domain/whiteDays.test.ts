import { isWhiteDay, whiteDayRanges } from './whiteDays';

const h = (day: number, month: number) => ({ day, month });

describe('isWhiteDay', () => {
  it('marks the 13th, 14th and 15th of a Hijri month', () => {
    expect([12, 13, 14, 15, 16].map((d) => isWhiteDay(h(d, 7)))).toEqual([
      false,
      true,
      true,
      true,
      false,
    ]);
  });

  it('skips Ramadan, when the whole month is already fasted', () => {
    expect(isWhiteDay(h(14, 9))).toBe(false);
  });

  it('skips 13 Dhul-Hijjah, a day of Tashreeq, but keeps the 14th and 15th', () => {
    expect(isWhiteDay(h(13, 12))).toBe(false);
    expect(isWhiteDay(h(14, 12))).toBe(true);
    expect(isWhiteDay(h(15, 12))).toBe(true);
  });
});

describe('whiteDayRanges', () => {
  it('groups consecutive white days into ranges', () => {
    const days = [
      { date: '2026-12-21', hijri: h(12, 7) },
      { date: '2026-12-22', hijri: h(13, 7) },
      { date: '2026-12-23', hijri: h(14, 7) },
      { date: '2026-12-24', hijri: h(15, 7) },
      { date: '2026-12-25', hijri: h(16, 7) },
    ];
    expect(whiteDayRanges(days)).toEqual([{ start: '2026-12-22', end: '2026-12-24' }]);
  });

  it('returns nothing when the days hold no white day', () => {
    expect(whiteDayRanges([{ date: '2026-12-01', hijri: h(1, 7) }])).toEqual([]);
  });
});
