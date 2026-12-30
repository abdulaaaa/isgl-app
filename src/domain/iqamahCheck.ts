// Finds Iqamah times that stop working as the Athan or sunrise moves, and suggests new ones for
// the people who set them. It never changes a time: ISGL does that in Masjidal.
import type { DayScheduleDoc } from '../../shared/schema';
import type { PrayerName } from './types';
import { weekdayOf } from './time';

/** Fewer minutes than this after the Athan is too short to walk over and make wudu. */
const MIN_GAP = 10;
/** Maghrib is prayed soon after its Athan, so only a very short gap counts. */
const MIN_GAP_MAGHRIB = 5;
/** Fajr has to finish before sunrise, with time for people who come late. */
const BEFORE_SUNRISE = 30;

/**
 * Purdue's 50-minute classes start at half past and end at twenty past, from 7:30 AM to 5:20 PM:
 * https://www.purdue.edu/registrar/faculty-staff/scheduling/academic/ (read 2026-12-30). An Iqamah
 * at half past gives everyone leaving class ten minutes to get there.
 */
const FIRST_CLASS_END = 8 * 60 + 20;
const LAST_CLASS_END = 17 * 60 + 20;
const WALK = 10;

/** `early`: at or before the Athan. `tight`: too soon after it. `late`: too close to sunrise. */
export type IqamahProblem = 'early' | 'tight' | 'late';

export interface IqamahIssue {
  prayer: PrayerName;
  problem: IqamahProblem;
  /** The Iqamah as published, HH:mm. */
  iqamah: string;
  /** The first and last days with this problem, YYYY-MM-DD. */
  from: string;
  to: string;
  /** For `early`: when the gap first became too short, if it did before `from`. */
  tightFrom: string | null;
  /** The Athan (or for `late`, sunrise) on the day it is worst, HH:mm. */
  against: string;
  /** The nearest round time that works on all of those days, or null when none does. */
  suggestion: string | null;
  /** A later time that suits people coming from class, and when that class ends. */
  afterClass: { time: string; classEnds: string } | null;
}

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return h * 60 + m;
};
const hhmm = (total: number) =>
  `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
const roundUp = (n: number, step: number) => Math.ceil(n / step) * step;

const PRAYERS: PrayerName[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const NEXT = { dhuhr: 'asr', asr: 'maghrib', maghrib: 'isha' } as const;
const gapFor = (p: PrayerName) => (p === 'maghrib' ? MIN_GAP_MAGHRIB : MIN_GAP);

function problemOn(day: DayScheduleDoc, p: PrayerName): IqamahProblem | null {
  const athan = day.athan[p];
  const iqamah = day.iqamah[p];
  if (!athan || !iqamah) return null;
  // An Isha after midnight belongs to the next day, so it can't be compared like this.
  if (p === 'isha' && (athan < '12:00' || iqamah < '12:00')) return null;
  const gap = minutes(iqamah) - minutes(athan);
  if (gap <= 0) return 'early';
  if (p === 'fajr' && day.athan.sunrise) {
    if (minutes(day.athan.sunrise) - minutes(iqamah) < BEFORE_SUNRISE) return 'late';
  }
  return gap < gapFor(p) ? 'tight' : null;
}

/** The latest Athan and the earliest end of the prayer's time over some days, in minutes. */
function limits(days: DayScheduleDoc[], p: PrayerName) {
  const start = Math.max(...days.map((d) => minutes(d.athan[p]!)));
  const ends = days.flatMap((d) => {
    const end =
      p === 'fajr' ? d.athan.sunrise : p in NEXT ? d.athan[NEXT[p as keyof typeof NEXT]] : null;
    return end && !(p === 'maghrib' && end < '12:00') ? [minutes(end)] : [];
  });
  return { earliest: start + gapFor(p), latest: Math.min(24 * 60 - 1, ...ends) - BEFORE_SUNRISE };
}

function suggest(days: DayScheduleDoc[], p: PrayerName) {
  const { earliest, latest } = limits(days, p);
  const time = roundUp(earliest, p === 'fajr' || p === 'maghrib' ? 5 : 15);
  if (time > latest) return { suggestion: null, afterClass: null };
  let afterClass: IqamahIssue['afterClass'] = null;
  if (p === 'dhuhr' || p === 'asr') {
    const ends = roundUp(earliest - WALK - 20, 60) + 20;
    const at = ends + WALK;
    if (ends >= FIRST_CLASS_END && ends <= LAST_CLASS_END && at <= latest) {
      afterClass = { time: hhmm(at), classEnds: hhmm(ends) };
    }
  }
  return { suggestion: hhmm(time), afterClass };
}

/** Days in a row with the same Iqamah and the same problem. */
function runsOf(days: DayScheduleDoc[], p: PrayerName) {
  const runs: { problem: IqamahProblem; days: DayScheduleDoc[] }[] = [];
  let last: IqamahProblem | null = null;
  for (const day of days) {
    const problem = problemOn(day, p);
    const run = runs[runs.length - 1];
    if (problem && run && last === problem && run.days[0]!.iqamah[p] === day.iqamah[p]) {
      run.days.push(day);
    } else if (problem) {
      runs.push({ problem, days: [day] });
    }
    last = problem;
  }
  return runs;
}

/**
 * The problems in these days, soonest first. Jumu'ah replaces Dhuhr on Fridays, so those are
 * passed over. A gap that shrinks until the Athan passes the Iqamah is one issue, not two.
 */
export function checkIqamahs(days: DayScheduleDoc[]): IqamahIssue[] {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const issues = PRAYERS.flatMap((p) => {
    const own = sorted.filter((d) => p !== 'dhuhr' || weekdayOf(d.date) !== 5);
    const runs = runsOf(own, p);
    const sameTime = (a?: DayScheduleDoc, b?: DayScheduleDoc) => a?.iqamah[p] === b?.iqamah[p];
    return runs.flatMap(({ problem, days: bad }, i): IqamahIssue[] => {
      const first = bad[0]!;
      const next = runs[i + 1];
      const before = runs[i - 1];
      if (problem === 'tight' && next?.problem === 'early' && sameTime(next.days[0], first)) {
        return [];
      }
      const lead =
        problem === 'early' && before?.problem === 'tight' && sameTime(before.days[0], first)
          ? before.days[0]!.date
          : null;
      const times = bad.map((d) => (problem === 'late' ? d.athan.sunrise! : d.athan[p]!)).sort();
      // A new time has to work for as long as this Iqamah would otherwise have stayed.
      const start = lead ?? first.date;
      const until = own.filter((d) => d.date >= start && sameTime(d, first) && d.athan[p]);
      return [
        {
          prayer: p,
          problem,
          iqamah: first.iqamah[p]!,
          from: first.date,
          to: bad[bad.length - 1]!.date,
          tightFrom: lead,
          against: problem === 'late' ? times[0]! : times[times.length - 1]!,
          ...suggest(until, p),
        },
      ];
    });
  });
  return issues.sort((a, b) => a.from.localeCompare(b.from));
}
