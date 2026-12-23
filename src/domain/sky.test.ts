import * as SunCalc from 'suncalc';

import { MASJID } from '../config/masjid';
import { skyPalettes, type SkyPhase } from '../ui/theme/palettes';
import { getSkyState, paletteForPhase } from './sky';
import { wallTimeToInstant } from './time';

const { latitude, longitude } = MASJID;
const at = (now: Date, extra: object = {}) => getSkyState({ now, latitude, longitude, ...extra });
const min = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);

const ORDER: SkyPhase[] = [
  'night',
  'preDawn',
  'fajrTwilight',
  'sunrise',
  'morning',
  'midday',
  'afternoon',
  'goldenHour',
  'sunset',
  'eveningTwilight',
  'night',
];

function dayPhases(date: string): SkyPhase[] {
  const start = wallTimeToInstant(date, '00:00', MASJID.timeZone);
  const seq: SkyPhase[] = [];
  for (let m = 0; m < 24 * 60; m += 5) {
    const p = at(min(start, m)).phase;
    if (seq[seq.length - 1] !== p) seq.push(p);
  }
  return seq;
}

// The phases must appear as an in-order subsequence of ORDER (no going back).
function expectMonotonic(seq: SkyPhase[]) {
  let i = 0;
  for (const p of seq) {
    const j = ORDER.indexOf(p, i);
    expect(j).toBeGreaterThanOrEqual(0);
    i = j;
  }
}

describe('sky phases', () => {
  const noon = wallTimeToInstant('2026-12-23', '12:00', MASJID.timeZone);
  const t = SunCalc.getTimes(noon, latitude, longitude);

  it('picks the expected phase at sample instants on Dec 23 2026', () => {
    expect(at(min(t.sunrise!, 2)).phase).toBe('sunrise');
    expect(at(t.solarNoon).phase).toBe('midday');
    expect(at(min(t.sunset!, -20)).phase).toBe('sunset');
    expect(at(min(t.sunset!, 40)).phase).toBe('eveningTwilight');
    expect(at(min(t.sunrise!, -40)).phase).toBe('fajrTwilight');
    expect(at(min(t.sunrise!, -100)).phase).toBe('preDawn');
    expect(at(min(t.solarNoon, -90)).phase).toBe('morning');
    expect(at(min(t.solarNoon, 90)).phase).toBe('afternoon');
    expect(at(min(t.solarNoon, 200)).phase).toBe('goldenHour');
  });

  it('goes through the full sequence in order with no gaps', () => {
    const seq = dayPhases('2026-12-23');
    expectMonotonic(seq);
    for (const p of [
      'preDawn',
      'fajrTwilight',
      'sunrise',
      'morning',
      'midday',
      'afternoon',
      'goldenHour',
      'sunset',
      'eveningTwilight',
      'night',
    ] as SkyPhase[]) {
      expect(seq).toContain(p);
    }
  });

  it('yields the sequence on a summer day and a DST day', () => {
    for (const d of ['2026-06-21', '2026-03-08']) {
      const seq = dayPhases(d);
      expectMonotonic(seq);
      expect(seq).toEqual(
        expect.arrayContaining(['sunrise', 'morning', 'midday', 'afternoon', 'sunset']),
      );
    }
  });

  it('is correct around local midnight', () => {
    const before = wallTimeToInstant('2026-12-23', '23:55', MASJID.timeZone);
    expect(at(before).phase).toBe('night');
    expect(at(min(before, 10)).phase).toBe('night');
  });

  it('lastThird only when provided and now >= it', () => {
    const n = wallTimeToInstant('2026-12-23', '04:00', MASJID.timeZone);
    const lt = wallTimeToInstant('2026-12-23', '03:00', MASJID.timeZone);
    expect(at(n).phase).toBe('night');
    expect(at(n, { lastThird: lt }).phase).toBe('lastThird');
    expect(at(min(lt, -30), { lastThird: lt }).phase).toBe('night');
    const evening = wallTimeToInstant('2026-12-23', '22:00', MASJID.timeZone);
    expect(at(evening, { lastThird: lt }).phase).toBe('night');
  });

  it('fajrTwilight once masjid Fajr has passed even if altitude < -12', () => {
    const n = wallTimeToInstant('2026-12-23', '06:45', MASJID.timeZone);
    expect(at(n).sun.altitudeDeg).toBeLessThan(-12);
    expect(at(n).phase).toBe('preDawn');
    expect(at(n, { fajr: min(n, -5) }).phase).toBe('fajrTwilight');
    expect(at(n, { fajr: min(n, 5) }).phase).toBe('preDawn');
  });
});

describe('sun and moon data', () => {
  it('reports dayProgress during the day and null at night', () => {
    const t = SunCalc.getTimes(
      wallTimeToInstant('2026-12-23', '12:00', MASJID.timeZone),
      latitude,
      longitude,
    );
    const s = at(t.solarNoon).sun;
    expect(s.aboveHorizon).toBe(true);
    expect(s.dayProgress).toBeGreaterThan(0.4);
    expect(s.dayProgress).toBeLessThan(0.6);
    expect(at(min(t.sunset!, 60)).sun.dayProgress).toBeNull();
  });

  it('moon values come from suncalc', () => {
    const now = new Date('2026-12-24T03:00:00Z');
    const m = at(now).moon;
    const ref = SunCalc.getMoonIllumination(now);
    expect(m.illumination).toBe(ref.fraction);
    expect(m.phase).toBe(ref.phase);
    expect(m.waxing).toBe(ref.waxing);
    expect(m.astronomical).toBe(true);
    const pos = SunCalc.getMoonPosition(now, latitude, longitude);
    expect(m.altitudeDeg).toBe(pos.altitude);
    expect(m.azimuthDeg).toBe(pos.azimuth);
    if (ref.fraction > 0.5) expect(ref.fraction).toBeGreaterThan(0.9);
  });
});

describe('palette and scheduling', () => {
  it('paletteForPhase returns the skyPalettes entry', () => {
    for (const p of Object.keys(skyPalettes) as SkyPhase[]) {
      expect(paletteForPhase(p)).toBe(skyPalettes[p]);
    }
  });

  it('nextPhaseChangeAt is in the future within 24h', () => {
    const now = new Date('2026-12-23T17:00:00Z');
    const next = at(now).nextPhaseChangeAt!;
    expect(next.getTime()).toBeGreaterThan(now.getTime());
    expect(next.getTime() - now.getTime()).toBeLessThanOrEqual(24 * 3_600_000);
    expect(at(next).phase).not.toBe(at(now).phase);
  });
});
