// Pure time helpers. No Date.now(): callers pass instants.
import { formatInTimeZone } from 'date-fns-tz';

import type { DayScheduleDoc } from '../../shared/schema';
import type { ResolvedDay } from './types';

const DAY_MS = 86_400_000;

const dtfCache = new Map<string, Intl.DateTimeFormat>();

/**
 * Zone offset (ms, east-positive) in effect at an absolute instant. Uses Intl directly because
 * date-fns-tz's getTimezoneOffset returns the wrong offset for instants near a DST transition.
 */
function getTimezoneOffset(timeZone: string, at: Date): number {
  let dtf = dtfCache.get(timeZone);
  if (!dtf) {
    dtf = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    dtfCache.set(timeZone, dtf);
  }
  const p: Record<string, number> = {};
  for (const part of dtf.formatToParts(at)) {
    if (part.type !== 'literal') p[part.type] = Number(part.value);
  }
  const asUtc = Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!);
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

function parseDate(date: string): [number, number, number] {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return [y, m, d];
}

function pad(n: number, w = 2): string {
  return String(n).padStart(w, '0');
}

function fmtUtcDate(ms: number): string {
  const dt = new Date(ms);
  return `${pad(dt.getUTCFullYear(), 4)}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

/**
 * Resolve a masjid-local wall time to an instant.
 * - Nonexistent (spring-forward gap): shifted forward by the gap (02:30 -> 03:30 EDT).
 * - Ambiguous (fall-back overlap): the earlier (daylight) instant.
 * Implemented explicitly from zone offsets rather than relying on date-fns-tz's fromZonedTime.
 */
export function wallTimeToInstant(date: string, time: string, timeZone: string): Date {
  const [y, mo, d] = parseDate(date);
  const [h, mi] = time.split(':').map(Number) as [number, number];
  const wallAsUtc = Date.UTC(y, mo - 1, d, h, mi, 0, 0);

  // Offsets (ms, east-positive) a day either side bracket any single transition.
  const before = getTimezoneOffset(timeZone, new Date(wallAsUtc - DAY_MS));
  const after = getTimezoneOffset(timeZone, new Date(wallAsUtc + DAY_MS));

  const candidates = [before, after]
    .map((off) => wallAsUtc - off)
    .filter((ms, i, arr) => arr.indexOf(ms) === i)
    .filter((ms) => {
      const off = getTimezoneOffset(timeZone, new Date(ms));
      return ms + off === wallAsUtc;
    });

  if (candidates.length > 0) return new Date(Math.min(...candidates));
  // Gap: interpret with the pre-transition offset, which lands past the gap.
  return new Date(wallAsUtc - before);
}

export function localDateOf(instant: Date, timeZone: string): string {
  return formatInTimeZone(instant, timeZone, 'yyyy-MM-dd');
}

export function addLocalDays(date: string, n: number): string {
  const [y, m, d] = parseDate(date);
  return fmtUtcDate(Date.UTC(y, m - 1, d) + n * DAY_MS);
}

export function daysInMonth(yyyyMm: string): number {
  const [y, m] = yyyyMm.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function monthOf(date: string): string {
  return date.slice(0, 7);
}

export function addMonths(yyyyMm: string, n: number): string {
  const [y, m] = yyyyMm.split('-').map(Number) as [number, number];
  const idx = y * 12 + (m - 1) + n;
  return `${pad(Math.floor(idx / 12), 4)}-${pad((idx % 12) + 1)}`;
}

/** 0 = Sunday .. 6 = Saturday. */
export function weekdayOf(date: string): number {
  const [y, m, d] = parseDate(date);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function resolveDay(doc: DayScheduleDoc, timeZone: string): ResolvedDay {
  const at = (t: string | null): Date | null =>
    t === null ? null : wallTimeToInstant(doc.date, t, timeZone);
  const weekday = weekdayOf(doc.date);
  const isFriday = weekday === 5;
  return {
    date: doc.date,
    weekday,
    isFriday,
    hijri: doc.hijri ? { ...doc.hijri } : null,
    athan: {
      fajr: at(doc.athan.fajr),
      sunrise: at(doc.athan.sunrise),
      dhuhr: at(doc.athan.dhuhr),
      asr: at(doc.athan.asr),
      maghrib: at(doc.athan.maghrib),
      isha: at(doc.athan.isha),
    },
    iqamah: {
      fajr: at(doc.iqamah.fajr),
      dhuhr: at(doc.iqamah.dhuhr),
      asr: at(doc.iqamah.asr),
      maghrib: at(doc.iqamah.maghrib),
      isha: at(doc.iqamah.isha),
    },
    ...(doc.dhuhrForSchool ? { dhuhrForSchool: true as const } : {}),
    jumuah: isFriday
      ? doc.jumuah.map((j) => ({
          label: j.label,
          at: wallTimeToInstant(doc.date, j.time, timeZone),
          khateeb: j.khateeb ?? null,
          ...(j.topic ? { topic: j.topic } : {}),
        }))
      : [],
  };
}
