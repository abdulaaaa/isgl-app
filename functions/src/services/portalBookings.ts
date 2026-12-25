// Bookings made in the older portal, so a space isn't given out twice. Read only.
import { DateStringSchema } from '../../../shared/schema';
import { SPACES, type Slot, type Space } from '../../../shared/services';

export type PortalData = { reservations: unknown; requests: unknown[] };
export type PortalBooking = Omit<Slot, 'date'> & {
  /** Null for a place the app doesn't list. */
  space: Space | null;
  place: string;
  title: string;
};
export type PortalDay = {
  bookings: PortalBooking[];
  /** False when a booking that might be on this day could not be understood. */
  readable: boolean;
};

const BOOKED = ['approved', 'in progress', 'completed'];

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const rows = (v: unknown): Record<string, unknown>[] =>
  typeof v === 'object' && v !== null
    ? Object.values(v).filter((x) => typeof x === 'object' && x !== null)
    : [];

/** "6:30 PM" or "18:30" as "18:30", else null. */
export function portalTime(raw: unknown): string | null {
  const m = /^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i.exec(text(raw));
  if (!m) return null;
  let hour = Number(m[1]);
  const half = m[3]?.toUpperCase();
  if (Number(m[2]) > 59 || hour > (half ? 12 : 23) || (half && hour < 1)) return null;
  if (half) hour = (hour % 12) + (half === 'PM' ? 12 : 0);
  return `${String(hour).padStart(2, '0')}:${m[2]}`;
}

export function portalDay(data: PortalData, date: string): PortalDay {
  const reservations = rows(data.reservations);
  const day: PortalDay = { bookings: [], readable: true };

  const add = (rowDate: unknown, start: unknown, end: unknown, place: string, title: string) => {
    const on = text(rowDate);
    if (!DateStringSchema.safeParse(on).success) {
      day.readable = false;
      return;
    }
    if (on !== date) return;
    const from = portalTime(start);
    const to = portalTime(end);
    if (!from || !to || to <= from) {
      day.readable = false;
      return;
    }
    const space = SPACES.find((s) => s.label.toLowerCase() === place.toLowerCase())?.key ?? null;
    day.bookings.push({ space, place: place || 'ISGL', title, start: from, end: to });
  };

  for (const r of reservations) {
    if (text(r.status).toLowerCase() !== 'reserved') continue;
    add(r.date, r.startTime, r.endTime, text(r.space), text(r.title));
  }
  // Some approved requests never got a reservation. Where there is one, it has the last word, for
  // example when it was cancelled later.
  const reserved = new Set(reservations.map((r) => text(r.requestId)).filter(Boolean));
  for (const r of data.requests.flatMap(rows)) {
    if (!BOOKED.includes(text(r.status).toLowerCase()) || reserved.has(text(r.requestId))) continue;
    add(r.requestedDate, r.startTime, r.endTime, text(r.location), text(r.eventName));
  }
  day.bookings.sort((a, b) => (a.start < b.start ? -1 : 1));
  return day;
}
