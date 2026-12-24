import {
  calculateHijri,
  HIJRI_MONTHS,
  hijriFor,
  hijriMonthGrid,
  type HijriDate,
} from '../../domain/hijri';
import { addLocalDays, addMonths, daysInMonth, weekdayOf } from '../../domain/time';
import type { ResolvedHijri } from '../../domain/types';

export type MasjidHijriByDate = Record<string, ResolvedHijri | null | undefined>;

export interface CalendarCell {
  date: string;
  gDay: number;
  hijri: HijriDate;
  inMonth: boolean;
  isToday: boolean;
}

export interface GridOpts {
  offset: number;
  masjidHijriByDate?: MasjidHijriByDate;
  todayDate?: string;
}

export const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;
export const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;
export const GREGORIAN_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

function makeCell(date: string, inMonth: boolean, o: GridOpts): CalendarCell {
  return {
    date,
    gDay: Number(date.slice(8, 10)),
    hijri: hijriFor(date, o.masjidHijriByDate?.[date] ?? null, o.offset),
    inMonth,
    isToday: o.todayDate === date,
  };
}

/** Lay a contiguous date run into Sunday-first weeks, padding with out-of-month neighbours. */
function toWeeks(dates: string[], o: GridOpts): CalendarCell[][] {
  if (dates.length === 0) return [];
  const inSet = new Set(dates);
  const lead = weekdayOf(dates[0]!);
  const total = Math.ceil((lead + dates.length) / 7) * 7;
  const start = addLocalDays(dates[0]!, -lead);
  const weeks: CalendarCell[][] = [];
  for (let i = 0; i < total; i++) {
    const date = addLocalDays(start, i);
    if (i % 7 === 0) weeks.push([]);
    weeks[weeks.length - 1]!.push(makeCell(date, inSet.has(date), o));
  }
  return weeks;
}

export function buildGregorianMonth(
  month: string,
  offset: number,
  masjidHijriByDate?: MasjidHijriByDate,
  todayDate?: string,
): CalendarCell[][] {
  const dates = Array.from(
    { length: daysInMonth(month) },
    (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`,
  );
  return toWeeks(dates, { offset, masjidHijriByDate, todayDate });
}

export function buildHijriMonth(
  hYear: number,
  hMonth: number,
  offset: number,
  masjidHijriByDate?: MasjidHijriByDate,
  todayDate?: string,
): CalendarCell[][] {
  const dates = hijriMonthGrid(hYear, hMonth, offset).map((g) => g.date);
  return toWeeks(dates, { offset, masjidHijriByDate, todayDate });
}

export function inMonthCells(weeks: CalendarCell[][]): CalendarCell[] {
  return weeks.flat().filter((c) => c.inMonth);
}

export function gregorianMonthTitle(month: string): string {
  return `${GREGORIAN_MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
}

export function hijriMonthTitle(y: number, m: number): string {
  return `${HIJRI_MONTHS[m - 1]} ${y}`;
}

/** "Jumada al-Thani – Rajab 1448" for the in-month cells of a Gregorian grid. */
export function hijriSpanOf(weeks: CalendarCell[][]): string {
  const cells = inMonthCells(weeks);
  const first = cells[0]?.hijri;
  const last = cells[cells.length - 1]?.hijri;
  if (!first || !last) return '';
  if (first.monthName === last.monthName && first.year === last.year) {
    return `${first.monthName} ${first.year}`;
  }
  if (first.year === last.year) return `${first.monthName} \u2013 ${last.monthName} ${last.year}`;
  return `${first.monthName} ${first.year} \u2013 ${last.monthName} ${last.year}`;
}

/** "December 2026" or "December 2026 – January 2027" for a Hijri grid. */
export function gregorianSpanOf(weeks: CalendarCell[][]): string {
  const cells = inMonthCells(weeks);
  const first = cells[0]?.date.slice(0, 7);
  const last = cells[cells.length - 1]?.date.slice(0, 7);
  if (!first || !last) return '';
  if (first === last) return gregorianMonthTitle(first);
  if (first.slice(0, 4) === last.slice(0, 4)) {
    return `${GREGORIAN_MONTHS[Number(first.slice(5, 7)) - 1]} \u2013 ${gregorianMonthTitle(last)}`;
  }
  return `${gregorianMonthTitle(first)} \u2013 ${gregorianMonthTitle(last)}`;
}

export function stepGregorian(month: string, delta: number): string {
  return addMonths(month, delta);
}

export function stepHijri(y: number, m: number, delta: number): { year: number; month: number } {
  const idx = y * 12 + (m - 1) + delta;
  return { year: Math.floor(idx / 12), month: (idx % 12) + 1 };
}

export function hijriMonthOf(date: string, offset: number): { year: number; month: number } {
  const h = calculateHijri(date, offset);
  return { year: h.year, month: h.month };
}

export function cellA11yLabel(
  cell: CalendarCell,
  occasionCount: number,
  extras: readonly string[] = [],
): string {
  const [y, m, d] = cell.date.split('-').map(Number) as [number, number, number];
  const parts = [
    `${WEEKDAY_NAMES[weekdayOf(cell.date)]} ${d} ${GREGORIAN_MONTHS[m - 1]} ${y}`,
    `${cell.hijri.day} ${cell.hijri.monthName} ${cell.hijri.year}`,
  ];
  if (cell.isToday) parts.push('Today');
  if (occasionCount > 0)
    parts.push(`${occasionCount} ${occasionCount === 1 ? 'occasion' : 'occasions'}`);
  parts.push(...extras);
  return parts.join(', ');
}
