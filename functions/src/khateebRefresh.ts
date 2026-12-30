import { MonthScheduleDocSchema, type DayScheduleDoc } from '../../shared/schema';
import { fetchKhateebs, type KhateebMap } from './khateebs';
import {
  attachKhateebs,
  localDate,
  mergeMonth,
  pad,
  readKhateebs,
  type Logger,
  type ScheduleStore,
} from './sync';

/** The sheet is read at most once per slot, however many people open the app. */
const SLOT_MS = 60_000;

export type RefreshResult = { ok: true; changedMonths: string[] } | { ok: false };

/** Days with the sheet's names and topics; an unchanged day is returned as it was stored. */
function withSheetNames(days: DayScheduleDoc[], map: KhateebMap, today: string): DayScheduleDoc[] {
  return attachKhateebs(days, map).map((next, i) => {
    const day = days[i]!;
    // Rows for past Fridays may be cleared from the sheet; their stored names stay.
    if (day.date < today && !map.has(day.date)) return day;
    const changed = next.jumuah.some(
      (c, j) =>
        (c.khateeb ?? null) !== (day.jumuah[j]!.khateeb ?? null) ||
        (c.topic ?? null) !== (day.jumuah[j]!.topic ?? null),
    );
    return changed ? next : day;
  });
}

export function createKhateebRefresh(deps: {
  store: ScheduleStore;
  sheetUrl: () => string;
  fetch: typeof fetch;
  clock: () => Date;
  log: Logger;
}): () => Promise<RefreshResult> {
  const { store, log, clock } = deps;
  // This instance's copy of the slot, so calls inside it cost no Firestore work.
  let slotAt = -Infinity;

  /** Claims the shared slot; false when another instance holds it. */
  const claim = (now: Date) =>
    store.transaction(async (tx) => {
      const state = await tx.getKhateebState();
      const held = state?.slotAt ? Date.parse(state.slotAt) : -Infinity;
      if (now.getTime() - held < SLOT_MS) {
        slotAt = held;
        return false;
      }
      tx.setKhateebState({ ...state, slotAt: now.toISOString() });
      return true;
    });

  const apply = (map: KhateebMap, readAt: string, now: Date) =>
    store.transaction(async (tx) => {
      const { y, m, d } = localDate(now);
      const today = `${y}-${pad(m)}-${pad(d)}`;
      const next = m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`;
      const state = await tx.getKhateebState();
      if ((state?.readAt ?? '') > readAt) return [];
      const meta = await tx.getMeta();
      const stored = await Promise.all([`${y}-${pad(m)}`, next].map((month) => tx.getMonth(month)));
      const changed = stored.flatMap((existing) => {
        if (!existing) return [];
        const { month, timezone, fetchedAt, athanOnly } = existing;
        // fetchedAt stays: the prayer times were not fetched again.
        const merged = mergeMonth(existing, withSheetNames(existing.days, map, today), {
          month,
          timezone,
          fetchedAt,
          athanOnly,
        });
        return merged.hash === existing.hash ? [] : [MonthScheduleDocSchema.parse(merged)];
      });
      changed.forEach((doc) => tx.setMonth(doc));
      if (meta && changed.length > 0) {
        const hashes = Object.fromEntries(changed.map((c) => [c.month, { hash: c.hash }]));
        tx.setMeta({ ...meta, months: { ...meta.months, ...hashes } });
      }
      tx.setKhateebState({ ...state, readAt });
      return changed.map((c) => c.month);
    });

  return async () => {
    const url = deps.sheetUrl();
    const now = clock();
    const unchanged: RefreshResult = { ok: true, changedMonths: [] };
    if (!url || now.getTime() - slotAt < SLOT_MS) return unchanged;
    // Taken before any await, so calls arriving together do the work once.
    slotAt = now.getTime();
    try {
      if (!(await claim(now))) return unchanged;
      const readAt = clock().toISOString();
      const map = await readKhateebs(() =>
        fetchKhateebs(url, (input) => deps.fetch(input, { signal: AbortSignal.timeout(10_000) })),
      );
      const changedMonths = await apply(map, readAt, now);
      log.info(`Khutbah refresh ok, changed months: ${changedMonths.join(',') || 'none'}`);
      return { ok: true, changedMonths };
    } catch {
      // No error details: they can contain the private sheet address.
      log.warn('Khutbah refresh failed, keeping stored khateebs');
      return { ok: false };
    }
  };
}

export async function refreshReply(method: string, refresh: () => Promise<RefreshResult>) {
  const failed = { cacheControl: 'public, max-age=0, s-maxage=30', body: { ok: false } };
  if (method !== 'GET') return { status: 405, ...failed };
  const result = await refresh();
  if (!result.ok) return { status: 502, ...failed };
  return { status: 200, cacheControl: 'public, max-age=0, s-maxage=60', body: result };
}
