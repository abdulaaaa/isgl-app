import { createHash } from 'node:crypto';
import { z } from 'zod';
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

/** meta/khateebs: when the refresh slot was last claimed and when the sheet was last read. */
const KhateebStateSchema = z.object({
  slotAt: z.string().optional(),
  readAt: z.string().optional(),
});
export type KhateebState = z.infer<typeof KhateebStateSchema>;

/** All reads must come before the first write (a Firestore transaction rule). */
export interface ScheduleTx {
  getMonth(month: string): Promise<MonthScheduleDoc | null>;
  getMeta(): Promise<SyncMetaDoc | null>;
  getKhateebState(): Promise<KhateebState | null>;
  setMonth(month: MonthScheduleDoc): void;
  setMeta(meta: SyncMetaDoc): void;
  setKhateebState(state: KhateebState): void;
}

export interface ScheduleStore {
  getMonth(month: string): Promise<MonthScheduleDoc | null>;
  /** Atomic. `fn` runs again if what it read changed, so it must have no other side effects. */
  transaction<T>(fn: (tx: ScheduleTx) => Promise<T>): Promise<T>;
}

export interface Logger {
  info(msg: string): void;
  warn(msg: string): void;
}

export const pad = (n: number) => String(n).padStart(2, '0');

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

/** Nights left in the month, and the month after it. */
function monthEnd(now: Date) {
  const { y, m, d } = localDate(now);
  const next = m === 12 ? { y: y + 1, m: 1 } : { y, m: m + 1 };
  return { daysLeft: daysInMonth(y, m) - d, next };
}

/**
 * One request per run, always inside one month: Masjidal answered HTTP 400 to 2026-12-25 →
 * 2027-01-31. Normally today → month end. `backfillMonth` starts at the 1st instead, used once,
 * when the current month has never been stored. `nextMonth` asks for the whole next month.
 */
export function computeRange(
  now: Date,
  opts: { backfillMonth?: boolean; nextMonth?: boolean } = {},
): { start: string; end: string } {
  const { y, m, d } = localDate(now);
  const range = (ry: number, rm: number, from: number) => ({
    start: `${ry}-${pad(rm)}-${pad(from)}`,
    end: `${ry}-${pad(rm)}-${pad(daysInMonth(ry, rm))}`,
  });
  if (opts.nextMonth) {
    const { next } = monthEnd(now);
    return range(next.y, next.m, 1);
  }
  return range(y, m, opts.backfillMonth ? 1 : d);
}

/**
 * What tonight's one request should cover. In the last 7 days the next month goes first, until it
 * is stored. It only gets every other night, so when it can't be fetched the current month is
 * still kept up to date.
 */
async function chooseRange(now: Date, store: ScheduleStore) {
  const { y, m } = localDate(now);
  if ((await store.getMonth(`${y}-${pad(m)}`)) === null) {
    return computeRange(now, { backfillMonth: true });
  }
  const { daysLeft, next } = monthEnd(now);
  const itsNight = daysLeft < 7 && daysLeft % 2 === 0;
  const nextMonth = itsNight && (await store.getMonth(`${next.y}-${pad(next.m)}`)) === null;
  return computeRange(now, { nextMonth });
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

/** A sheet with no Friday rows is treated as unreadable, so it never wipes stored names. */
export async function readKhateebs(fetchKhateebs: () => Promise<KhateebMap>): Promise<KhateebMap> {
  const map = await fetchKhateebs();
  if (map.size === 0) throw new Error('Khutbah sheet has no Friday rows');
  return map;
}

/**
 * Sets khateeb on each congregation of a Friday by order: 1st, 2nd, null after. All of them share
 * the day's topic; without one there is no topic field.
 */
export function attachKhateebs(days: DayScheduleDoc[], map: KhateebMap): DayScheduleDoc[] {
  return days.map((day) => {
    if (!isFriday(day.date)) return day;
    const k = map.get(day.date);
    return {
      ...day,
      jumuah: day.jumuah.map(({ label, time }, i) => ({
        label,
        time,
        khateeb: (i === 0 ? k?.first : i === 1 ? k?.second : null) ?? null,
        ...(k?.topic ? { topic: k.topic } : {}),
      })),
    };
  });
}

/** Keeps already-stored khateebs and topics when the sheet could not be read. */
function carryOverKhateebs(days: DayScheduleDoc[], existing: MonthScheduleDoc | null) {
  const old = new Map((existing?.days ?? []).map((d) => [d.date, d]));
  return days.map((day) => {
    const prev = old.get(day.date);
    if (!prev) return day;
    return {
      ...day,
      jumuah: day.jumuah.map((c, i) => {
        const { khateeb, topic } = prev.jumuah[i] ?? {};
        return {
          ...c,
          ...(khateeb === undefined ? {} : { khateeb }),
          ...(topic === undefined ? {} : { topic }),
        };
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
  clock?: () => Date;
}): Promise<{ changedMonths: string[] }> {
  const { now, store, log, clock = () => new Date() } = deps;
  const nowIso = now.toISOString();
  const range = await chooseRange(now, store);
  const raw = await deps.fetchTimings(range);
  if (raw.data.timezone !== MASJID_TIME_ZONE) {
    log.warn(`Masjidal timezone ${raw.data.timezone} differs from expected ${MASJID_TIME_ZONE}`);
  }
  const { timezone, months } = normalize(raw, nowIso, (m) => log.warn(m));
  let khateebs: KhateebMap | null = null;
  let sheetReadAt: string | null = null;
  if (deps.fetchKhateebs) {
    const startedAt = clock().toISOString();
    try {
      khateebs = await readKhateebs(deps.fetchKhateebs);
      sheetReadAt = startedAt;
    } catch (e) {
      log.warn(`Khutbah sheet fetch failed, keeping stored khateebs: ${(e as Error).message}`);
    }
  }
  const fetched = [...months.entries()].sort(([a], [b]) => a.localeCompare(b));
  const changedMonths = await store.transaction(async (tx) => {
    const state = await tx.getKhateebState();
    const meta = await tx.getMeta();
    const stored = await Promise.all(fetched.map(([month]) => tx.getMonth(month)));
    // A refresh that read the sheet after this run did (or in the same millisecond) wins.
    const outdated = sheetReadAt !== null && (state?.readAt ?? '') >= sheetReadAt;
    const metaMonths: SyncMetaDoc['months'] = { ...meta?.months };
    const changed: MonthScheduleDoc[] = [];
    fetched.forEach(([month, days], i) => {
      const existing = stored[i]!;
      let incoming = days;
      if (deps.fetchKhateebs) {
        if (khateebs) incoming = attachKhateebs(incoming, khateebs);
        if (!khateebs || outdated) incoming = carryOverKhateebs(incoming, existing);
      }
      const merged = MonthScheduleDocSchema.parse(
        mergeMonth(existing, incoming, { month, timezone, fetchedAt: nowIso }),
      );
      if (existing?.hash !== merged.hash) {
        changed.push(merged);
        metaMonths[month] = { hash: merged.hash };
      }
    });
    changed.forEach((doc) => tx.setMonth(doc));
    tx.setMeta(
      SyncMetaDocSchema.parse({
        lastSyncedAt: nowIso,
        months: metaMonths,
        schemaVersion: SCHEMA_VERSION,
      }),
    );
    if (sheetReadAt && !outdated) tx.setKhateebState({ ...state, readAt: sheetReadAt });
    return changed.map((c) => c.month);
  });
  log.info(
    `Sync ok: range ${range.start}..${range.end}, changed months: ${changedMonths.join(',') || 'none'}`,
  );
  return { changedMonths };
}

/** In-memory store for tests. */
export class MemoryStore implements ScheduleStore {
  months = new Map<string, MonthScheduleDoc>();
  meta: SyncMetaDoc | null = null;
  khateebState: KhateebState | null = null;
  commits = 0;
  failNextCommit = false;
  /** Runs once, between a transaction's work and its commit, to stage a competing write. */
  beforeCommit: (() => Promise<void>) | null = null;
  private version = 0;
  async getMonth(month: string) {
    return this.months.get(month) ?? null;
  }
  async transaction<T>(fn: (tx: ScheduleTx) => Promise<T>): Promise<T> {
    for (;;) {
      const version = this.version;
      const writes: (() => void)[] = [];
      const read = async <V>(value: V) => {
        if (writes.length > 0) throw new Error('read after write in a transaction');
        return value;
      };
      const result = await fn({
        getMonth: (month) => read(this.months.get(month) ?? null),
        getMeta: () => read(this.meta),
        getKhateebState: () => read(this.khateebState),
        setMonth: (doc) => writes.push(() => this.months.set(doc.month, doc)),
        setMeta: (meta) => writes.push(() => (this.meta = meta)),
        setKhateebState: (state) => writes.push(() => (this.khateebState = state)),
      });
      const hook = this.beforeCommit;
      this.beforeCommit = null;
      await hook?.();
      if (this.version !== version) continue;
      if (writes.length === 0) return result;
      if (this.failNextCommit) {
        this.failNextCommit = false;
        throw new Error('injected commit failure');
      }
      writes.forEach((write) => write());
      this.commits++;
      this.version++;
      return result;
    }
  }
}

/** Minimal structural type of the firebase-admin Firestore bits we use. */
interface Snapshot {
  exists: boolean;
  data(): unknown;
}
interface FirestoreLike {
  collection(name: string): { doc(id: string): unknown };
  doc(path: string): unknown;
  runTransaction<T>(
    fn: (t: {
      get(ref: never): Promise<Snapshot>;
      set(ref: never, data: unknown): unknown;
    }) => Promise<T>,
  ): Promise<T>;
}

export function firestoreStore(db: FirestoreLike): ScheduleStore {
  const monthRef = (m: string) => db.collection('schedules').doc(m) as never;
  const metaRef = () => db.doc('meta/sync') as never;
  const khateebRef = () => db.doc('meta/khateebs') as never;
  const parse = <T>(schema: { parse(data: unknown): T }, s: Snapshot) =>
    s.exists ? schema.parse(s.data()) : null;
  return {
    async getMonth(month) {
      const ref = monthRef(month) as { get(): Promise<Snapshot> };
      return parse(MonthScheduleDocSchema, await ref.get());
    },
    transaction: (fn) =>
      db.runTransaction((t) =>
        fn({
          getMonth: async (m) => parse(MonthScheduleDocSchema, await t.get(monthRef(m))),
          getMeta: async () => parse(SyncMetaDocSchema, await t.get(metaRef())),
          getKhateebState: async () => parse(KhateebStateSchema, await t.get(khateebRef())),
          setMonth: (doc) => void t.set(monthRef(doc.month), MonthScheduleDocSchema.parse(doc)),
          setMeta: (meta) => void t.set(metaRef(), SyncMetaDocSchema.parse(meta)),
          setKhateebState: (state) => void t.set(khateebRef(), KhateebStateSchema.parse(state)),
        }),
      ),
  };
}
