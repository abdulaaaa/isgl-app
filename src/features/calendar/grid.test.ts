import {
  buildGregorianMonth,
  buildHijriMonth,
  cellA11yLabel,
  gregorianSpanOf,
  hijriSpanOf,
  inMonthCells,
  stepGregorian,
  stepHijri,
} from './grid';

describe('buildGregorianMonth', () => {
  const weeks = buildGregorianMonth('2026-12', 0, undefined, '2026-12-23');

  it('pads the Tuesday start with 2 out-of-month cells and has 31 days', () => {
    expect(weeks[0]!.map((c) => c.inMonth)).toEqual([false, false, true, true, true, true, true]);
    expect(weeks[0]![2]!.date).toBe('2026-12-01');
    expect(inMonthCells(weeks)).toHaveLength(31);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
  });

  it('computes 23 Dec 2026 as 14 Rajab 1448 and flags today', () => {
    const cell = inMonthCells(weeks).find((c) => c.gDay === 23)!;
    expect(cell.hijri).toMatchObject({ day: 14, monthName: 'Rajab', year: 1448 });
    expect(cell.isToday).toBe(true);
    expect(inMonthCells(weeks).filter((c) => c.isToday)).toHaveLength(1);
  });

  it('prefers masjid hijri when supplied', () => {
    const w = buildGregorianMonth('2026-12', 0, {
      '2026-12-23': { day: 14, month: 7, monthName: 'Rajab', year: 1448 },
      '2026-12-24': { day: 20, month: 7, monthName: 'Rajab', year: 1448 },
    });
    const cells = inMonthCells(w);
    expect(cells.find((c) => c.gDay === 23)!.hijri.source).toBe('masjid');
    expect(cells.find((c) => c.gDay === 24)!.hijri.day).toBe(20);
    expect(cells.find((c) => c.gDay === 25)!.hijri.source).toBe('calculated');
  });

  it('shifts hijri days with the offset', () => {
    const w = buildGregorianMonth('2026-12', 1, undefined);
    expect(inMonthCells(w).find((c) => c.gDay === 23)!.hijri.day).toBe(15);
  });

  it('shifts published masjid days with the offset too', () => {
    const w = buildGregorianMonth('2026-12', 1, {
      '2026-12-23': { day: 14, month: 7, monthName: 'Rajab', year: 1448 },
    });
    expect(inMonthCells(w).find((c) => c.gDay === 23)!.hijri.day).toBe(15);
  });

  it('produces a hijri span', () => {
    expect(hijriSpanOf(weeks)).toBe('Jumada al-Thani \u2013 Rajab 1448');
  });

  it('labels cells for screen readers', () => {
    const cell = inMonthCells(weeks).find((c) => c.gDay === 23)!;
    expect(cellA11yLabel(cell, 1)).toBe(
      'Wednesday 23 December 2026, 14 Rajab 1448, Today, 1 occasion',
    );
  });

  it('appends extra marks such as a Purdue date', () => {
    const cell = inMonthCells(buildGregorianMonth('2026-12', 0, undefined, '2026-12-23')).find(
      (c) => c.date === '2026-12-23',
    )!;
    expect(cellA11yLabel(cell, 0, ['Purdue: Fall break'])).toBe(
      'Wednesday 23 December 2026, 14 Rajab 1448, Today, Purdue: Fall break',
    );
  });
});

describe('buildHijriMonth', () => {
  const weeks = buildHijriMonth(1448, 7, 0);

  it('contains 23 Dec 2026 as hijri day 14', () => {
    const cell = inMonthCells(weeks).find((c) => c.date === '2026-12-23')!;
    expect(cell.hijri.day).toBe(14);
    expect(inMonthCells(weeks).length).toBeGreaterThanOrEqual(29);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
  });

  it('spans two gregorian months', () => {
    expect(gregorianSpanOf(weeks)).toBe('December 2026 \u2013 January 2027');
  });

  it('shifts with the offset', () => {
    const w = buildHijriMonth(1448, 7, 1);
    const first = inMonthCells(w)[0]!;
    const base = inMonthCells(weeks)[0]!;
    expect(first.hijri.day).toBe(1);
    expect(first.date < base.date).toBe(true);
  });
});

describe('stepping', () => {
  it('steps gregorian months across years', () => {
    expect(stepGregorian('2026-12', 1)).toBe('2027-01');
    expect(stepGregorian('2027-01', -1)).toBe('2026-12');
    expect(stepGregorian('2026-12', 12)).toBe('2027-12');
  });
  it('steps hijri months across years', () => {
    expect(stepHijri(1448, 12, 1)).toEqual({ year: 1449, month: 1 });
    expect(stepHijri(1449, 1, -1)).toEqual({ year: 1448, month: 12 });
    expect(stepHijri(1448, 7, 12)).toEqual({ year: 1449, month: 7 });
  });
});
