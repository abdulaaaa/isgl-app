// Pure helpers for the monthly timetable. No Date.now(): callers pass today's date.
import type { DayScheduleDoc, MonthScheduleDoc } from '../../../shared/schema';
import { DUE_TO_SCHOOL } from '../../../shared/school';
import { hijriFor, type HijriDate } from '../../domain/hijri';
import { weekdayOf } from '../../domain/time';
import type { PrayerName } from '../../domain/types';

export type MonthView = 'athan' | 'iqamah' | 'both';
export type AthanKey = PrayerName | 'sunrise';

const PRAYER_ORDER: readonly PrayerName[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const ATHAN_ORDER: readonly AthanKey[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

export const PRAYER_LABEL: Record<AthanKey, string> = {
  fajr: 'Fajr',
  sunrise: 'Sunrise',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  maghrib: 'Maghrib',
  isha: 'Isha',
};

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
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
];

export interface MonthRow {
  date: string;
  dayOfMonth: number;
  weekday: number;
  hijri: HijriDate;
  athan: DayScheduleDoc['athan'];
  iqamah: DayScheduleDoc['iqamah'];
  jumuah: DayScheduleDoc['jumuah'];
  dhuhrForSchool: boolean;
  isToday: boolean;
  isPast: boolean;
  isFriday: boolean;
  /**
   * Prayers whose iqamah differs from the previous day in the same month. The day after Sunday
   * School, Dhuhr is compared with the day before it.
   */
  iqamahChanged: PrayerName[];
}

export function weekdayName(date: string): string {
  return WEEKDAYS[weekdayOf(date)]!;
}

export function monthName(yyyyMm: string): string {
  return MONTHS[Number(yyyyMm.slice(5, 7)) - 1]!;
}

export function monthTitle(yyyyMm: string): string {
  return `${monthName(yyyyMm)} ${yyyyMm.slice(0, 4)}`;
}

export function buildMonthRows(
  doc: Pick<MonthScheduleDoc, 'days'>,
  opts: { todayDate: string; hijriOffset: number },
): MonthRow[] {
  return doc.days.map((day, i) => {
    const yesterday = doc.days[i - 1];
    const iqamahChanged = PRAYER_ORDER.filter((p) => {
      const prev = p === 'dhuhr' && yesterday?.dhuhrForSchool ? doc.days[i - 2] : yesterday;
      return prev && day.iqamah[p] !== null && day.iqamah[p] !== prev.iqamah[p];
    });
    const weekday = weekdayOf(day.date);
    return {
      date: day.date,
      dayOfMonth: Number(day.date.slice(8, 10)),
      weekday,
      hijri: hijriFor(day.date, day.hijri, opts.hijriOffset),
      athan: day.athan,
      iqamah: day.iqamah,
      jumuah: weekday === 5 ? day.jumuah : [],
      dhuhrForSchool: day.dhuhrForSchool === true,
      isToday: day.date === opts.todayDate,
      isPast: day.date < opts.todayDate,
      isFriday: weekday === 5,
      iqamahChanged,
    };
  });
}

/** "13:30" -> "1:30". Null -> en dash. */
export function formatCellTime(t: string | null): string {
  if (t === null) return '\u2013';
  const [h, m] = t.split(':') as [string, string];
  return `${Number(h) % 12 || 12}:${m}`;
}

/** "13:30" -> "1:30 PM". */
export function a11yTime(t: string): string {
  const [h, m] = t.split(':') as [string, string];
  return `${Number(h) % 12 || 12}:${m} ${Number(h) >= 12 ? 'PM' : 'AM'}`;
}

/** "Jumada al-Thani – Rajab 1448" style span covering the month's masjid Hijri dates. */
export function hijriSpan(rows: MonthRow[]): string {
  const first = rows[0]?.hijri;
  const last = rows[rows.length - 1]?.hijri;
  if (!first || !last) return '';
  if (first.monthName === last.monthName && first.year === last.year) {
    return `${first.monthName} ${first.year}`;
  }
  if (first.year === last.year) return `${first.monthName} \u2013 ${last.monthName} ${last.year}`;
  return `${first.monthName} ${first.year} \u2013 ${last.monthName} ${last.year}`;
}

export function dateLabel(date: string): string {
  return `${weekdayName(date)}, ${monthName(date.slice(0, 7))} ${Number(date.slice(8, 10))}`;
}

export function rowA11yLabel(row: MonthRow, view: MonthView): string {
  const parts: string[] = [];
  if (row.isToday) parts.push('Today');
  parts.push(dateLabel(row.date));
  parts.push(`${row.hijri.day} ${row.hijri.monthName}`);
  for (const key of ATHAN_ORDER) {
    const athan = row.athan[key];
    const iqamah = key === 'sunrise' ? null : row.iqamah[key];
    const name = PRAYER_LABEL[key];
    if (key === 'sunrise') {
      if (view !== 'iqamah' && athan) parts.push(`${name} ${a11yTime(athan)}`);
      continue;
    }
    const bits: string[] = [];
    if (view !== 'iqamah' && athan) bits.push(`athan ${a11yTime(athan)}`);
    if (view !== 'athan' && iqamah) bits.push(`iqamah ${a11yTime(iqamah)}`);
    if (bits.length) parts.push(`${name} ${bits.join(', ')}`);
  }
  if (row.jumuah.length) {
    parts.push(`Jumu\u2019ah ${row.jumuah.map((j) => a11yTime(j.time)).join(' and ')}`);
  }
  if (row.dhuhrForSchool && row.iqamah.dhuhr) {
    parts.push(`Dhuhr iqamah ${a11yTime(row.iqamah.dhuhr)} ${DUE_TO_SCHOOL}`);
  }
  if (view !== 'athan' && row.iqamahChanged.length) {
    parts.push(`Iqamah changes: ${row.iqamahChanged.map((p) => PRAYER_LABEL[p]).join(', ')}`);
  }
  return parts.join('. ') + '.';
}
