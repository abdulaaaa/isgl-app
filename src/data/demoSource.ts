// DEV-ONLY preview source: serves ISGL's real December 2026 schedule, recorded from the
// Masjidal API (functions/test/fixtures/masjidal-2026-12.json), so the UI can be previewed
// before Firestore has data. Enabled only when __DEV__ AND EXPO_PUBLIC_DEMO_SCHEDULE=1.
// Every other month is reported as unpublished — nothing is invented.
import { DEFAULT_CONTENT } from '../../shared/content';
import {
  MonthScheduleDocSchema,
  SCHEMA_VERSION,
  type DayScheduleDoc,
  type MonthScheduleDoc,
} from '../../shared/schema';
import { withSchoolDhuhr } from '../../shared/school';
import type { ScheduleSource } from './scheduleSource';

interface RawDay {
  date: string;
  hijri_date: string;
  hijri_month: string;
  salah: Record<'fajr' | 'sunrise' | 'zuhr' | 'asr' | 'maghrib' | 'isha', string>;
  iqamah: Record<
    'fajr' | 'zuhr' | 'asr' | 'maghrib' | 'isha' | 'jummah1' | 'jummah2' | 'jummah3',
    string
  >;
}

const MONTHS = [
  'Muharram',
  'Safar',
  'Rabi al-Awwal',
  'Rabi al-Thani',
  'Jumada al-Awwal',
  'Jumada al-Thani',
  'Rajab',
  "Sha'ban",
  'Ramadan',
  'Shawwal',
  "Dhul-Qa'dah",
  'Dhul-Hijjah',
];
const LABELS = ["1st Jumu'ah", "2nd Jumu'ah", "3rd Jumu'ah"];

function to24(t: string): string | null {
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(t.trim());
  if (!m) return null;
  let h = Number(m[1]) % 12;
  if (m[3]!.toUpperCase() === 'PM') h += 12;
  return `${String(h).padStart(2, '0')}:${m[2]}`;
}

function toDoc(r: RawDay, i: number): DayScheduleDoc {
  const date = `2026-12-${String(i + 1).padStart(2, '0')}`;
  const [d, y] = r.hijri_date.split(',').map((s) => parseInt(s, 10));
  const month = MONTHS.indexOf(r.hijri_month) + 1;
  const friday = new Date(`${date}T12:00:00Z`).getUTCDay() === 5;
  return {
    date,
    hijri: month > 0 && d && y ? { day: d, month, monthName: r.hijri_month, year: y } : null,
    athan: {
      fajr: to24(r.salah.fajr),
      sunrise: to24(r.salah.sunrise),
      dhuhr: to24(r.salah.zuhr),
      asr: to24(r.salah.asr),
      maghrib: to24(r.salah.maghrib),
      isha: to24(r.salah.isha),
    },
    iqamah: {
      fajr: to24(r.iqamah.fajr),
      dhuhr: to24(r.iqamah.zuhr),
      asr: to24(r.iqamah.asr),
      maghrib: to24(r.iqamah.maghrib),
      isha: to24(r.iqamah.isha),
    },
    jumuah: friday
      ? [r.iqamah.jummah1, r.iqamah.jummah2, r.iqamah.jummah3]
          .map((t, k) => ({
            label: LABELS[k]!,
            time: to24(t),
            khateeb: k < 2 ? 'Demo Khateeb' : null,
            ...(r.date.includes('25, 2026') ? { topic: 'Demo topic' } : {}),
          }))
          .filter(
            (j): j is { label: string; time: string; khateeb: string | null } => j.time !== null,
          )
      : [],
  };
}

/** Change it with the data below, or a browser keeps the copy it already has. */
const HASH = 'demo-2';
const FETCHED_AT = '2026-12-23T18:00:26.000Z';

export function demoScheduleSource(): ScheduleSource {
  const raw = require('../../functions/test/fixtures/masjidal-2026-12.json') as {
    data: { timezone: string; timings: RawDay[] };
  };
  const dec: MonthScheduleDoc = MonthScheduleDocSchema.parse({
    month: '2026-12',
    timezone: raw.data.timezone,
    days: raw.data.timings.map((r, i) => withSchoolDhuhr(toDoc(r, i), DEFAULT_CONTENT.school)),
    hash: HASH,
    fetchedAt: FETCHED_AT,
    schemaVersion: SCHEMA_VERSION,
  });
  return {
    getMonth: async (m) => (m === '2026-12' ? dec : null),
    getSyncMeta: async () => ({
      lastSyncedAt: FETCHED_AT,
      months: { '2026-12': { hash: HASH } },
      schemaVersion: SCHEMA_VERSION,
    }),
  };
}

export const demoScheduleEnabled = (): boolean =>
  __DEV__ && process.env.EXPO_PUBLIC_DEMO_SCHEDULE === '1';
