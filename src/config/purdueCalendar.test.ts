import { PURDUE_CALENDAR, purdueEventsBetween, purdueEventsOn } from './purdueCalendar';

describe('Purdue academic calendar', () => {
  it('cites the Registrar page as its source', () => {
    expect(PURDUE_CALENDAR.sourceUrl).toBe('https://www.purdue.edu/registrar/calendars/academic/');
  });

  it('has well-formed, ordered dates', () => {
    for (const e of PURDUE_CALENDAR.events) {
      expect(e.start).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(e.end).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(e.end >= e.start).toBe(true);
    }
  });

  it('finds every day of a range', () => {
    expect(purdueEventsOn('2026-11-27').map((e) => e.name)).toEqual(['Thanksgiving break']);
    expect(purdueEventsOn('2026-12-29').map((e) => e.name)).toEqual([
      'Winter recess (university closed)',
    ]);
    expect(purdueEventsOn('2026-12-26')).toEqual([]);
    expect(purdueEventsOn('2026-12-21').map((e) => e.name)).toEqual(['Winter term classes begin']);
  });

  it('lists events overlapping a month, in date order', () => {
    const dec = purdueEventsBetween('2026-12-01', '2026-12-31').map((e) => e.name);
    expect(dec[0]).toBe('Fall term classes end');
    expect(dec).toContain('Christmas holiday (university closed)');
    expect(dec[dec.length - 1]).toBe("President's Designated Holiday (university closed)");
    const jan = purdueEventsBetween('2027-01-01', '2027-01-31').map((e) => e.name);
    expect(jan).toEqual([
      "New Year's Day (university closed)",
      'Winter term ends',
      'Spring term classes begin',
      'Martin Luther King Jr. Day (university closed)',
    ]);
  });
});
