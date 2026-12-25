// How a volunteer picks when a fob stops working: a quick choice, or month, day and year.
import { localDate } from '../../../shared/fobs';

export type EndChoice = 'none' | '3m' | '6m' | '1y' | 'other';

export const END_CHOICES: { key: EndChoice; label: string }[] = [
  { key: 'none', label: 'No end date' },
  { key: '3m', label: '3 months' },
  { key: '6m', label: '6 months' },
  { key: '1y', label: '1 year' },
  { key: 'other', label: 'Other' },
];

export type EndDateInput = { choice: EndChoice | null; month: string; day: string; year: string };

export const NO_END: EndDateInput = { choice: 'none', month: '', day: '', year: '' };

const MONTHS_AHEAD = { '3m': 3, '6m': 6, '1y': 12 } as const;

const iso = (date: Date) => date.toISOString().slice(0, 10);

/** The same day some months on, or the last day of that month when there is no such day. */
function addMonths(from: string, months: number): string {
  const [y, m, d] = from.split('-').map(Number) as [number, number, number];
  const lastDay = new Date(Date.UTC(y, m + months, 0)).getUTCDate();
  return iso(new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay))));
}

/** `date` null means no end date. */
export function resolveEndDate(
  { choice, month, day, year }: EndDateInput,
  now: Date,
): { date: string | null } | { error: string } {
  if (choice === null) return { error: 'Pick an end date.' };
  if (choice === 'none') return { date: null };
  const today = localDate(now);
  if (choice !== 'other') return { date: addMonths(today, MONTHS_AHEAD[choice]) };
  const [m, d, y] = [month.trim(), day.trim(), year.trim()];
  if (!/^\d{1,2}$/.test(m) || !/^\d{1,2}$/.test(d) || !/^\d{4}$/.test(y)) {
    return { error: 'Enter the month, day and year, like 3, 5 and 2027.' };
  }
  const date = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  const parsed = new Date(`${date}T00:00:00Z`);
  // A day that does not exist rolls over into the next month.
  if (Number.isNaN(parsed.getTime()) || iso(parsed) !== date) {
    return { error: 'That date doesn\u2019t exist.' };
  }
  return date > today ? { date } : { error: 'Pick a date after today.' };
}
