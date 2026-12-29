import { ZodError } from 'zod';

import { DayScheduleDocSchema, type DayScheduleDoc, type Hijri } from '../../shared/schema';
import type { RawTimingsResponse } from './masjidal';

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

const HIJRI_MONTHS: { name: string; aliases: string[] }[] = [
  { name: 'Muharram', aliases: ['muharram'] },
  { name: 'Safar', aliases: ['safar'] },
  {
    name: 'Rabi al-Awwal',
    aliases: ['rabialawwal', 'rabiulawwal', 'rabial-ula', 'rabialula', 'rabi1'],
  },
  {
    name: 'Rabi al-Thani',
    aliases: ['rabialthani', 'rabiulthani', 'rabialakhir', 'rabialakhirah', 'rabiulakhir', 'rabi2'],
  },
  { name: 'Jumada al-Awwal', aliases: ['jumadaalawwal', 'jumadaalula', 'jumadaulula', 'jumada1'] },
  {
    name: 'Jumada al-Thani',
    aliases: [
      'jumadaalthani',
      'jumadaalakhirah',
      'jumadaalakhira',
      'jumadaalakhir',
      'jumadaulakhira',
      'jumada2',
    ],
  },
  { name: 'Rajab', aliases: ['rajab'] },
  { name: "Sha'ban", aliases: ['shaban'] },
  { name: 'Ramadan', aliases: ['ramadan', 'ramadhan'] },
  { name: 'Shawwal', aliases: ['shawwal'] },
  {
    name: "Dhul-Qa'dah",
    aliases: ['dhulqadah', 'dhualqadah', 'dhulqidah', 'dhualqidah', 'zulqadah', 'zulqad'],
  },
  {
    name: 'Dhul-Hijjah',
    aliases: ['dhulhijjah', 'dhualhijjah', 'dhulhijja', 'dhualhijja', 'zulhijjah'],
  },
];

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

const HIJRI_LOOKUP = new Map<string, number>();
HIJRI_MONTHS.forEach((m, i) => {
  HIJRI_LOOKUP.set(squash(m.name), i + 1);
  m.aliases.forEach((a) => HIJRI_LOOKUP.set(squash(a), i + 1));
});

const pad = (n: number) => String(n).padStart(2, '0');

/** "Tuesday, Dec 1, 2026" -> "2026-12-01" */
export function parseDate(s: string): string {
  const m = /,\s*([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{1,2}),\s*(\d{4})\s*$/.exec(s);
  const mon = m ? MONTHS[m[1]!.toLowerCase()] : undefined;
  if (!m || !mon) throw new Error(`Unparseable date: ${s}`);
  return `${m[3]}-${pad(mon)}-${pad(Number(m[2]))}`;
}

/** "6:31 AM" -> "06:31"; "N/A"/"" -> null */
export function parseTime(s: string): string | null {
  const t = s.trim();
  if (t === '' || /^n\/?a$/i.test(t)) return null;
  const m = /^(\d{1,2}):(\d{2})\s*([AP])\.?M\.?$/i.exec(t);
  if (!m) throw new Error(`Unparseable time: ${s}`);
  let h = Number(m[1]) % 12;
  if (m[3]!.toUpperCase() === 'P') h += 12;
  return `${pad(h)}:${m[2]}`;
}

export function parseHijri(
  hijriDate: string,
  hijriMonth: string,
  warn: (msg: string) => void = console.warn,
): Hijri | null {
  const m = /^\s*(\d{1,2})\s*,\s*(\d{3,4})\s*$/.exec(hijriDate);
  const month = HIJRI_LOOKUP.get(squash(hijriMonth));
  if (!m || !month) {
    warn(`Unknown hijri date/month: "${hijriDate}" / "${hijriMonth}"`);
    return null;
  }
  return { day: Number(m[1]), month, monthName: HIJRI_MONTHS[month - 1]!.name, year: Number(m[2]) };
}

type Times = Record<string, string | null>;

/** Whether the times that are there come one after the other. Isha may fall after midnight. */
function inOrder(times: Times, keys: string[]): boolean {
  const there = keys.flatMap((key) => {
    const time = times[key];
    if (!time) return [];
    return [
      key === 'isha' && time < '03:00' ? `${24 + Number(time.slice(0, 2))}${time.slice(2)}` : time,
    ];
  });
  return there.every((time, i) => i === 0 || there[i - 1]! < time);
}

/** What is wrong with a day, or null. A wrong time is worse than yesterday's copy of it. */
function dayProblem({ athan, iqamah }: DayScheduleDoc): string | null {
  if (Object.values(athan).every((t) => t === null)) return 'no times';
  if (!inOrder(athan, ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'])) {
    return 'adhan times out of order';
  }
  if (!inOrder(iqamah, ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'])) {
    return 'iqamah times out of order';
  }
  return null;
}

const JUMUAH_LABELS = ["1st Jumu'ah", "2nd Jumu'ah", "3rd Jumu'ah"];

function normalizeDay(
  t: RawTimingsResponse['data']['timings'][number],
  warn: (msg: string) => void,
): DayScheduleDoc {
  const date = parseDate(t.date);
  // Masjidal repeats the current Jumu'ah schedule on every day; it only applies on Fridays.
  const isFriday = new Date(`${date}T12:00:00Z`).getUTCDay() === 5;
  const jumuah: { label: string; time: string }[] = [];
  (isFriday ? [t.iqamah.jummah1, t.iqamah.jummah2, t.iqamah.jummah3] : []).forEach((v, i) => {
    const time = parseTime(v);
    if (time) jumuah.push({ label: JUMUAH_LABELS[i]!, time });
  });
  return DayScheduleDocSchema.parse({
    date,
    hijri: parseHijri(t.hijri_date, t.hijri_month, warn),
    athan: {
      fajr: parseTime(t.salah.fajr),
      sunrise: parseTime(t.salah.sunrise),
      dhuhr: parseTime(t.salah.zuhr),
      asr: parseTime(t.salah.asr),
      maghrib: parseTime(t.salah.maghrib),
      isha: parseTime(t.salah.isha),
    },
    iqamah: {
      fajr: parseTime(t.iqamah.fajr),
      dhuhr: parseTime(t.iqamah.zuhr),
      asr: parseTime(t.iqamah.asr),
      maghrib: parseTime(t.iqamah.maghrib),
      isha: parseTime(t.iqamah.isha),
    },
    jumuah,
  });
}

/** `problems` says which days were left out, so that one bad day never costs the whole month. */
export function normalize(
  raw: RawTimingsResponse,
  _fetchedAt: string,
  warn: (msg: string) => void = console.warn,
): { timezone: string; months: Map<string, DayScheduleDoc[]>; problems: string[] } {
  const months = new Map<string, DayScheduleDoc[]>();
  const problems: string[] = [];
  for (const t of raw.data.timings) {
    let day: DayScheduleDoc;
    try {
      day = normalizeDay(t, warn);
      const problem = dayProblem(day);
      if (problem) throw new Error(problem);
    } catch (e) {
      const why = e instanceof ZodError ? 'unreadable' : (e as Error).message;
      problems.push(`${t.date.slice(0, 40)}: ${why.slice(0, 100)}`);
      continue;
    }
    const key = day.date.slice(0, 7);
    const list = months.get(key) ?? [];
    list.push(day);
    months.set(key, list);
  }
  for (const list of months.values()) list.sort((a, b) => a.date.localeCompare(b.date));
  return { timezone: raw.data.timezone, months, problems };
}
