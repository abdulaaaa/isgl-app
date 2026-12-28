// How busy the masjid is around each prayer. No Date.now(): callers pass `now`.
import type { PrayerEvent } from './types';

/** `full` around Maghrib, Isha and Jumu'ah; `some` Dhuhr and Asr; `few` Fajr; `day` between. */
export type Crowd = 'full' | 'some' | 'few' | 'day' | 'night';

const MINUTE = 60_000;
/** People come this long before the athan and stay this long after the iqamah. */
const BEFORE = 15 * MINUTE;
const AFTER = 40 * MINUTE;
/** Without an iqamah time, the prayer is taken to start this long after the athan. */
const WAIT = 20 * MINUTE;

const AT_PRAYER = {
  fajr: 'few',
  dhuhr: 'some',
  asr: 'some',
  maghrib: 'full',
  isha: 'full',
} as const;

type Gathering = { crowd: Crowd; from: number; to: number; endsDay: boolean };

function gatherings(timeline: PrayerEvent[]): Gathering[] {
  const list: Gathering[] = [];
  for (const ev of timeline) {
    const at = ev.at.getTime();
    if (ev.kind === 'jumuah') {
      list.push({ crowd: 'full', from: at - BEFORE, to: at + AFTER, endsDay: false });
    }
    if (ev.kind !== 'athan' || !ev.prayer) continue;
    const { prayer, localDate } = ev;
    const same = (kind: PrayerEvent['kind'], name = prayer) =>
      timeline.find((e) => e.kind === kind && e.prayer === name && e.localDate === localDate);
    let to = (same('iqamah')?.at.getTime() ?? at + WAIT) + AFTER;
    // Many stay from Maghrib until Isha.
    if (prayer === 'maghrib') to = Math.max(to, same('athan', 'isha')?.at.getTime() ?? 0);
    list.push({ crowd: AT_PRAYER[prayer], from: at - BEFORE, to, endsDay: prayer === 'isha' });
  }
  return list;
}

export function crowdAt(now: Date, timeline: PrayerEvent[]): Crowd {
  // Before any times are known, neither packed nor empty.
  if (timeline.length === 0) return 'some';
  const t = now.getTime();
  const all = gatherings(timeline);
  const current = all.filter((g) => g.from <= t && t < g.to).map((g) => g.crowd);
  if (current.length > 0) return current.includes('full') ? 'full' : current[0]!;
  const last = all.filter((g) => g.to <= t).sort((a, b) => b.to - a.to)[0];
  return !last || last.endsDay ? 'night' : 'day';
}
