import { DayScheduleDocSchema } from '../../shared/schema';
import { loadFixture } from '../test/fixtures';
import { normalize, parseHijri, parseTime } from './normalize';

describe("normalize: Jumu'ah only on Fridays", () => {
  it('stores congregations on Friday Dec 25 and none on Thursday Dec 24', () => {
    const days = normalize(loadFixture(), '2026-12-23T07:00:00.000Z').months.get('2026-12')!;
    expect(days.find((d) => d.date === '2026-12-25')!.jumuah.map((j) => j.time)).toEqual([
      '12:45',
      '13:30',
    ]);
    expect(days.find((d) => d.date === '2026-12-24')!.jumuah).toEqual([]);
    expect(days.filter((d) => d.jumuah.length > 0).map((d) => d.date)).toEqual([
      '2026-12-04',
      '2026-12-11',
      '2026-12-18',
      '2026-12-25',
    ]);
  });
});

describe('normalize', () => {
  const { timezone, months } = normalize(loadFixture(), '2026-12-23T07:00:00.000Z');
  const days = months.get('2026-12')!;

  it('produces 31 valid days in one month', () => {
    expect(timezone).toBe('America/Indiana/Indianapolis');
    expect([...months.keys()]).toEqual(['2026-12']);
    expect(days).toHaveLength(31);
    days.forEach((d) => expect(DayScheduleDocSchema.safeParse(d).success).toBe(true));
  });
  it('maps Dec 1 values', () => {
    const d = days[0]!;
    expect(d.date).toBe('2026-12-01');
    expect(d.athan.fajr).toBe('06:31');
    expect(d.athan.dhuhr).toBe('12:37');
    expect(d.iqamah.dhuhr).toBe('13:30');
    expect(d.jumuah).toEqual([]); // Dec 1 is a Tuesday
    expect(days.find((x) => x.date === '2026-12-04')!.jumuah).toEqual([
      { label: "1st Jumu'ah", time: '12:45' },
      { label: "2nd Jumu'ah", time: '13:30' },
    ]);
    expect(d.hijri).toEqual({ day: 21, month: 6, monthName: 'Jumada al-Thani', year: 1448 });
  });
  it('picks up the Dec 15 Fajr iqamah change', () => {
    expect(days[14]!.date).toBe('2026-12-15');
    expect(days[14]!.iqamah.fajr).toBe('07:15');
  });
  it('converts 12 AM / 12 PM and N/A', () => {
    expect(parseTime('12:05 AM')).toBe('00:05');
    expect(parseTime('12:37 PM')).toBe('12:37');
    expect(parseTime('1:30 PM')).toBe('13:30');
    expect(parseTime('N/A')).toBeNull();
    expect(parseTime('')).toBeNull();
  });
  it('nulls unknown hijri month with a warning, and accepts variants', () => {
    const warn = jest.fn();
    expect(parseHijri('5, 1448', 'Bogus', warn)).toBeNull();
    expect(warn).toHaveBeenCalled();
    expect(parseHijri('5, 1448', "Rabi' al-Awwal")?.month).toBe(3);
    expect(parseHijri('5, 1448', 'Jumada al-Akhirah')?.month).toBe(6);
    expect(parseHijri('5, 1448', 'Dhu al-Hijjah')?.month).toBe(12);
    expect(parseHijri('5, 1448', "SHA'BAN")?.month).toBe(8);
  });
  it('N/A daily prayer becomes null and unknown month does not fail the day', () => {
    const raw = loadFixture('masjidal-2026-12-23.json');
    raw.data.timings[0]!.salah.fajr = 'N/A';
    raw.data.timings[0]!.hijri_month = 'Nope';
    const d = normalize(raw, 'x', () => {}).months.get('2026-12')![0]!;
    expect(d.athan.fajr).toBeNull();
    expect(d.hijri).toBeNull();
  });
});
