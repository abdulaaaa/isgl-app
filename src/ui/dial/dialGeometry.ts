import { getPosition, getTimes } from 'suncalc';

import { MASJID } from '../../config/masjid';
import { addLocalDays, localDateOf, wallTimeToInstant } from '../../domain/time';

export type DialMarker = { id: string; label: string; at: Date | null; kind: 'athan' | 'sunrise' };
/** Degrees on the dial: 0 = top (noon), clockwise. Segments are unwrapped: 180 (midnight) to 540. */
export type DialSegment = {
  kind: 'night' | 'astroTwilight' | 'civilTwilight' | 'day';
  startDeg: number;
  endDeg: number;
};

const tz = MASJID.timeZone;
const midnight = (date: string) => wallTimeToInstant(date, '00:00', tz);

/** Unwrapped degrees: 180 at local midnight rising to 540 at the next one. */
function unwrapped(at: Date, date: string): number {
  const s = midnight(date).getTime();
  const e = midnight(addLocalDays(date, 1)).getTime();
  const f = Math.min(1, Math.max(0, (at.getTime() - s) / (e - s)));
  return 180 + f * 360;
}

/** Degrees 0..360, 0 = top (noon), clockwise; local midnight (dayStart) = 180. */
export function angleFor(at: Date, dayStart: Date): number {
  const date = localDateOf(dayStart, tz);
  const s = dayStart.getTime();
  const e = midnight(addLocalDays(date, 1)).getTime();
  return (180 + ((at.getTime() - s) / (e - s)) * 360) % 360;
}

export function sunSegments(date: string, lat: number, lng: number): DialSegment[] {
  const noon = wallTimeToInstant(date, '12:00', tz);
  const t = getTimes(noon, lat, lng);
  const valid = (d: Date | null | undefined): d is Date =>
    d instanceof Date && !Number.isNaN(d.getTime());
  if (!valid(t.sunrise) || !valid(t.sunset)) {
    const up = getPosition(noon, lat, lng).altitude > 0;
    return [{ kind: up ? 'day' : 'night', startDeg: 180, endDeg: 540 }];
  }
  // Boundaries: [time, kind that begins there]
  const bounds: [Date | null, DialSegment['kind']][] = [
    [t.nightEnd, 'astroTwilight'],
    [t.dawn, 'civilTwilight'],
    [t.sunrise, 'day'],
    [t.sunset, 'civilTwilight'],
    [t.dusk, 'astroTwilight'],
    [t.night, 'night'],
  ];
  const segs: DialSegment[] = [];
  let kind: DialSegment['kind'] = 'night';
  let cursor = 180;
  for (const [time, next] of bounds) {
    if (!valid(time)) continue;
    const deg = Math.max(cursor, unwrapped(time, date));
    segs.push({ kind, startDeg: cursor, endDeg: deg });
    cursor = deg;
    kind = next;
  }
  segs.push({ kind, startDeg: cursor, endDeg: 540 });
  return segs.filter((s) => s.endDeg - s.startDeg > 1e-9);
}

export function passedState(markers: DialMarker[], now: Date) {
  const athans = markers
    .filter((m): m is DialMarker & { at: Date } => m.kind === 'athan' && m.at != null)
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  const passed = athans.filter((m) => m.at.getTime() <= now.getTime()).map((m) => m.id);
  const next = athans.find((m) => m.at.getTime() > now.getTime())?.id ?? null;
  const first = athans[0];
  const filledToDeg =
    first && first.at.getTime() <= now.getTime()
      ? angleFor(now, midnight(localDateOf(now, tz)))
      : null;
  return { passed, next, filledToDeg };
}

export function dialA11yLabel(markers: DialMarker[], now: Date, fmt: (d: Date) => string): string {
  const { passed, next } = passedState(markers, now);
  const label = (id: string) => markers.find((m) => m.id === id)?.label ?? id;
  const p = passed.length ? passed.map(label).join(', ') : 'none';
  const nm = next ? markers.find((m) => m.id === next) : null;
  const tail = nm?.at ? `Next: ${nm.label} at ${fmt(nm.at)}.` : 'No more prayers today.';
  return `Day dial. Passed: ${p}. ${tail}`;
}
