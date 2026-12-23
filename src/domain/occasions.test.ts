import { hijriToGregorian } from './hijri';
import { OCCASIONS, occasionsBetween } from './occasions';

describe('occasions', () => {
  it('excludes contested observances', () => {
    const ids = OCCASIONS.map((o) => o.id).join(' ');
    expect(ids).not.toMatch(/mawlid|isra|miraj|shaban/i);
    expect(OCCASIONS).toHaveLength(8);
  });

  const year = occasionsBetween('2027-01-01', '2027-12-31', { offsetDays: 0 });

  it('returns each occasion with correct mapping, flagged calculated', () => {
    for (const o of OCCASIONS) {
      const hits = year.filter((d) => d.id === o.id);
      expect(hits.length).toBeGreaterThanOrEqual(1);
      for (const h of hits) {
        expect(h.status).toBe('calculated');
        expect(h.date).toBe(hijriToGregorian(h.hijriYear, o.hijri.month, o.hijri.day, 0));
        expect(h.date >= '2027-01-01' && h.date <= '2027-12-31').toBe(true);
      }
    }
  });

  it('is sorted by date', () => {
    const dates = year.map((d) => d.date);
    expect([...dates].sort()).toEqual(dates);
  });

  it('confirmed override changes date and status', () => {
    const base = year.find((d) => d.id === 'eid-al-fitr')!;
    const res = occasionsBetween('2027-01-01', '2027-12-31', {
      offsetDays: 0,
      confirmed: { [`eid-al-fitr:${base.hijriYear}`]: '2027-03-10' },
    }).find((d) => d.id === 'eid-al-fitr')!;
    expect(res.date).toBe('2027-03-10');
    expect(res.status).toBe('confirmed');
  });

  it('offset shifts dates', () => {
    const shifted = occasionsBetween('2027-01-01', '2027-12-31', { offsetDays: 1 });
    const a = year.find((d) => d.id === 'ashura')!;
    const b = shifted.find((d) => d.id === 'ashura' && d.hijriYear === a.hijriYear)!;
    expect(b.date).toBe(hijriToGregorian(a.hijriYear, 1, 10, 1));
  });
});
