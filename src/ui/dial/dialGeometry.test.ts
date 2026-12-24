import { wallTimeToInstant } from '../../domain/time';
import { angleFor, dialA11yLabel, passedState, sunSegments, type DialMarker } from './dialGeometry';

const TZ = 'America/Indiana/Indianapolis';
const at = (date: string, t: string) => wallTimeToInstant(date, t, TZ);
const D = '2026-12-23';
const start = at(D, '00:00');

const markers = (over: Partial<Record<string, string | null>> = {}): DialMarker[] => {
  const t = {
    fajr: '06:00',
    dhuhr: '12:30',
    asr: '15:08',
    maghrib: '17:20',
    isha: '18:45',
    ...over,
  };
  const mk = (id: string, label: string) => ({
    id,
    label,
    kind: 'athan' as const,
    at: t[id as keyof typeof t] ? at(D, t[id as keyof typeof t] as string) : null,
  });
  return [
    mk('fajr', 'Fajr'),
    mk('dhuhr', 'Dhuhr'),
    mk('asr', 'Asr'),
    mk('maghrib', 'Maghrib'),
    mk('isha', 'Isha'),
  ];
};
const fmt = (d: Date) => d.toISOString().slice(11, 16);

describe('angleFor', () => {
  it('puts midnight at the bottom, noon at the top, 6am left, 6pm right', () => {
    expect(angleFor(start, start)).toBeCloseTo(180);
    expect(angleFor(at(D, '06:00'), start)).toBeCloseTo(270);
    expect(angleFor(at(D, '12:00'), start) % 360).toBeCloseTo(0);
    expect(angleFor(at(D, '18:00'), start)).toBeCloseTo(90);
  });
  it('uses real elapsed time across DST (23h day)', () => {
    const s = at('2026-03-08', '00:00');
    expect(angleFor(at('2026-03-08', '12:00'), s) % 360).toBeCloseTo(((11 / 23) * 360 + 180) % 360);
  });
});

describe('sunSegments', () => {
  const segs = sunSegments(D, 40.4254656, -86.9187807);
  it('is ordered, contiguous and covers 360 degrees from midnight', () => {
    expect(segs[0]!.startDeg).toBeCloseTo(180);
    expect(segs[segs.length - 1]!.endDeg).toBeCloseTo(540);
    for (let i = 1; i < segs.length; i++)
      expect(segs[i]!.startDeg).toBeCloseTo(segs[i - 1]!.endDeg);
    segs.forEach((s) => expect(s.endDeg).toBeGreaterThanOrEqual(s.startDeg));
  });
  it('runs night, astro, civil, day, civil, astro, night', () => {
    expect(segs.map((s) => s.kind)).toEqual([
      'night',
      'astroTwilight',
      'civilTwilight',
      'day',
      'civilTwilight',
      'astroTwilight',
      'night',
    ]);
  });
  it('collapses missing twilight at high latitude in summer', () => {
    const s = sunSegments('2026-06-21', 64.0, -20);
    expect(s[0]!.startDeg).toBeCloseTo(180);
    expect(s[s.length - 1]!.endDeg).toBeCloseTo(540);
    expect(s.map((x) => x.kind)).not.toContain('astroTwilight');
  });
});

describe('passedState', () => {
  it('before Fajr: nothing passed, next is Fajr, no fill', () => {
    const r = passedState(markers(), at(D, '04:00'));
    expect(r).toEqual({ passed: [], next: 'fajr', filledToDeg: null });
  });
  it('between prayers', () => {
    const r = passedState(markers(), at(D, '13:00'));
    expect(r.passed).toEqual(['fajr', 'dhuhr']);
    expect(r.next).toBe('asr');
    expect(r.filledToDeg).toBeCloseTo(angleFor(at(D, '13:00'), start));
  });
  it('after Isha: all passed, no next', () => {
    const r = passedState(markers(), at(D, '21:00'));
    expect(r.passed).toHaveLength(5);
    expect(r.next).toBeNull();
  });
  it('ignores null markers', () => {
    const r = passedState(markers({ fajr: null, asr: null }), at(D, '13:00'));
    expect(r.passed).toEqual(['dhuhr']);
    expect(r.next).toBe('maghrib');
  });
  it('empty schedule', () => {
    const r = passedState(
      markers({ fajr: null, dhuhr: null, asr: null, maghrib: null, isha: null }),
      at(D, '13:00'),
    );
    expect(r).toEqual({ passed: [], next: null, filledToDeg: null });
  });
  it('ignores sunrise for passed/next', () => {
    const m: DialMarker[] = [
      ...markers(),
      { id: 'sunrise', label: 'Sunrise', kind: 'sunrise', at: at(D, '07:40') },
    ];
    expect(passedState(m, at(D, '07:00')).passed).toEqual(['fajr']);
  });
});

describe('dialA11yLabel', () => {
  it('names passed and next', () => {
    expect(dialA11yLabel(markers(), at(D, '13:00'), fmt)).toBe(
      `Day dial. Passed: Fajr, Dhuhr. Next: Asr at ${fmt(at(D, '15:08'))}.`,
    );
  });
  it('handles none passed and none next', () => {
    expect(dialA11yLabel(markers(), at(D, '04:00'), fmt)).toContain('Passed: none.');
    expect(dialA11yLabel(markers(), at(D, '21:00'), fmt)).toContain('No more prayers today.');
  });
});
