import { DEFAULT_CONTENT } from './content';
import { isSchoolDay, withSchoolDhuhr } from './school';

const { school } = DEFAULT_CONTENT;
const day = (date: string, dhuhr: string | null) => ({
  date,
  hijri: null,
  athan: {
    fajr: '06:30',
    sunrise: '08:00',
    dhuhr: '12:58',
    asr: '15:20',
    maghrib: '17:40',
    isha: '19:00',
  },
  iqamah: { fajr: '07:00', dhuhr, asr: '15:30', maghrib: '17:45', isha: '19:30' },
  jumuah: [],
});

describe('isSchoolDay', () => {
  it('is each Sunday inside a term, and no other day', () => {
    expect(isSchoolDay('2026-09-13', school)).toBe(true);
    expect(isSchoolDay('2026-12-13', school)).toBe(true);
    expect(isSchoolDay('2026-12-20', school)).toBe(false); // winter break
    expect(isSchoolDay('2027-01-10', school)).toBe(false); // the day before spring starts
    expect(isSchoolDay('2027-01-17', school)).toBe(true);
    expect(isSchoolDay('2027-01-18', school)).toBe(false); // a Monday
    expect(isSchoolDay('2027-05-02', school)).toBe(true);
    expect(isSchoolDay('2027-05-09', school)).toBe(false);
  });

  it('counts the first and last day of a term', () => {
    const spring = { ...school.spring, starts: '2027-01-17', ends: '2027-01-24' };
    const on = (date: string) => isSchoolDay(date, { ...school, spring });
    expect([on('2027-01-10'), on('2027-01-17'), on('2027-01-24'), on('2027-01-31')]).toEqual([
      false,
      true,
      true,
      false,
    ]);
  });

  it('needs both ends of a term, and a school page that is showing', () => {
    const spring = { ...school.spring, ends: '' };
    expect(isSchoolDay('2027-01-17', { ...school, spring })).toBe(false);
    expect(isSchoolDay('2027-01-17', null)).toBe(false);
  });
});

describe('withSchoolDhuhr', () => {
  it('moves an iqamah before 2:00 PM to 2:10 PM and says why', () => {
    for (const early of ['13:30', '13:59']) {
      const moved = withSchoolDhuhr(day('2027-01-17', early), school);
      expect(moved.iqamah).toEqual({ ...day('2027-01-17', early).iqamah, dhuhr: '14:10' });
      expect(moved.dhuhrForSchool).toBe(true);
    }
  });

  it('leaves 2:00 PM or later, a blank time and days without school alone', () => {
    for (const d of [
      day('2027-01-17', '14:00'),
      day('2027-01-17', '14:15'),
      day('2027-01-17', null),
      day('2027-01-10', '13:30'),
      day('2027-01-18', '13:30'),
    ]) {
      expect(withSchoolDhuhr(d, school)).toBe(d);
    }
  });
});
