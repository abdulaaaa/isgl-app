// Sunday School days, and what they do to Dhuhr. Used by Firebase functions and the app. Pure TS.
import type { School } from './content';
import type { DayScheduleDoc } from './schema';

export type SchoolTerms = Pick<School, 'fall' | 'spring'>;

/** Classes end at 2:00 PM, so an earlier Dhuhr iqamah waits for them. */
const CLASSES_END = '14:00';
const SCHOOL_DHUHR = '14:10';

export const DUE_TO_SCHOOL = 'due to Sunday School';

/** A Sunday inside a term. A term missing either end isn't settled yet, so it has no days. */
export function isSchoolDay(date: string, school: SchoolTerms | null): boolean {
  if (!school || new Date(`${date}T00:00:00Z`).getUTCDay() !== 0) return false;
  return [school.fall, school.spring].some(
    ({ starts, ends }) => starts !== '' && ends !== '' && starts <= date && date <= ends,
  );
}

/** The day with its Dhuhr iqamah at 2:10 PM if school moves it; otherwise the same day. */
export function withSchoolDhuhr(day: DayScheduleDoc, school: SchoolTerms | null): DayScheduleDoc {
  const { dhuhr } = day.iqamah;
  if (dhuhr === null || dhuhr >= CLASSES_END || !isSchoolDay(day.date, school)) return day;
  return { ...day, iqamah: { ...day.iqamah, dhuhr: SCHOOL_DHUHR }, dhuhrForSchool: true };
}
