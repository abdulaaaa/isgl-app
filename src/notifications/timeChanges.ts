// Iqamah and Jumu'ah time changes, for two kinds of alert. Pure: no Date.now(), no storage.
//
// 1. Heads-up: ISGL moves an Iqamah every few weeks. The evening before the day it moves, the
//    user hears about it ("Fajr Iqamah 6:40 AM → 6:50 AM tomorrow"), scheduled like any reminder
//    so it arrives with the app closed.
// 2. Revision: ISGL edits a time that was already published (say next Tuesday's Isha). The app
//    remembers the times it last saw and says so when a fresh read differs.
import { DUE_TO_SCHOOL } from '../../shared/school';
import { MASJID } from '../config/masjid';
import { addLocalDays, wallTimeToInstant } from '../domain/time';
import { isNotableShift } from '../domain/timeShift';
import type { PrayerName, ResolvedDay } from '../domain/types';

export const PRAYER_NAMES: readonly PrayerName[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
export const PRAYER_LABEL: Record<PrayerName, string> = {
  fajr: 'Fajr',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  maghrib: 'Maghrib',
  isha: 'Isha',
};

/** Heads-ups fire at this masjid-local time on the evening before the change. */
const HEADS_UP_WALL_TIME = '20:00';

export interface TimeChange {
  /** "Fajr Iqamah" or "1st Jumu'ah". */
  name: string;
  from: string;
  to: string;
  /** "due to Sunday School", when that is why. */
  why?: string;
}

export interface DayChanges {
  /** The first day with the new times. */
  date: string;
  changes: TimeChange[];
}

const wallFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: MASJID.timeZone,
  hour: 'numeric',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** "06:40" in the masjid zone. */
function wallOf(at: Date): string {
  const p = Object.fromEntries(wallFmt.formatToParts(at).map((x) => [x.type, x.value]));
  return `${String(Number(p.hour) % 24).padStart(2, '0')}:${p.minute}`;
}

/** "6:40 AM" from "06:40". */
function to12h(t: string): string {
  const [h, m] = t.split(':').map(Number) as [number, number];
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

const jumuahKey = (d: ResolvedDay) => d.jumuah.map((j) => wallOf(j.at)).join(',');

/**
 * Each day whose Iqamah moved by a few minutes or more from the day before, or whose Jumu'ah moved
 * from the Friday before. Days missing from `days` (or a time ISGL left blank) never count.
 */
export function findDayChanges(days: ResolvedDay[]): DayChanges[] {
  const byDate = new Map(days.map((d) => [d.date, d]));
  const out: DayChanges[] = [];
  for (const day of days) {
    const changes: TimeChange[] = [];
    const yesterday = byDate.get(addLocalDays(day.date, -1));
    if (yesterday) {
      for (const p of PRAYER_NAMES) {
        // After Sunday School, Monday's Dhuhr only goes back to what Saturday's was.
        const prev =
          p === 'dhuhr' && yesterday.dhuhrForSchool
            ? byDate.get(addLocalDays(day.date, -2))
            : yesterday;
        if (!prev) continue;
        // On Fridays Dhuhr is replaced by Jumu'ah, and Saturday's Dhuhr is compared with it.
        if (p === 'dhuhr' && (day.isFriday || prev.isFriday)) continue;
        const a = prev.iqamah[p];
        const b = day.iqamah[p];
        if (!a || !b) continue;
        const from = wallOf(a);
        const to = wallOf(b);
        if (!isNotableShift(from, to)) continue;
        const why = p === 'dhuhr' && day.dhuhrForSchool ? { why: DUE_TO_SCHOOL } : {};
        changes.push({ name: `${PRAYER_LABEL[p]} Iqamah`, from, to, ...why });
      }
    }
    if (day.isFriday && day.jumuah.length > 0) {
      const lastWeek = byDate.get(addLocalDays(day.date, -7));
      if (lastWeek && lastWeek.jumuah.length > 0 && jumuahKey(lastWeek) !== jumuahKey(day)) {
        day.jumuah.forEach((j, i) => {
          const before = lastWeek.jumuah[i];
          if (!before) return;
          const from = wallOf(before.at);
          const to = wallOf(j.at);
          if (isNotableShift(from, to)) changes.push({ name: j.label, from, to });
        });
      }
    }
    if (changes.length > 0) out.push({ date: day.date, changes });
  }
  return out;
}

const describe = (c: TimeChange) =>
  `${c.name} ${to12h(c.from)} → ${to12h(c.to)}${c.why ? ` ${c.why}` : ''}`;

export function headsUpFor(dc: DayChanges): { fireAt: Date; title: string; body: string } {
  const only = dc.changes.length === 1 ? dc.changes[0] : undefined;
  return {
    fireAt: wallTimeToInstant(addLocalDays(dc.date, -1), HEADS_UP_WALL_TIME, MASJID.timeZone),
    title: only ? `${only.name} changes tomorrow` : 'Prayer times change tomorrow',
    body: `${dc.changes.map(describe).join(' · ')} · ${MASJID.shortName}`,
  };
}

// --- Revisions ---------------------------------------------------------------------------------

/**
 * Times as last seen, by date: prayer -> "HH:mm" (Iqamah), plus "jumuah" -> "13:30,14:30" and
 * "dhuhrWhy" -> the reason for an unusual Dhuhr.
 */
export type TimesSnapshot = Record<string, Record<string, string>>;

export function snapshotTimes(days: ResolvedDay[], fromDate: string): TimesSnapshot {
  const snap: TimesSnapshot = {};
  for (const d of days) {
    if (d.date < fromDate) continue;
    const row: Record<string, string> = {};
    for (const p of PRAYER_NAMES) {
      const at = d.iqamah[p];
      if (at) row[p] = wallOf(at);
    }
    if (d.dhuhrForSchool) row.dhuhrWhy = DUE_TO_SCHOOL;
    if (d.jumuah.length > 0) row.jumuah = jumuahKey(d);
    snap[d.date] = row;
  }
  return snap;
}

export interface Revision extends TimeChange {
  date: string;
}

/** Times, today or later, that were known before and now read differently. */
export function diffSnapshots(prev: TimesSnapshot, next: TimesSnapshot, today: string): Revision[] {
  const out: Revision[] = [];
  for (const date of Object.keys(next).sort()) {
    if (date < today) continue;
    const a = prev[date];
    const b = next[date];
    if (!a || !b) continue;
    for (const p of PRAYER_NAMES) {
      if (a[p] && b[p] && isNotableShift(a[p]!, b[p]!)) {
        const why = p === 'dhuhr' && b.dhuhrWhy ? { why: b.dhuhrWhy } : {};
        out.push({ date, name: `${PRAYER_LABEL[p]} Iqamah`, from: a[p]!, to: b[p]!, ...why });
      }
    }
    if (a.jumuah && b.jumuah && a.jumuah !== b.jumuah) {
      const from = a.jumuah.split(',');
      const to = b.jumuah.split(',');
      to.forEach((t, i) => {
        if (from[i] && isNotableShift(from[i]!, t)) {
          out.push({ date, name: `${ordinal(i + 1)} Jumu\u2019ah`, from: from[i]!, to: t });
        }
      });
    }
  }
  return out;
}

/** Keep what is still useful: today on, with fresh values winning. */
export function mergeSnapshots(prev: TimesSnapshot, next: TimesSnapshot, today: string) {
  const out: TimesSnapshot = {};
  for (const [date, row] of Object.entries({ ...prev, ...next })) {
    if (date >= today) out[date] = row;
  }
  return out;
}

const ordinal = (n: number) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`);

const dayFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  weekday: 'short',
  month: 'short',
  day: 'numeric',
});
const dayLabel = (date: string) => dayFmt.format(new Date(`${date}T12:00:00Z`));

const MAX_REVISIONS_LISTED = 3;

export function revisionNotice(revs: Revision[]): { title: string; body: string } {
  const listed = revs
    .slice(0, MAX_REVISIONS_LISTED)
    .map((r) => `${dayLabel(r.date)}: ${describe(r)}`);
  const more = revs.length - listed.length;
  if (more > 0) listed.push(`and ${more} more`);
  return {
    title: `${MASJID.shortName} updated ${revs.length === 1 ? 'a prayer time' : 'prayer times'}`,
    body: listed.join(' · '),
  };
}
