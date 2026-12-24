import { createHash } from 'node:crypto';
import {
  MonthScheduleDocSchema,
  SyncMetaDocSchema,
  SCHEMA_VERSION,
  type DayScheduleDoc,
  type MonthScheduleDoc,
  type SyncMetaDoc,
} from '../../shared/schema';
import type { RawTimingsResponse } from './masjidal';
import { normalize } from './normalize';
import type { KhateebMap } from './khateebs';

export const MASJID_TIME_ZONE = 'America/Indiana/Indianapolis';

export interface ScheduleStore {
  getMonth(month: string): Promise<MonthScheduleDoc | null>;
  getMeta(): Promise<SyncMetaDoc | null>;
  commit(writes: { months: MonthScheduleDoc[]; meta: SyncMetaDoc }): Promise<void>;
}

export interface Logger {
  info(msg: string): void;
  warn(msg: string): void;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Masjid-local calendar date of an instant, as {y, m, d}. */
export function localDate(now: Date, timeZone: string = MASJID_TIME_ZONE) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return { y: get('year'), m: get('month'), d: get('day') };
}

const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/**
 * One request per run, covering only what is needed: today → month end (→ end of next
 * month in the last 7 days). `backfillMonth` starts at the 1st instead — used once, when
 * the current month has never been stored, so the monthly timetable is complete.
 */
export function computeRange(
  now: Date,
  opts: { backfillMonth?: boolean } = {},
): { start: string; end: string } {
  const { y, m, d: today } = localDate(now);
  const d = opts.backfillMonth ? 1 : today;
  const dim = daysInMonth(y, m);
  const nearEnd = dim - today < 7;
  const em = nearEnd ? (m === 12 ? 1 : m + 1) : m;
  const ey = nearEnd && m === 12 ? y + 1 : y;
  return { start: `${y}-${pad(m)}-${pad(d)}`, end: `${ey}-${pad(em)}-${pad(daysInMonth(ey, em))}` };
}

function canonical(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === 'object') {
    return Object.fromEntries(
      Object.keys(v as object)
        .sort()
        .map((k) => [k, canonical((v as Record<string, unknown>)[k])]),
    );
  }
  return v;
}

export function hashMonth(timezone: string, days: DayScheduleDoc[]): string {
  return createHash('sha256')
    .update(JSON.stringify(canonical({ timezone, days })))
    .digest('hex');
}

export function mergeMonth(
  existing: MonthScheduleDoc | null,
  incoming: DayScheduleDoc[],
  meta: { month: string; timezone: string; fetchedAt: string },
): MonthScheduleDoc {
  const byDate = new Map<string, DayScheduleDoc>();
  for (const d of existing?.days ?? []) byDate.set(d.date, d);
  for (const d of incoming) byDate.set(d.date, d);
  const days = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  const hash = hashMonth(meta.timezone, days);
  const unchanged = existing?.hash === hash;
  return {
    month: meta.month,
    timezone: meta.timezone,
    days,
    hash,
    fetchedAt: unchanged ? existing!.fetchedAt : meta.fetchedAt,
    schemaVersion: SCHEMA_VERSION,
  };
}

const isFriday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay() === 5;

/** Sets khateeb on each congregation of a Friday by order: 1st, 2nd, null after. */
function attachKhateebs(days: DayScheduleDoc[], map: KhateebMap): DayScheduleDoc[] {
  return days.map((day) => {
    if (!isFriday(day.date)) return day;
    const k = map.get(day.date);
    return {
      ...day,
      jumuah: day.jumuah.map((c, i) => ({
        ...c,
        khateeb: (i === 0 ? k?.first : i === 1 ? k?.second : null) ?? null,
      })),
    };
  });
}

/** Keeps already-stored khateeb values when the sheet could not be read. */
function carryOverKhateebs(days: DayScheduleDoc[], existing: MonthScheduleDoc | null) {
  const old = new Map((existing?.days ?? []).map((d) => [d.date, d]));
  return days.map((day) => {
    const prev = old.get(day.date);
    if (!prev) return day;
    return {
      ...day,
      jumuah: day.jumuah.map((c, i) => {
        const k = prev.jumuah[i]?.khateeb;
        return k === undefined ? c : { ...c, khateeb: k };
      }),
    };
  });
}

export async function syncSchedules(deps: {
  now: Date;
  fetchTimings: (range: { start: string; end: string }) => Promise<RawTimingsResponse>;
  store: ScheduleStore;
  log: Logger;
  fetchKhateebs?: () => Promise<KhateebMap>;
}): Promise<{ changedMonths: string[] }> {
  const { now, store, log } = deps;
  const nowIso = now.toISOString();
  const { y, m } = localDate(now);
  const currentMonth = `${y}-${pad(m)}`;
  const range = computeRange(now, { backfillMonth: (await store.getMonth(currentMonth)) === null });
  const raw = await deps.fetchTimings(range);
  if (raw.data.timezone !== MASJID_TIME_ZONE) {
    log.warn(`Masjidal timezone ${raw.data.timezone} differs from expected ${MASJID_TIME_ZONE}`);
  }
  const { timezone, months } = normalize(raw, nowIso, (m) => log.warn(m));
  let khateebs: KhateebMap | null = null;
  if (deps.fetchKhateebs) {
    try {
      khateebs = await deps.fetchKhateebs();
    } catch (e) {
      log.warn(`Khutbah sheet fetch failed, keeping stored khateebs: ${(e as Error).message}`);
    }
  }
  const meta = (await store.getMeta()) ?? {
    lastSyncedAt: nowIso,
    months: {},
    schemaVersion: SCHEMA_VERSION,
  };
  const metaMonths: SyncMetaDoc['months'] = { ...meta.months };
  const changed: MonthScheduleDoc[] = [];
  for (const [month, days] of [...months.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const existing = await store.getMonth(month);
    let incoming = days;
    if (deps.fetchKhateebs) {
      incoming = khateebs ? attachKhateebs(days, khateebs) : carryOverKhateebs(days, existing);
    }
    const merged = MonthScheduleDocSchema.parse(
      mergeMonth(existing, incoming, { month, timezone, fetchedAt: nowIso }),
    );
    if (existing?.hash !== merged.hash) {
      changed.push(merged);
      metaMonths[month] = { hash: merged.hash };
    }
  }
  const newMeta = SyncMetaDocSchema.parse({
    lastSyncedAt: nowIso,
    months: metaMonths,
    schemaVersion: SCHEMA_VERSION,
  });
  await store.commit({ months: changed, meta: newMeta });
  log.info(
    `Sync ok: range ${range.start}..${range.end}, changed months: ${changed.map((m) => m.month).join(',') || 'none'}`,
  );
  return { changedMonths: changed.map((m) => m.month) };
}

/** In-memory store for tests. */
export class MemoryStore implements ScheduleStore {
  months = new Map<string, MonthScheduleDoc>();
  meta: SyncMetaDoc | null = null;
  commits = 0;
  failNextCommit = false;
  async getMonth(month: string) {
    return this.months.get(month) ?? null;
  }
  async getMeta() {
    return this.meta;
  }
  async commit(w: { months: MonthScheduleDoc[]; meta: SyncMetaDoc }) {
    if (this.failNextCommit) {
      this.failNextCommit = false;
      throw new Error('injected commit failure');
    }
    this.commits++;
    for (const m of w.months) this.months.set(m.month, m);
    this.meta = w.meta;
  }
}

/** Minimal structural type of the firebase-admin Firestore bits we use. */
interface FirestoreLike {
  collection(name: string): { doc(id: string): unknown };
  doc(path: string): unknown;
  batch(): { set(ref: never, data: unknown): unknown; commit(): Promise<unknown> };
}

export function firestoreStore(db: FirestoreLike): ScheduleStore {
  type Ref = { get(): Promise<{ exists: boolean; data(): unknown }> };
  const monthRef = (m: string) => db.collection('schedules').doc(m) as Ref;
  const metaRef = () => db.doc('meta/sync') as Ref;
  return {
    async getMonth(month) {
      const s = await monthRef(month).get();
      return s.exists ? MonthScheduleDocSchema.parse(s.data()) : null;
    },
    async getMeta() {
      const s = await metaRef().get();
      return s.exists ? SyncMetaDocSchema.parse(s.data()) : null;
    },
    async commit({ months, meta }) {
      const batch = db.batch();
      for (const m of months)
        batch.set(monthRef(m.month) as never, MonthScheduleDocSchema.parse(m));
      batch.set(metaRef() as never, SyncMetaDocSchema.parse(meta));
      await batch.commit();
    },
  };
}
