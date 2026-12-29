// Copies key fob records from the older portal into Firestore. Nothing here is logged: the records
// are full of personal details.
import { createHash } from 'node:crypto';

import {
  normaliseEmail,
  normaliseFobNumber,
  normalisePhone,
  type Fob,
  type FobRequest,
  type FobStatus,
  type PermanentStatus,
} from '../../../shared/fobs';
import type { FobStore, FobTx } from './store';

const MINUTE = 60_000;
/**
 * How old the last import may be before each caller sets off another. Every import downloads the
 * portal's whole list, so this decides what the portal's database costs.
 */
export const IMPORT_AGE = {
  /** A manager pressed Refresh. */
  asked: MINUTE,
  manager: 15 * MINUTE,
  member: 60 * MINUTE,
} as const;
const CHUNK = 50;
const STATE = 'portalImport';

interface ImportState {
  startedAt: number;
  hashes: Record<string, string>;
}

const STATUSES = new Map<string, PermanentStatus>([
  ['submitted', 'pending'],
  ['received', 'pending'],
  ['in progress', 'pending'],
  ['ready for pickup', 'ready'],
  ['completed', 'active'],
  ['restored', 'active'],
  ['lost', 'lost'],
  ['returned', 'returned'],
  ['revoked', 'revoked'],
  ['deactivated', 'revoked'],
  ['declined', 'rejected'],
  ['rejected', 'rejected'],
  ['cancelled', 'cancelled'],
  ['canceled', 'cancelled'],
]);

/** Which record speaks for a fob: live beats lost beats handed back. No entry: holds no fob. */
const RANK: Partial<Record<PermanentStatus, number>> = {
  active: 3,
  ready: 3,
  lost: 2,
  returned: 1,
  revoked: 1,
};

const holdsFob = (s: FobRequest['status']): s is FobStatus => Object.hasOwn(RANK, s);

/** One usable portal row. */
interface Entry {
  id: string;
  portalId: string;
  statusText: string;
  status: PermanentStatus;
  name: string;
  email: string;
  phone: string;
  note: string;
  message: string | null;
  adminNotes: string | null;
  number: string;
  /** Normalised number, only when this status holds a fob. */
  key: string | null;
  submittedAt: number;
  lastUpdated: number;
  issuedAt: number;
  hash: string;
}

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const millis = (v: unknown) =>
  typeof v === 'number' && Number.isFinite(v) && v >= 1 ? Math.floor(v) : 0;

function parseRow(raw: unknown): Entry | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const row = raw as Record<string, unknown>;
  const portalId = text(row.requestId);
  const name = text(row.name);
  const statusText = text(row.status);
  const status = STATUSES.get(statusText.toLowerCase());
  // Firestore reserves __x__ as a field name, and the id is one in the state document.
  if (!portalId || portalId.length > 500 || /^__.*__$/.test(portalId)) return null;
  if (!name || !status) return null;
  const type = text(row.requestType);
  if (type && type !== 'Key Fob') return null;
  const number = text(row.fobNumber);
  const fields = {
    id: `portal-${portalId.replace(/[^A-Za-z0-9_-]/g, '_')}`.slice(0, 128),
    portalId,
    statusText,
    status,
    name,
    email: normaliseEmail(text(row.email)),
    phone: normalisePhone(text(row.phone)),
    note: text(row.details).slice(0, 500),
    message: text(row.requesterUpdate) || null,
    adminNotes: text(row.adminNotes) || null,
    number,
    key: holdsFob(status) ? normaliseFobNumber(number) : null,
    submittedAt: millis(row.submittedAt),
    lastUpdated: millis(row.lastUpdated),
    issuedAt: millis(row.fobIssuedAt),
  };
  const hash = createHash('sha256').update(JSON.stringify(fields)).digest('hex').slice(0, 24);
  return { ...fields, hash };
}

function parsePortal(data: unknown) {
  const rows = typeof data === 'object' && data !== null ? Object.values(data) : [];
  const parsed = rows.map(parseRow);
  const byId = new Map<string, Entry>();
  // Sorted so that two portal ids sharing a document id always resolve the same way.
  const usable = parsed
    .filter((e) => e !== null)
    .sort((a, b) => (a.portalId < b.portalId ? -1 : 1));
  for (const e of usable) if (!byId.has(e.id)) byId.set(e.id, e);
  return { entries: [...byId.values()], unusable: rows.length - byId.size };
}

/** The app has taken this record over, or it was never the portal's. */
const isOurs = (r: FobRequest) => r.appManaged || r.source !== 'portal';

interface Person {
  email: string;
  phone: string;
}

const samePerson = (a: Person, b: Person) =>
  a.email && b.email ? a.email === b.email : a.phone !== '' && a.phone === b.phone;

/** A record with a claim on one fob number. */
interface Claim extends Person {
  id: string;
  status: FobStatus;
  name: string;
  uid: string | null;
  number: string | null;
  issuedAt: number | null;
  updatedAt: number;
  rankedAt: number;
}

const byStrength = (a: Claim, b: Claim) =>
  RANK[b.status]! - RANK[a.status]! || b.rankedAt - a.rankedAt || (a.id < b.id ? -1 : 1);

function toRequest(e: Entry, stored: FobRequest | null, now: number): FobRequest {
  const createdAt = e.submittedAt || e.lastUpdated || (stored?.createdAt ?? now);
  return {
    id: e.id,
    uid: stored?.uid ?? null,
    kind: 'permanent',
    status: e.status,
    name: e.name,
    email: e.email,
    phone: e.phone,
    reason: null,
    note: e.note,
    visitStart: null,
    visitEnd: null,
    partySize: null,
    purpose: null,
    message: e.message,
    fobKey: null,
    // Overwritten below for a record whose number can be read.
    numberMissing: !e.key && (RANK[e.status] ?? 0) >= 2,
    isTest: /^test/i.test(e.portalId),
    source: 'portal',
    portalId: e.portalId,
    appManaged: false,
    createdAt,
    updatedAt: e.lastUpdated || createdAt,
  };
}

interface Group {
  changed: Entry[];
  keys: string[];
}

/**
 * Applies the changed records and settles every fob number they touch, all at once. Returns how many
 * changed records were written.
 */
async function applyGroup(
  tx: FobTx,
  { changed, keys }: Group,
  all: Map<string, Entry>,
  claimants: Map<string, Entry[]>,
  now: number,
): Promise<number> {
  const stored = new Map<string, FobRequest | null>();
  const load = async (ids: string[]) => {
    for (const id of ids) if (!stored.has(id)) stored.set(id, await tx.request(id));
  };

  // Reads.
  await load(changed.map((e) => e.id));
  const fobs = new Map<string, Fob | null>();
  for (const key of keys) {
    const fob = await tx.fob(key);
    fobs.set(key, fob);
    await load((claimants.get(key) ?? []).map((e) => e.id));
    if (fob) await load([fob.requestId, ...fob.otherRequestIds]);
  }

  // The new version of every record the portal may still write.
  const isChanged = new Set(changed.map((e) => e.id));
  const next = new Map<string, FobRequest>();
  for (const e of changed) {
    const old = stored.get(e.id) ?? null;
    if (old && (isOurs(old) || old.portalId !== e.portalId)) continue;
    next.set(e.id, toRequest(e, old, now));
  }
  const settle = (id: string, fobKey: string | null) => {
    const current = next.get(id) ?? stored.get(id)!;
    const numberMissing = fobKey === null && (RANK[current.status as FobStatus] ?? 0) >= 2;
    if (current.fobKey === fobKey && current.numberMissing === numberMissing) return;
    next.set(id, { ...current, fobKey, numberMissing });
  };

  const fobWrites: (() => void)[] = [];
  for (const key of keys) {
    const fob = fobs.get(key)!;
    const claims: Claim[] = [];
    for (const e of claimants.get(key) ?? []) {
      const old = stored.get(e.id);
      // An unchanged record with no document was removed on purpose; do not bring it back.
      if (old ? isOurs(old) || old.portalId !== e.portalId : !isChanged.has(e.id)) continue;
      claims.push({
        id: e.id,
        status: e.status as FobStatus,
        name: e.name,
        email: e.email,
        phone: e.phone,
        uid: old?.uid ?? null,
        number: e.number,
        issuedAt: e.issuedAt || null,
        updatedAt: (next.get(e.id) ?? old!).updatedAt,
        rankedAt: e.lastUpdated || e.submittedAt,
      });
    }
    // Records that have left the portal keep their claim: the import never removes anything.
    const linked = fob ? [fob.requestId, ...fob.otherRequestIds] : [];
    for (const id of linked) {
      const r = stored.get(id);
      if (!r || isOurs(r) || all.has(id) || r.fobKey !== key || !holdsFob(r.status)) continue;
      claims.push({
        id,
        status: r.status,
        name: r.name,
        email: r.email,
        phone: r.phone,
        uid: r.uid,
        number: fob!.number,
        issuedAt: fob!.issuedAt,
        updatedAt: r.updatedAt,
        rankedAt: r.updatedAt,
      });
    }
    claims.sort(byStrength);

    // Links that are not the portal's to remove.
    const kept = (fob?.otherRequestIds ?? []).filter((id) => {
      const r = stored.get(id);
      return !r || isOurs(r);
    });
    const holder = fob ? stored.get(fob.requestId) : null;
    const locked = fob !== null && (!holder || isOurs(holder));
    const winner = claims[0];
    const owner: Person | undefined = locked
      ? { email: fob.holderEmail, phone: fob.holderPhone }
      : winner;

    const joined: string[] = [];
    for (const claim of claims) {
      const same = claim === owner || samePerson(owner!, claim);
      if (same) joined.push(claim.id);
      settle(claim.id, same ? key : null);
    }
    const others = (mainId: string) =>
      [...new Set([...kept, ...joined])].filter((id) => id !== mainId).sort();

    let after: Fob | null = null;
    if (locked) {
      const otherRequestIds = others(fob.requestId);
      const same = otherRequestIds.join() === [...fob.otherRequestIds].sort().join();
      after = same ? fob : { ...fob, otherRequestIds };
    } else if (winner) {
      const unchanged = fob?.requestId === winner.id && fob.status === winner.status;
      const shut = winner.status === 'lost' || winner.status === 'revoked';
      after = {
        number: winner.number!,
        status: winner.status,
        uid: winner.uid,
        holderName: winner.name,
        holderEmail: winner.email,
        holderPhone: winner.phone,
        requestId: winner.id,
        otherRequestIds: others(winner.id),
        issuedAt: winner.issuedAt,
        expiresAt: null,
        doorUpdate:
          unchanged && fob.doorUpdate.state === 'done'
            ? fob.doorUpdate
            : { state: shut ? 'needed' : 'none', by: null, at: null },
        updatedAt: winner.updatedAt,
      };
    }
    if (!after) {
      if (fob) fobWrites.push(() => tx.deleteFob(key));
    } else if (after !== fob) {
      const doc = after;
      fobWrites.push(() => tx.putFob(key, doc));
    }
  }

  // Writes.
  let written = 0;
  for (const [id, r] of next) {
    tx.putRequest(r);
    if (!isChanged.has(id)) continue;
    written++;
    const old = stored.get(id);
    if (old && old.status === r.status) continue;
    const e = all.get(id)!;
    tx.addEvent({
      requestId: id,
      fobKey: r.fobKey,
      type: 'imported',
      actorUid: null,
      actorName: 'Portal',
      note: old ? `Portal status: ${e.statusText}` : e.adminNotes,
      at: now,
    });
  }
  fobWrites.forEach((write) => write());
  return written;
}

const chunks = <T>(list: T[]) =>
  Array.from({ length: Math.ceil(list.length / CHUNK) }, (_, i) =>
    list.slice(i * CHUNK, (i + 1) * CHUNK),
  );

/**
 * One group per set of fob numbers that must change together (a corrected number ties the old one to
 * the new one), then the records that touch no number in chunks.
 */
function groupByNumber(changed: Entry[], oldKeys: Map<string, string>): Group[] {
  const parent = new Map<string, string>();
  const root = (k: string): string => {
    const up = parent.get(k);
    if (up === undefined) parent.set(k, k);
    return up === undefined || up === k ? k : root(up);
  };
  const keysOf = (e: Entry) => [e.key, oldKeys.get(e.id)].filter((k) => typeof k === 'string');
  for (const e of changed) {
    const [first, ...rest] = keysOf(e);
    if (first) for (const k of rest) parent.set(root(k), root(first));
    if (first) root(first);
  }

  const groups = new Map<string, Group>();
  const groupOf = (k: string) => {
    const r = root(k);
    const g = groups.get(r) ?? { changed: [], keys: [] };
    groups.set(r, g);
    return g;
  };
  for (const k of [...parent.keys()]) groupOf(k).keys.push(k);
  const loose: Entry[] = [];
  for (const e of changed) {
    const [key] = keysOf(e);
    if (key) groupOf(key).changed.push(e);
    else loose.push(e);
  }
  return [...groups.values(), ...chunks(loose).map((c) => ({ changed: c, keys: [] }))];
}

export async function importPortalFobs(deps: {
  store: FobStore;
  readPortal: () => Promise<unknown>;
  now: () => number;
  maxAgeMs: number;
}): Promise<{ status: 'throttled' } | { status: 'done'; written: number; skipped: number }> {
  const { store } = deps;
  const now = deps.now();
  const seen = await store.run(async (tx) => {
    const state = await tx.state<ImportState>(STATE);
    if (state && now - state.startedAt < deps.maxAgeMs) return null;
    const hashes = state?.hashes ?? {};
    tx.putState(STATE, { startedAt: now, hashes });
    return hashes;
  });
  if (!seen) return { status: 'throttled' };

  const data = await deps.readPortal().catch(async (e: unknown) => {
    // Nothing came in, so the next manager may try again in a minute.
    const startedAt = now - IMPORT_AGE.manager + MINUTE;
    await store.run(async (tx) => {
      const hashes = (await tx.state<ImportState>(STATE))?.hashes ?? {};
      tx.putState(STATE, { startedAt, hashes });
    });
    throw e;
  });
  const { entries, unusable } = parsePortal(data);
  const changed = entries.filter(
    (e) => !Object.hasOwn(seen, e.portalId) || seen[e.portalId] !== e.hash,
  );
  const all = new Map(entries.map((e) => [e.id, e]));
  const claimants = new Map<string, Entry[]>();
  for (const e of entries) {
    if (e.key) claimants.set(e.key, [...(claimants.get(e.key) ?? []), e]);
  }

  // Where each changed record is now, so that a number it leaves is settled along with its new one.
  const oldKeys = new Map<string, string>();
  for (const chunk of chunks(changed)) {
    await store.run(async (tx) => {
      for (const e of chunk) {
        const r = await tx.request(e.id);
        if (r?.fobKey && !isOurs(r)) oldKeys.set(e.id, r.fobKey);
      }
    });
  }

  let written = 0;
  let skipped = unusable;
  const handled: [string, string][] = [];
  for (const group of groupByNumber(changed, oldKeys)) {
    try {
      const count = await store.run((tx) => applyGroup(tx, group, all, claimants, now));
      written += count;
      // Records the app owns are not written, but there is nothing to retry.
      skipped += group.changed.length - count;
      handled.push(...group.changed.map((e): [string, string] => [e.portalId, e.hash]));
    } catch {
      // Left out of the hashes, so the next import tries these again.
      skipped += group.changed.length;
    }
  }

  if (handled.length > 0) {
    await store.run(async (tx) => {
      const state = await tx.state<ImportState>(STATE);
      tx.putState(STATE, {
        startedAt: state?.startedAt ?? now,
        hashes: { ...state?.hashes, ...Object.fromEntries(handled) },
      });
    });
  }
  return { status: 'done', written, skipped };
}
