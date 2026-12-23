import { CalculationMethod, Coordinates, PrayerTimes } from 'adhan';

import type { DayScheduleDoc } from '../../shared/schema';
import { MASJID } from '../config/masjid';
import fixture from '../../functions/test/fixtures/masjidal-2026-12.json';
import { computeExtraTimes } from './extraTimes';
import { addLocalDays, resolveDay } from './time';
import type { ResolvedDay } from './types';

const { latitude, longitude, timeZone } = MASJID;
const MIN = 60_000;

function to24(t: string): string | null {
  const m = /^(\d{1,2}):(\d{2}) (AM|PM)$/.exec(t.trim());
  if (!m) return null;
  let h = Number(m[1]) % 12;
  if (m[3] === 'PM') h += 12;
  return `${String(h).padStart(2, '0')}:${m[2]}`;
}

interface RawDay {
  date: string;
  salah: Record<string, string>;
}

function fixtureDocs(): DayScheduleDoc[] {
  const months: Record<string, string> = { Dec: '12' };
  return (fixture.data.timings as RawDay[]).map((raw) => {
    const m = /(\w+) (\d+), (\d{4})$/.exec(raw.date)!;
    const date = `${m[3]}-${months[m[1]!]}-${m[2]!.padStart(2, '0')}`;
    const s = raw.salah;
    return {
      date,
      hijri: null,
      athan: {
        fajr: to24(s.fajr!),
        sunrise: to24(s.sunrise!),
        dhuhr: to24(s.zuhr!),
        asr: to24(s.asr!),
        maghrib: to24(s.maghrib!),
        isha: to24(s.isha!),
      },
      iqamah: { fajr: null, dhuhr: null, asr: null, maghrib: null, isha: null },
      jumuah: [],
    };
  });
}

function synthetic(
  date: string,
  fajr: string | null,
  maghrib: string | null,
  sunrise: string | null = null,
): ResolvedDay {
  return resolveDay(
    {
      date,
      hijri: null,
      athan: { fajr, sunrise, dhuhr: '12:00', asr: '15:00', maghrib, isha: '19:00' },
      iqamah: { fajr: null, dhuhr: null, asr: null, maghrib: null, isha: null },
      jumuah: [],
    },
    timeZone,
  );
}

function run(
  today: ResolvedDay,
  tomorrow: ResolvedDay | null,
  extra: Partial<{
    duhaOffsetMinutes: number;
    nightConvention: 'maghrib-fajr' | 'sunset-sunrise';
  }> = {},
) {
  return computeExtraTimes({
    today,
    tomorrow,
    latitude,
    longitude,
    timeZone,
    duhaOffsetMinutes: 20,
    nightConvention: 'maghrib-fajr',
    ...extra,
  });
}

describe('computeExtraTimes', () => {
  const docs = fixtureDocs();
  const resolved = docs.map((d) => resolveDay(d, timeZone));

  it('sunriseCalculated is within 1 minute of the published (whole-minute) masjid sunrise for all of Dec 2026', () => {
    let max = 0;
    resolved.forEach((day, i) => {
      const r = run(day, resolved[i + 1] ?? null);
      const dev = Math.abs(r.sunriseCalculated.getTime() - day.athan.sunrise!.getTime()) / MIN;
      max = Math.max(max, dev);
      expect(dev).toBeLessThanOrEqual(1);
    });
    console.log(`max sunrise deviation Dec 2026: ${max.toFixed(2)} min`);
  });

  it.each(['2026-06-21', '2026-12-21', '2026-03-08'])(
    'sunrise, noon and sunset match adhan for %s',
    (date) => {
      const [y, m, d] = date.split('-').map(Number) as [number, number, number];
      const ref = new PrayerTimes(
        new Coordinates(latitude, longitude),
        new Date(y, m - 1, d),
        CalculationMethod.NorthAmerica(),
      );
      const r = run(synthetic(date, '05:00', '20:00'), null);
      expect(Math.abs(r.sunriseCalculated.getTime() - ref.sunrise.getTime())).toBeLessThanOrEqual(
        MIN,
      );
      expect(Math.abs(r.solarNoon.getTime() - ref.dhuhr.getTime())).toBeLessThanOrEqual(MIN);
      expect(Math.abs(r.sunsetCalculated.getTime() - ref.maghrib.getTime())).toBeLessThanOrEqual(
        MIN,
      );
    },
  );

  it('computes exact midnight and last third for Dec 23 2026', () => {
    const i = resolved.findIndex((d) => d.date === '2026-12-23');
    const r = run(resolved[i]!, resolved[i + 1]!);
    const start = resolved[i]!.athan.maghrib!.getTime();
    const end = resolved[i + 1]!.athan.fajr!.getTime();
    expect(resolved[i]!.athan.maghrib!.toISOString()).toBe('2026-12-23T22:27:00.000Z');
    expect(resolved[i + 1]!.athan.fajr!.toISOString()).toBe('2026-12-24T11:47:00.000Z');
    expect(r.midnight!.getTime()).toBe(start + (end - start) / 2);
    expect(r.lastThird!.getTime()).toBe(start + (2 * (end - start)) / 3);
  });

  it('spring forward night is one hour shorter than wall clock', () => {
    const today = synthetic('2026-03-07', '05:00', '18:00');
    const tomorrow = synthetic('2026-03-08', '06:00', '18:00');
    const r = run(today, tomorrow);
    const start = today.athan.maghrib!.getTime();
    const end = tomorrow.athan.fajr!.getTime();
    expect((end - start) / 60 / MIN).toBe(11); // 12h wall, 11h real
    expect(r.midnight!.getTime() - start).toBe(5.5 * 60 * MIN);
    expect(r.lastThird!.getTime() - start).toBe((22 / 3) * 60 * MIN);
  });

  it('fall back night is one hour longer than wall clock', () => {
    const today = synthetic('2026-10-31', '05:00', '18:00');
    const tomorrow = synthetic('2026-11-01', '06:00', '18:00');
    const r = run(today, tomorrow);
    const start = today.athan.maghrib!.getTime();
    const end = tomorrow.athan.fajr!.getTime();
    expect((end - start) / 60 / MIN).toBe(13);
    expect(r.midnight!.getTime() - start).toBe(6.5 * 60 * MIN);
    expect(r.lastThird!.getTime() - start).toBe((26 / 3) * 60 * MIN);
  });

  it.each([10, 20, 30])('duha is masjid sunrise + %i minutes', (offset) => {
    const today = synthetic('2026-12-23', '06:00', '17:00', '07:55');
    const r = run(today, null, { duhaOffsetMinutes: offset });
    expect(r.duha!.getTime()).toBe(today.athan.sunrise!.getTime() + offset * MIN);
  });

  it('duha falls back to calculated sunrise when masjid sunrise is null', () => {
    const today = synthetic('2026-12-23', '06:00', '17:00', null);
    const r = run(today, null, { duhaOffsetMinutes: 20 });
    expect(r.duha!.getTime()).toBe(r.sunriseCalculated.getTime() + 20 * MIN);
  });

  it('returns null midnight/lastThird when tomorrow is null or maghrib/fajr missing', () => {
    const today = synthetic('2026-12-23', '06:00', '17:00');
    expect(run(today, null).midnight).toBeNull();
    expect(run(today, null).lastThird).toBeNull();
    const noMaghrib = synthetic('2026-12-23', '06:00', null);
    const tmr = synthetic('2026-12-24', '06:00', '17:00');
    expect(run(noMaghrib, tmr).midnight).toBeNull();
    const noFajr = synthetic('2026-12-24', null, '17:00');
    expect(run(today, noFajr).lastThird).toBeNull();
  });

  it('sunset-sunrise convention uses calculated sun times and works without tomorrow data', () => {
    const today = synthetic('2026-12-23', '06:00', '17:00');
    const r = run(today, null, { nightConvention: 'sunset-sunrise' });
    const next = computeExtraTimes({
      today: synthetic(addLocalDays('2026-12-23', 1), '06:00', '17:00'),
      tomorrow: null,
      latitude,
      longitude,
      timeZone,
      duhaOffsetMinutes: 20,
      nightConvention: 'sunset-sunrise',
    });
    const start = r.sunsetCalculated.getTime();
    const end = next.sunriseCalculated.getTime();
    expect(r.midnight!.getTime()).toBe(start + (end - start) / 2);
    expect(r.lastThird!.getTime()).toBe(start + (2 * (end - start)) / 3);
  });
});
