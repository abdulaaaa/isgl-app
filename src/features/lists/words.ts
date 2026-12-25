// How the managers' lists read. Pure, so that it can be tested without a screen.
import type { Answers } from '../../../shared/cases';
import type { ManagerArea } from '../../../shared/fobs';
import {
  phaseOf,
  plateOf,
  REGISTERS,
  REGISTER_SPECS,
  type Register,
  type RegisterRecord,
} from '../../../shared/registers';
import type { ServiceRow } from '../../../shared/serviceReplies';
import type { Tone } from '../../ui/form';
import { timeLabel } from '../../ui/time';
import { dateWords } from '../access/items';

export const LIST_WORDS: Record<Register, { label: string; one: string; search: string }> = {
  vehicles: { label: 'Allowed vehicles', one: 'a vehicle', search: 'Plate, name or room' },
  violations: { label: 'Parking violations', one: 'a violation', search: 'Plate, place or reason' },
  rooms: { label: 'Rooms', one: 'a room', search: 'Room or notes' },
  stays: { label: 'Stays', one: 'a stay', search: 'Name or room' },
  repairs: { label: 'Repairs', one: 'a repair', search: 'Place, problem or who fixed it' },
  staffLinks: { label: 'Staff links', one: 'a link', search: 'Name or link' },
};

/** The lists someone may open. Every manager has the links. */
export const listsFor = (areas: readonly ManagerArea[]): Register[] =>
  areas.length === 0
    ? []
    : REGISTERS.filter((r) => {
        const { area } = REGISTER_SPECS[r];
        return area === null || areas.includes(area);
      });

export function listsDetail(areas: readonly ManagerArea[]): string {
  const names = [
    areas.includes('parking') && 'parking',
    areas.includes('housing') && 'housing',
    areas.includes('maintenance') && 'repairs',
    'staff links',
  ].filter((n) => n !== false);
  const last = names.pop()!;
  const text = names.length > 0 ? `${names.join(', ')} and ${last}` : last;
  return text[0]!.toUpperCase() + text.slice(1);
}

export type RoomNames = ReadonlyMap<string, string>;
export type Line = {
  record: RegisterRecord;
  title: string;
  /** Under the title, one line each. */
  details: string[];
  pill: { label: string; tone: Tone } | null;
};

const PHASE = {
  vehicles: {
    now: { label: 'Allowed', tone: 'good' },
    upcoming: { label: 'Not allowed yet', tone: 'bad' },
    past: { label: 'No longer allowed', tone: 'bad' },
  },
  stays: {
    now: { label: 'Here now', tone: 'good' },
    upcoming: { label: 'Coming up', tone: 'waiting' },
    past: { label: 'Past', tone: 'neutral' },
  },
} as const;

const REPAIR = {
  ongoing: { label: 'Not fixed yet', tone: 'bad' },
  temporary: { label: 'Temporary fix', tone: 'waiting' },
  done: { label: 'Fixed', tone: 'good' },
} as const;

const day = (date: string) => dateWords(date, true);
function period({ from, until }: Answers): string | null {
  if (from && until) return `${day(from)} to ${day(until)}`;
  if (from) return `From ${day(from)}`;
  return until ? `Until ${day(until)}` : null;
}
const roomName = (rooms: RoomNames, id: string | undefined) => {
  const name = rooms.get(id ?? '');
  return name ? `Room ${name}` : 'Room not found';
};

export function lineOf(
  register: Register,
  record: RegisterRecord,
  today: string,
  rooms: RoomNames,
): Line {
  const v = record.values;
  const line = (
    title: string | undefined,
    details: (string | null | undefined)[],
    pill: Line['pill'] = null,
  ): Line => ({
    record,
    title: title ?? '',
    details: [...details, v.notes].filter((d): d is string => !!d),
    pill,
  });
  switch (register) {
    case 'vehicles':
      return line(
        `${v.region} ${v.plate}`,
        [[v.name, v.unit].filter(Boolean).join(' \u00b7 '), period(v)],
        PHASE.vehicles[phaseOf(v, today)],
      );
    case 'violations':
      return line(`${v.region} ${v.plate}`, [
        v.reason,
        `${day(v.date!)}, ${timeLabel(v.time!)} \u00b7 ${v.place}`,
      ]);
    case 'rooms':
      return line(`Room ${v.name}`, []);
    case 'stays':
      return line(
        v.name,
        [roomName(rooms, v.room), period(v), v.phone],
        PHASE.stays[phaseOf(v, today)],
      );
    case 'repairs':
      return line(
        v.place,
        [
          v.problem,
          v.work,
          [day(v.date!), v.by, v.cost && `$${v.cost}`].filter(Boolean).join(' \u00b7 '),
        ],
        REPAIR[v.state as keyof typeof REPAIR],
      );
    case 'staffLinks':
      return line(v.title, []);
  }
}

const natural = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const PHASE_ORDER = { now: 0, upcoming: 1, past: 2 };
const REPAIR_ORDER: Record<string, number> = { ongoing: 0, temporary: 1, done: 2 };

/** What matters today first; then the newest, or by name. */
export function inOrder(register: Register, lines: Line[], today: string): Line[] {
  const newest = (a: Line, b: Line, key: string) =>
    natural.compare(b.record.values[key] ?? '', a.record.values[key] ?? '');
  const rank = ({ record: { values } }: Line) =>
    register === 'repairs' ? REPAIR_ORDER[values.state!]! : PHASE_ORDER[phaseOf(values, today)];
  return [...lines].sort((a, b) => {
    switch (register) {
      case 'violations':
        return newest(a, b, 'date') || newest(a, b, 'time');
      case 'repairs':
        return rank(a) - rank(b) || newest(a, b, 'date');
      case 'stays': {
        const by = rank(a) - rank(b);
        if (by) return by;
        // The next to arrive first, but the last to leave first.
        return phaseOf(a.record.values, today) === 'past'
          ? newest(a, b, 'until')
          : newest(b, a, 'from');
      }
      default:
        return natural.compare(a.title, b.title);
    }
  });
}

/** Finds words anywhere in a record, and a plate however it was typed. */
export function matches({ record: { values }, title, details }: Line, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (q === '') return true;
  if ([title, ...details, values.url ?? ''].some((t) => t.toLowerCase().includes(q))) return true;
  const plate = plateOf(query);
  return (
    values.plate !== undefined &&
    plate !== '' &&
    [values.plate, `${values.region}${values.plate}`].some((p) => p.includes(plate))
  );
}

/** Who is in a room today, or that it is free, for the list of rooms. */
export function roomNow(roomId: string, stays: RegisterRecord[], today: string): Line['pill'] {
  const now = stays.find((s) => s.values.room === roomId && phaseOf(s.values, today) === 'now');
  return now
    ? { label: `${now.values.name} until ${dateWords(now.values.until!)}`, tone: 'neutral' }
    : { label: 'Free today', tone: 'good' };
}

/** A record started from what someone sent, so that nobody types it twice. */
export function fromRequest(r: ServiceRow): { register: Register; values: Answers } | null {
  // Once their details are removed there is nothing to start from.
  if (r.kind === 'housing' && r.name) {
    const { date = '', until = '' } = r.answers;
    return {
      register: 'stays',
      values: { name: r.name, phone: r.phone, from: date, until },
    };
  }
  if (r.kind === 'maintenance' && r.location) {
    return {
      register: 'repairs',
      values: { place: r.location, category: r.category ?? '', problem: r.details },
    };
  }
  return null;
}
