// Copies the older portal's lists into the app's. Nothing here is logged: the rows are full of
// personal details.
import { createHash } from 'node:crypto';

import { LONG_MAX, TEXT_MAX, type Answers } from '../../../shared/cases';
import { localDate } from '../../../shared/fobs';
import {
  keyOf,
  plateOf,
  wrongValues,
  type Register,
  type RegisterRecord,
} from '../../../shared/registers';

/** Where each list is in the portal's database. */
export const PORTAL_PATHS: Record<Register, string> = {
  vehicles: 'parkingDirectoryV47/vehicles',
  violations: 'parkingDirectoryV47/violations',
  rooms: 'housingDirectory/rooms',
  stays: 'housingDirectory/stays',
  repairs: 'maintenanceDirectory',
  staffLinks: 'adminBookmarks',
};

/** A record that came from the portal and hasn't been changed here. A save here drops `source`. */
export type CopiedRecord = RegisterRecord & { source: 'portal' };

export type CopyState = {
  startedAt: number;
  /** Portal id, hashed, to a hash of the row last dealt with. */
  seen: Record<string, string>;
  /** Rows that couldn't be used. */
  unusable: number;
};

export type PortalRow = { key: string; hash: string; record: CopiedRecord };

type Row = Record<string, unknown>;
const text = (v: unknown) =>
  typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '';
const short = (v: unknown) => text(v).slice(0, TEXT_MAX);
const notes = (...parts: unknown[]) =>
  parts.map(text).filter(Boolean).join('\n').slice(0, LONG_MAX);
const hashOf = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 24);
const idFor = (register: Register, portalId: string) =>
  `portal-${hashOf(`${register}/${portalId}`)}`;

const CATEGORY: Record<string, string> = {
  'Plumbing / Wudu': 'plumbing',
  'Electrical / Lighting': 'electrical',
  'HVAC / Heating / Cooling': 'hvac',
  'Doors / Locks / Access Control': 'door',
  'Furniture / Fixtures': 'furniture',
  'Cleaning / Janitorial': 'cleaning',
  'Exterior / Landscaping': 'outdoor',
};
const REPAIR_STATE: Record<string, string> = {
  Resolved: 'done',
  'Temporary Fix': 'temporary',
  Ongoing: 'ongoing',
};
/** Stays that never happened. */
const NOT_A_STAY = ['cancelled', 'canceled', 'declined'];

const dayBefore = (at: number) => localDate(new Date(at - 86_400_000));
const switchedOff = (r: Row) => r.active === false;

/** The app's values for a portal row, or null for one that says nothing to keep. */
function valuesOf(register: Register, r: Row, changedAt: number): Answers | null {
  const from = text(r.validFrom);
  const until = text(r.validUntil);
  switch (register) {
    case 'vehicles': {
      const off = switchedOff(r) ? dayBefore(changedAt) : '';
      // Whichever ends first. A car switched off must never read as allowed.
      const last = off && (!until || off < until) ? off : until;
      return {
        plate: text(r.plate),
        region: text(r.region),
        name: short(r.name),
        unit: short(r.unit),
        from: from && last && from > last ? '' : from,
        until: last,
        notes: notes(r.notes),
      };
    }
    case 'violations': {
      const [date = '', time = ''] = text(r.observedLocal).split(/[ T]/);
      return {
        plate: text(r.plate),
        region: text(r.region),
        date,
        time: time.slice(0, 5),
        place: short(r.location),
        reason: short(r.violation),
        notes: notes(r.notes),
      };
    }
    case 'rooms':
      return { name: short(r.room), notes: notes(switchedOff(r) && 'Not in use', r.notes) };
    case 'stays': {
      if (NOT_A_STAY.includes(text(r.status).toLowerCase())) return null;
      const contact = text(r.contact);
      const isPhone = /^[\d\s().+-]{7,30}$/.test(contact);
      return {
        room: idFor('rooms', text(r.room)),
        name: short(r.name),
        phone: isPhone ? contact : '',
        from: text(r.startDate),
        until: text(r.endDate),
        notes: notes(
          r.stayType,
          r.gender,
          isPhone ? '' : contact,
          r.email !== contact && r.email,
          r.notes,
        ),
      };
    }
    case 'repairs': {
      const category = CATEGORY[text(r.category)];
      const cost = Number(r.cost);
      return {
        date: text(r.issueDate),
        place: short(r.location) || 'Not given',
        category: category ?? 'other',
        problem: notes(r.problem),
        work: notes(r.resolution),
        by: short(r.fixedBy),
        cost: Number.isFinite(cost) && cost > 0 ? cost.toFixed(2) : '',
        state: REPAIR_STATE[text(r.repairStatus)] ?? '',
        notes: notes(category ? '' : r.category, r.contact, r.notes),
      };
    }
    case 'staffLinks':
      return switchedOff(r)
        ? null
        : { title: short(r.label), url: text(r.url), notes: notes(r.category) };
  }
}

/** The rows of one portal list that can be kept, and how many can't. */
export function readRows(
  register: Register,
  data: unknown,
  now: number,
): { rows: PortalRow[]; unusable: number } {
  const today = localDate(new Date(now));
  const rows = new Map<string, PortalRow>();
  let unusable = 0;
  const entries = typeof data === 'object' && data !== null ? Object.entries(data) : [];
  for (const [portalId, raw] of entries) {
    // Realtime Database turns lists with gaps into arrays with nulls.
    if (raw === null) continue;
    const row = (typeof raw === 'object' ? raw : {}) as Row;
    const at = typeof row.updatedAt === 'number' ? row.updatedAt : row.createdAt;
    const changedAt = typeof at === 'number' && at > 0 && at <= now ? Math.floor(at) : now;
    const raws = valuesOf(register, row, changedAt);
    if (!raws) continue;
    const values = Object.fromEntries(
      Object.entries(raws)
        .map(([k, v]) => [k, k === 'plate' || k === 'region' ? plateOf(v) : v] as const)
        .filter(([, v]) => v !== ''),
    );
    if (wrongValues(register, values, today).length > 0) {
      unusable++;
      continue;
    }
    // Stays name their room, so a room's id is made from its name.
    const id =
      keyOf(register, values) ?? idFor(register, register === 'rooms' ? values.name! : portalId);
    if (rows.has(id)) {
      unusable++;
      continue;
    }
    const key = hashOf(id);
    rows.set(id, {
      key,
      hash: hashOf(JSON.stringify(row)),
      record: {
        id,
        version: 1,
        values,
        updatedAt: changedAt,
        updatedBy: 'the older portal',
        source: 'portal',
      },
    });
  }
  return { rows: [...rows.values()], unusable };
}

const SLOT_MS = 60_000;
const CHUNK = 100;

export interface CopyTx {
  state(register: Register): Promise<CopyState | null>;
  putState(register: Register, s: CopyState): void;
  /** With `source` when it is still the portal's. */
  stored(register: Register, id: string): Promise<(RegisterRecord & { source?: string }) | null>;
  put(register: Register, r: CopiedRecord): void;
}
export interface CopyDeps {
  run<T>(fn: (tx: CopyTx) => Promise<T>): Promise<T>;
  readPortal: (path: string) => Promise<unknown>;
  now: () => number;
}

/** Brings over what is new or changed in the portal. Returns how many rows couldn't be used. */
export async function copyFromPortal(deps: CopyDeps, register: Register): Promise<number> {
  const now = deps.now();
  const { due, state } = await deps.run(async (tx) => {
    const old = (await tx.state(register)) ?? { startedAt: 0, seen: {}, unusable: 0 };
    if (now - old.startedAt < SLOT_MS) return { due: false, state: old };
    tx.putState(register, { ...old, startedAt: now });
    return { due: true, state: old };
  });
  if (!due) return state.unusable;

  const { rows, unusable } = readRows(register, await deps.readPortal(PORTAL_PATHS[register]), now);
  const changed = rows.filter((r) => state.seen[r.key] !== r.hash);
  for (let i = 0; i < changed.length || i === 0; i += CHUNK) {
    const chunk = changed.slice(i, i + CHUNK);
    if (chunk.length === 0 && unusable === state.unusable) break;
    await deps.run(async (tx) => {
      const latest = (await tx.state(register)) ?? { startedAt: now, seen: {}, unusable: 0 };
      const stored = await Promise.all(chunk.map((r) => tx.stored(register, r.record.id)));
      chunk.forEach(({ key, record }, n) => {
        const old = stored[n];
        // Changed here, or added here first.
        if (old && old.source !== 'portal') return;
        // Copied before and gone now, so someone removed it on purpose.
        if (!old && Object.hasOwn(latest.seen, key)) return;
        tx.put(register, { ...record, version: (old?.version ?? 0) + 1 });
      });
      tx.putState(register, {
        ...latest,
        unusable,
        seen: { ...latest.seen, ...Object.fromEntries(chunk.map((r) => [r.key, r.hash])) },
      });
    });
  }
  return unusable;
}
