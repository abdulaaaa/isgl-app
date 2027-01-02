// Pure view-model for the Today screen. No Date.now(): callers pass `now`.
import { DUE_TO_SCHOOL } from '../../../shared/school';
import { MASJID } from '../../config/masjid';
import { addLocalDays, weekdayOf } from '../../domain/time';
import type { ResolvedDay } from '../../domain/types';

export type RowState = 'passed' | 'current' | 'next' | 'future' | 'none';

/** Shown when the masjid has not published a khateeb for a Jumu'ah. */
export const UNKNOWN_KHATEEB = 'Unknown';

export interface Congregation {
  label: string;
  time: string;
  khateeb: string;
  /** Only when the masjid gives one. */
  topic?: string;
}

const congregationsOf = (day: ResolvedDay, timeZone?: string): Congregation[] =>
  day.jumuah.map((j) => ({
    label: j.label,
    time: formatTime(j.at, timeZone),
    khateeb: j.khateeb ?? UNKNOWN_KHATEEB,
    ...(j.topic ? { topic: j.topic } : {}),
  }));

/** Who speaks and on what, for screen readers. */
export const spokenTalk = (c: Congregation) =>
  `khateeb ${c.khateeb}${c.topic ? `, topic ${c.topic}` : ''}`;

export interface TodayRow {
  id: 'fajr' | 'sunrise' | 'duha' | 'dhuhr' | 'jumuah' | 'asr' | 'maghrib' | 'isha';
  label: string;
  /** Formatted athan (or the single time for sunrise/duha); null when not published. */
  athan: string | null;
  /** Formatted iqamah; null when the row has none (sunrise, duha, Jumu'ah) or it is not published. */
  iqamah: string | null;
  /** Why the iqamah is not at its usual time. */
  note?: string;
  congregations?: Congregation[];
  /** True for times the masjid does not publish. */
  calculated?: boolean;
  state: RowState;
  a11yLabel: string;
}

const EM_DASH = '\u2014';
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
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const formatters = new Map<string, Intl.DateTimeFormat>();

/** "6:42 AM" in the given zone (defaults to the masjid's), independent of the machine zone. */
export function formatTime(at: Date | null, timeZone: string = MASJID.timeZone): string {
  if (!at) return EM_DASH;
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
    formatters.set(timeZone, f);
  }
  // Assemble from parts: some ICU versions put a narrow no-break space before AM/PM.
  const p: Record<string, string> = {};
  for (const part of f.formatToParts(at)) p[part.type] = part.value;
  return `${p.hour}:${p.minute} ${(p.dayPeriod ?? '').toUpperCase()}`;
}

function ymd(date: string): [number, number, number] {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return [y, m, d];
}

/** "Wednesday 23 December" */
export function formatDateHeading(date: string): string {
  const [, m, d] = ymd(date);
  return `${WEEKDAYS[weekdayOf(date)]} ${d} ${MONTHS[m - 1]}`;
}

/** "Fri 25 Dec" */
export function formatShortDate(date: string): string {
  const [, m, d] = ymd(date);
  return `${WEEKDAYS[weekdayOf(date)]!.slice(0, 3)} ${d} ${MONTHS[m - 1]!.slice(0, 3)}`;
}

const STATE_WORD: Record<RowState, string> = {
  passed: ' Time has passed.',
  current: ' Now.',
  next: ' Next.',
  future: '',
  none: '',
};

interface Draft extends Omit<TodayRow, 'state' | 'a11yLabel'> {
  /** Instant this row's period begins; null when unknown. */
  start: Date | null;
  /** Prayer rows can be "next"; sunrise and duha cannot. */
  isPrayer: boolean;
  spoken: string;
}

export function buildTodayRows(
  day: ResolvedDay,
  extras: { duha: Date | null },
  now: Date,
  isToday: boolean,
  timeZone: string = MASJID.timeZone,
): TodayRow[] {
  const fmt = (d: Date | null) => formatTime(d, timeZone);
  const drafts: Draft[] = [];

  const prayer = (id: 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha', label: string): void => {
    const athan = day.athan[id];
    const iqamah = day.iqamah[id];
    const forSchool = id === 'dhuhr' && day.dhuhrForSchool === true;
    drafts.push({
      id,
      label,
      athan: athan ? fmt(athan) : null,
      iqamah: iqamah ? fmt(iqamah) : null,
      ...(forSchool ? { note: `Iqamah ${DUE_TO_SCHOOL}` } : {}),
      start: athan,
      isPrayer: true,
      spoken: `${label}. Athan ${fmt(athan)}, Iqamah ${fmt(iqamah)}${forSchool ? `, ${DUE_TO_SCHOOL}` : ''}.`,
    });
  };

  prayer('fajr', 'Fajr');
  drafts.push({
    id: 'sunrise',
    label: 'Sunrise',
    athan: day.athan.sunrise ? fmt(day.athan.sunrise) : null,
    iqamah: null,
    start: day.athan.sunrise,
    isPrayer: false,
    spoken: `Sunrise. ${fmt(day.athan.sunrise)}.`,
  });
  if (extras.duha) {
    drafts.push({
      id: 'duha',
      label: 'Duha',
      athan: fmt(extras.duha),
      iqamah: null,
      calculated: true,
      start: extras.duha,
      isPrayer: false,
      spoken: `Duha. ${fmt(extras.duha)}, calculated.`,
    });
  }

  if (day.isFriday && day.jumuah.length > 0) {
    const congregations = congregationsOf(day, timeZone);
    // In winter the first congregation can precede the Dhuhr athan.
    const starts = [day.athan.dhuhr, ...day.jumuah.map((j) => j.at)].filter(
      (d): d is Date => d !== null,
    );
    const start = starts.reduce<Date | null>((a, b) => (a && a <= b ? a : b), null);
    drafts.push({
      id: 'jumuah',
      label: "Jumu'ah",
      athan: day.athan.dhuhr ? fmt(day.athan.dhuhr) : null,
      iqamah: null,
      congregations,
      start,
      isPrayer: true,
      spoken: `Jumu'ah. Dhuhr Athan ${fmt(day.athan.dhuhr)}. Congregations: ${congregations
        .map((c) => `${c.label} ${c.time}, ${spokenTalk(c)}`)
        .join('; ')}.`,
    });
  } else {
    prayer('dhuhr', 'Dhuhr');
  }
  prayer('asr', 'Asr');
  prayer('maghrib', 'Maghrib');
  prayer('isha', 'Isha');

  const t = now.getTime();
  let currentIdx = -1;
  if (isToday) {
    drafts.forEach((d, i) => {
      if (d.start && d.start.getTime() <= t) currentIdx = i;
    });
  }
  const nextIdx = isToday
    ? drafts.findIndex((d, i) => i > currentIdx && d.isPrayer && d.start !== null)
    : -1;

  return drafts.map((d, i): TodayRow => {
    let state: RowState = 'none';
    if (isToday) {
      state =
        i === currentIdx
          ? 'current'
          : i < currentIdx
            ? 'passed'
            : i === nextIdx
              ? 'next'
              : 'future';
    }
    const { start: _start, isPrayer: _isPrayer, spoken, ...row } = d;
    return { ...row, state, a11yLabel: spoken + STATE_WORD[state] };
  });
}

export interface NightRow {
  id: 'midnight' | 'lastThird';
  label: string;
  time: string;
  a11yLabel: string;
}

export function buildNightRows(
  extras: { midnight: Date | null; lastThird: Date | null },
  timeZone: string = MASJID.timeZone,
): NightRow[] {
  const out: NightRow[] = [];
  const add = (id: NightRow['id'], label: string, at: Date | null) => {
    if (!at) return;
    const time = formatTime(at, timeZone);
    out.push({ id, label, time, a11yLabel: `${label}. ${time}, calculated.` });
  };
  add('midnight', 'Islamic midnight', extras.midnight);
  add('lastThird', 'Last third of the night', extras.lastThird);
  return out;
}

/**
 * The Friday to feature: the next Friday on or after `today`, unless it is today and the last
 * congregation has already started, in which case the one after.
 */
export function upcomingJumuahDate(today: string, now: Date, todayDay: ResolvedDay | null): string {
  const offset = (5 - weekdayOf(today) + 7) % 7;
  if (offset > 0) return addLocalDays(today, offset);
  const last = todayDay?.jumuah.reduce<Date | null>((a, j) => (a && a > j.at ? a : j.at), null);
  return last && now.getTime() > last.getTime() ? addLocalDays(today, 7) : today;
}

export type JumuahInfo =
  | { status: 'loading' }
  | { status: 'unpublished'; date: string; dateLabel: string }
  /** The schedule could not be loaded (network / data error) — not the same as unpublished. */
  | { status: 'error'; date: string; dateLabel: string }
  /** Published, but the masjid lists no congregation for that Friday. */
  | { status: 'none'; date: string; dateLabel: string }
  | { status: 'ready'; date: string; dateLabel: string; congregations: Congregation[] };

export function upcomingJumuah(
  state: { status: 'loading' | 'ready' | 'unpublished' | 'error'; day: ResolvedDay | null },
  date: string,
  timeZone: string = MASJID.timeZone,
): JumuahInfo {
  if (state.status === 'loading') return { status: 'loading' };
  const dateLabel = formatShortDate(date);
  if (state.status === 'error') return { status: 'error', date, dateLabel };
  if (state.status !== 'ready' || !state.day) return { status: 'unpublished', date, dateLabel };
  if (state.day.jumuah.length === 0) {
    // A later month has only its Athan times at first, so its Jumu'ah isn't known either.
    const iqamahKnown = Object.values(state.day.iqamah).some((t) => t !== null);
    return { status: iqamahKnown ? 'none' : 'unpublished', date, dateLabel };
  }
  return {
    status: 'ready',
    date,
    dateLabel,
    congregations: congregationsOf(state.day, timeZone),
  };
}

const STALE_AFTER_MS = 36 * 3_600_000;

function relative(ms: number): string {
  const min = Math.floor(Math.max(0, ms) / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} minute${min === 1 ? '' : 's'} ago`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.floor(h / 24);
  return `${d} days ago`;
}

type FreshnessMeta = { lastSyncedAt: string | null; isFromCache: boolean; isOffline: boolean };

function syncAge(lastSyncedAt: string | null, now: Date): number | null {
  const synced = lastSyncedAt ? Date.parse(lastSyncedAt) : NaN;
  return Number.isNaN(synced) ? null : now.getTime() - synced;
}

/**
 * Whether to tell the user the times may be out of date: when offline, when the last sync is
 * over 36 hours old, or when saved times have no known sync time. Recent saved times are not
 * flagged; showing them on every app open would make correct times look doubtful.
 */
export function needsFreshnessNotice(meta: FreshnessMeta, now: Date): boolean {
  if (meta.isOffline) return true;
  const age = syncAge(meta.lastSyncedAt, now);
  if (age === null) return meta.isFromCache;
  return age > STALE_AFTER_MS;
}

/** Banner text when the shown times may be out of date; null otherwise. */
export function staleness(meta: FreshnessMeta, now: Date): string | null {
  if (!needsFreshnessNotice(meta, now)) return null;
  const age = syncAge(meta.lastSyncedAt, now);
  const base = 'Showing saved times';
  return age === null ? base : `${base} \u00b7 updated ${relative(age)}`;
}
