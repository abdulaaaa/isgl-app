import { calculateHijri, hijriToGregorian } from './hijri';

export interface Occasion {
  id: string;
  name: string;
  hijri: { month: number; day: number };
  description: string;
}

/** Only widely recognised dates; the masjid can confirm or add others via `confirmed`/config. */
export const OCCASIONS: readonly Occasion[] = [
  {
    id: 'islamic-new-year',
    name: 'Islamic New Year',
    hijri: { month: 1, day: 1 },
    description: 'The first day of Muharram, the first month of the Hijri year.',
  },
  {
    id: 'ashura',
    name: 'Ashura',
    hijri: { month: 1, day: 10 },
    description: 'The tenth day of Muharram.',
  },
  {
    id: 'ramadan-start',
    name: 'Start of Ramadan',
    hijri: { month: 9, day: 1 },
    description: 'The first day of Ramadan, the month of fasting.',
  },
  {
    id: 'last-ten-nights',
    name: 'Last ten nights begin',
    hijri: { month: 9, day: 21 },
    description: 'The start of the final ten nights of Ramadan.',
  },
  {
    id: 'eid-al-fitr',
    name: 'Eid al-Fitr',
    hijri: { month: 10, day: 1 },
    description: 'The first day of Shawwal, marking the end of Ramadan.',
  },
  {
    id: 'dhul-hijjah-start',
    name: 'First ten days of Dhul-Hijjah',
    hijri: { month: 12, day: 1 },
    description: 'The first day of Dhul-Hijjah, the month of Hajj.',
  },
  {
    id: 'arafah',
    name: 'Day of Arafah',
    hijri: { month: 12, day: 9 },
    description: 'The ninth day of Dhul-Hijjah, when pilgrims stand at Arafah.',
  },
  {
    id: 'eid-al-adha',
    name: 'Eid al-Adha',
    hijri: { month: 12, day: 10 },
    description: 'The tenth day of Dhul-Hijjah, the day of sacrifice.',
  },
];

export interface DatedOccasion extends Occasion {
  date: string;
  hijriYear: number;
  status: 'calculated' | 'confirmed';
}

export function occasionsBetween(
  start: string,
  end: string,
  opts: { offsetDays: number; confirmed?: Record<string, string> },
): DatedOccasion[] {
  const firstYear = calculateHijri(start, 0).year - 1;
  const lastYear = calculateHijri(end, 0).year + 1;
  const out: DatedOccasion[] = [];
  for (let y = firstYear; y <= lastYear; y++) {
    for (const o of OCCASIONS) {
      const override = opts.confirmed?.[`${o.id}:${y}`];
      const date = override ?? hijriToGregorian(y, o.hijri.month, o.hijri.day, opts.offsetDays);
      if (!date || date < start || date > end) continue;
      out.push({ ...o, date, hijriYear: y, status: override ? 'confirmed' : 'calculated' });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
