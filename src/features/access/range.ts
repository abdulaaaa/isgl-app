// Choosing visit dates. The server holds to the same limits.
import { addLocalDays } from '../../domain/time';

export const MAX_DAYS_AHEAD = 60;
export const MAX_VISIT_DAYS = 30;

export type Range = { start: string | null; end: string | null };

export const dayCount = (start: string, end: string) =>
  Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1;

/** Whether tapping the date does anything: a new start, or an end for the start already chosen. */
export function canPick({ start, end }: Range, date: string, today: string): boolean {
  if (date < today) return false;
  const choosingEnd = start !== null && end === null;
  if (choosingEnd && date >= start) return date <= addLocalDays(start, MAX_VISIT_DAYS - 1);
  return date <= addLocalDays(today, MAX_DAYS_AHEAD);
}

export function pick(range: Range, date: string, today: string): Range {
  if (!canPick(range, date, today)) return range;
  if (range.start !== null && range.end === null && date >= range.start) {
    return { start: range.start, end: date };
  }
  return { start: date, end: null };
}
