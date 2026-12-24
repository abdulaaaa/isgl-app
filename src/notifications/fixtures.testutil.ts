// Test helper: Dec 2026 Masjidal fixture -> ResolvedDay[] + extras. Not shipped logic.
import fixtureJson from '../../functions/test/fixtures/masjidal-2026-12.json';
import type { DayScheduleDoc, MonthScheduleDoc } from '../../shared/schema';
import { MASJID } from '../config/masjid';
import { computeExtraTimes } from '../domain/extraTimes';
import { resolveDay } from '../domain/time';
import type { ResolvedDay } from '../domain/types';
import { getDefaults, type SettingsData } from '../state/settings';
import type { ExtrasByDate } from './planner';

interface RawDay {
  date: string;
  salah: Record<string, string>;
  iqamah: Record<string, string>;
}

function to24(t: string | undefined): string | null {
  if (!t || t === 'N/A') return null;
  const m = /^(\d+):(\d+) (AM|PM)$/.exec(t)!;
  let h = Number(m[1]) % 12;
  if (m[3] === 'PM') h += 12;
  return `${String(h).padStart(2, '0')}:${m[2]}`;
}

function toDoc(raw: RawDay, index: number): DayScheduleDoc {
  const date = `2026-12-${String(index + 1).padStart(2, '0')}`;
  const isFriday = new Date(`${date}T12:00:00Z`).getUTCDay() === 5;
  const s = raw.salah;
  const q = raw.iqamah;
  const jumuah: DayScheduleDoc['jumuah'] = [];
  if (isFriday) {
    (['jummah1', 'jummah2', 'jummah3'] as const).forEach((k, i) => {
      const t = to24(q[k]);
      if (t) jumuah.push({ label: `${['1st', '2nd', '3rd'][i]} Jumu'ah`, time: t });
    });
  }
  return {
    date,
    hijri: null,
    athan: {
      fajr: to24(s.fajr),
      sunrise: to24(s.sunrise),
      dhuhr: to24(s.zuhr),
      asr: to24(s.asr),
      maghrib: to24(s.maghrib),
      isha: to24(s.isha),
    },
    iqamah: {
      fajr: to24(q.fajr),
      dhuhr: to24(q.zuhr),
      asr: to24(q.asr),
      maghrib: to24(q.maghrib),
      isha: to24(q.isha),
    },
    jumuah,
  };
}

const raw = (fixtureJson as unknown as { data: { timings: RawDay[] } }).data.timings;

export const decDayDocs: DayScheduleDoc[] = raw.map((r, i) => toDoc(r, i));
export const decDays: ResolvedDay[] = decDayDocs.map((d) => resolveDay(d, MASJID.timeZone));

/** The recorded December as the stored Firestore document. */
export const decMonth: MonthScheduleDoc = {
  month: '2026-12',
  timezone: MASJID.timeZone,
  days: decDayDocs,
  hash: 'fixture',
  fetchedAt: '2026-12-01T07:00:00.000Z',
  schemaVersion: 1,
};

export function extrasFor(days: ResolvedDay[]): ExtrasByDate {
  const out: ExtrasByDate = {};
  days.forEach((day, i) => {
    const x = computeExtraTimes({
      today: day,
      tomorrow: days[i + 1] ?? null,
      latitude: MASJID.latitude,
      longitude: MASJID.longitude,
      timeZone: MASJID.timeZone,
      duhaOffsetMinutes: 20,
      nightConvention: 'maghrib-fajr',
    });
    out[day.date] = { duha: x.duha, lastThird: x.lastThird };
  });
  return out;
}

export const decExtras = extrasFor(decDays);

export function notif(over: Partial<SettingsData['notifications']> = {}) {
  const base = getDefaults().notifications;
  return { ...base, enabled: true, ...over };
}

export function allOn(): SettingsData['notifications'] {
  const n = notif();
  for (const p of Object.keys(n.prayers) as (keyof typeof n.prayers)[]) {
    n.prayers[p] = { athan: true, athanLeadMinutes: 0, iqamah: true, iqamahLeadMinutes: 10 };
  }
  n.extras = { sunrise: true, duha: true, lastThird: true };
  return n;
}

// Indianapolis is EST (UTC-5) in December.
export const at = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00-05:00`);
