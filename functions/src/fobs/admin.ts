import {
  canTransition,
  displayStatus,
  isExpired,
  localDate,
  needsDoorUpdate,
  normaliseEmail,
  normaliseFobNumber,
  type AdminAction,
  type Fob,
  type FobEvent,
  type FobEventType,
  type FobRequest,
  type FobStatus,
  type RequestKind,
  type RequestStatus,
} from '../../../shared/fobs';
import type {
  AdminReply,
  AdminRow,
  DetailReply,
  FobsReply,
  OverviewReply,
  RequestsReply,
  VisitorsReply,
} from '../../../shared/fobReplies';
import { changeFobStatus, changeRequest, closeRepeats, moveRepeats, repeatsOf } from './changes';
import type { EmailedChange } from './email';
import { changeManager, listManagers } from './managers';
import { requireManager, type FobManager, type ManagerCaller, type PortalAccess } from './roles';
import { FobError, personKey, type FobStore, type FobTx } from './store';

export type AdminDeps = {
  store: FobStore;
  now: () => number;
  portalAccess: PortalAccess;
  /** The whole of managerAccess, by uid. */
  allPortalAccess: () => Promise<unknown>;
  /** Verified accounts only. */
  uidForEmail: (email: string) => Promise<string | null>;
  notify: (r: FobRequest, change: EmailedChange) => Promise<boolean>;
};

type Action<A extends AdminAction['action']> = Extract<AdminAction, { action: A }>;

/** An action on one existing request. */
type Change = Exclude<
  AdminAction,
  {
    action:
      | 'overview'
      | 'list'
      | 'detail'
      | 'createForPerson'
      | 'managers'
      | 'saveManager'
      | 'removeManager';
  }
>;

/** What a committed change still owes: at most one email. */
type Done = { request: FobRequest; email?: EmailedChange };

function ensure(ok: boolean, code: ConstructorParameters<typeof FobError>[0]): asserts ok {
  if (!ok) throw new FobError(code);
}

async function load(tx: FobTx, id: string): Promise<FobRequest> {
  const r = await tx.request(id);
  ensure(r !== null, 'not-found');
  return r;
}

/** Whether this fob document is still the request's: a returned number may have a new holder. */
const belongs = (f: Fob, r: FobRequest) => f.requestId === r.id || f.otherRequestIds.includes(r.id);

async function fobOf(tx: FobTx, r: FobRequest): Promise<{ key: string; fob: Fob } | null> {
  if (!r.fobKey) return null;
  const fob = await tx.fob(r.fobKey);
  return fob && belongs(fob, r) ? { key: r.fobKey, fob } : null;
}

/** A repeat portal record of a fob stands for the request that holds it, so both act as one. */
async function loadMain(tx: FobTx, id: string): Promise<FobRequest> {
  const r = await load(tx, id);
  const held = await fobOf(tx, r);
  return held && held.fob.requestId !== r.id ? load(tx, held.fob.requestId) : r;
}

const ADD_BACK = 'It had been removed from the door system, so add it back there.';

/** A change to a fob that leaves its status, issue date and door update as they were. */
function touchFob(f: Fob, r: FobRequest, patch: Partial<Fob>, now: number): Fob {
  return {
    ...changeFobStatus(f, f.status, r, now),
    issuedAt: f.issuedAt,
    doorUpdate: f.doorUpdate,
    ...patch,
  };
}

/** The key for a typed number, when that fob may be given out. */
async function freeKey(tx: FobTx, raw: string | undefined): Promise<string> {
  const key = normaliseFobNumber(raw ?? '');
  ensure(key !== null, 'bad-number');
  const f = await tx.fob(key);
  // A lost or revoked fob may still open the door. Lost ones are never given to someone else.
  ensure(
    !f || f.status === 'returned' || (f.status === 'revoked' && f.doorUpdate.state === 'done'),
    'fob-held',
  );
  return key;
}

function notPast(date: string | null | undefined, now: number) {
  ensure(!date || !isExpired(date, new Date(now)), 'wrong-status');
}

/** `typed` is kept as printed on the fob, zeros included; the document's key has none. */
function newFob(typed: string, r: FobRequest, patch: Partial<Fob>, now: number): Fob {
  return {
    number: typed.trim(),
    status: 'ready',
    uid: r.uid,
    holderName: r.name,
    holderEmail: r.email,
    holderPhone: r.phone,
    requestId: r.id,
    otherRequestIds: [],
    issuedAt: null,
    expiresAt: null,
    doorUpdate: { state: 'none', by: null, at: null },
    updatedAt: now,
    ...patch,
  };
}

function addEvent(
  tx: FobTx,
  by: FobManager,
  r: FobRequest,
  type: FobEventType,
  now: number,
  note: string | null = null,
) {
  tx.addEvent({
    requestId: r.id,
    fobKey: r.fobKey,
    type,
    actorUid: by.uid,
    actorName: by.name,
    note,
    at: now,
  });
}

/** One change to one request. Every read comes before the first write. */
async function apply(
  deps: AdminDeps,
  tx: FobTx,
  by: FobManager,
  action: Change,
  linkUid: string | null,
): Promise<Done> {
  const now = deps.now();
  const r = await loadMain(tx, action.requestId);
  const allow = (to: RequestStatus) => ensure(canTransition(r.kind, r.status, to), 'wrong-status');
  const save = (patch: Partial<FobRequest>) => {
    const next = changeRequest(r, patch, now);
    tx.putRequest(next);
    return next;
  };
  const log = (type: FobEventType, note?: string | null, about: FobRequest = r) =>
    addEvent(tx, by, about, type, now, note);

  switch (action.action) {
    case 'approve': {
      const message = action.message || null;
      if (r.kind === 'visit') {
        allow('approved');
        ensure(r.visitEnd !== null, 'wrong-status');
        notPast(r.visitEnd, now);
        const next = save({ status: 'approved', message });
        log('approved');
        return { request: next, email: 'approved' };
      }
      allow('ready');
      const key = await freeKey(tx, action.fobNumber);
      notPast(action.expiresAt, now);
      const next = save({ status: 'ready', fobKey: key, numberMissing: false, message });
      tx.putFob(
        key,
        newFob(action.fobNumber ?? key, next, { expiresAt: action.expiresAt ?? null }, now),
      );
      log('approved', null, next);
      return { request: next, email: 'ready' };
    }
    case 'reject': {
      allow('rejected');
      const next = save({ status: 'rejected', message: action.message });
      log('rejected', action.message);
      return { request: next, email: 'rejected' };
    }
    case 'handOver': {
      // The table also lets pending go straight to active; this action does not.
      ensure(r.kind === 'permanent' && r.status === 'ready', 'wrong-status');
      const held = await fobOf(tx, r);
      const repeats = await repeatsOf(tx, held?.fob);
      const next = save({ status: 'active' });
      if (held) tx.putFob(held.key, changeFobStatus(held.fob, 'active', r, now));
      moveRepeats(tx, repeats, 'active', now);
      log('handedOver');
      return { request: next };
    }
    case 'undoAssign': {
      allow('pending');
      const held = await fobOf(tx, r);
      const repeats = await repeatsOf(tx, held?.fob);
      const next = save({ status: 'pending', fobKey: null, message: null });
      closeRepeats(tx, repeats, now);
      if (held?.fob.requestId === r.id) tx.deleteFob(held.key);
      log('unassigned');
      return { request: next };
    }
    case 'setFobNumber': {
      const { status } = r;
      ensure(
        r.kind === 'permanent' && (status === 'ready' || status === 'active' || status === 'lost'),
        'wrong-status',
      );
      const typed = normaliseFobNumber(action.fobNumber);
      ensure(typed === null || typed !== r.fobKey, 'wrong-status');
      const held = await fobOf(tx, r);
      const key = await freeKey(tx, action.fobNumber);
      const repeats = await repeatsOf(tx, held?.fob);
      const next = save({ fobKey: key, numberMissing: false });
      for (const other of repeats) tx.putRequest(changeRequest(other, { fobKey: key }, now));
      const old = held?.fob;
      tx.putFob(
        key,
        newFob(
          action.fobNumber,
          next,
          {
            status,
            otherRequestIds: (old?.otherRequestIds ?? []).filter((id) => id !== r.id),
            issuedAt: old?.issuedAt ?? null,
            expiresAt: old?.expiresAt ?? null,
            // The real fob has not been confirmed off the door under this number.
            doorUpdate: { state: status === 'lost' ? 'needed' : 'none', by: null, at: null },
          },
          now,
        ),
      );
      if (held?.fob.requestId === r.id) tx.deleteFob(held.key);
      log('assigned', r.fobKey && !r.numberMissing ? 'Number changed' : 'Number added', next);
      return { request: next };
    }
    case 'changeFob': {
      const { to } = action;
      ensure(r.kind === 'permanent' && (to !== 'active' || r.status === 'lost'), 'wrong-status');
      allow(to);
      const held = await fobOf(tx, r);
      const repeats = await repeatsOf(tx, held?.fob);
      // An earlier approval message must not go out with the revocation email.
      const next = save({ status: to, ...(to === 'revoked' && { message: null }) });
      if (held) tx.putFob(held.key, changeFobStatus(held.fob, to, r, now));
      moveRepeats(tx, repeats, to, now);
      const addBack = to === 'active' && held?.fob.doorUpdate.state === 'done' ? ADD_BACK : '';
      log(
        to === 'active' ? 'found' : to,
        [action.note, addBack].filter(Boolean).join('\n') || null,
      );
      return { request: next, email: to === 'revoked' ? 'revoked' : undefined };
    }
    case 'revokeVisit': {
      ensure(r.kind === 'visit', 'wrong-status');
      allow('revoked');
      const next = save({ status: 'revoked', message: action.message || null });
      log('revoked');
      return { request: next, email: 'revoked' };
    }
    case 'setExpiry': {
      const held = await fobOf(tx, r);
      const live = (s: string) => s === 'ready' || s === 'active';
      ensure(held !== null && live(held.fob.status) && live(r.status), 'wrong-status');
      notPast(action.expiresAt, now);
      const next = save({});
      tx.putFob(
        held.key,
        touchFob(
          held.fob,
          r,
          { expiresAt: action.expiresAt, doorUpdate: { state: 'none', by: null, at: null } },
          now,
        ),
      );
      const addBack = held.fob.doorUpdate.state === 'done' ? `. ${ADD_BACK}` : '';
      log('expiryChanged', `${action.expiresAt ?? 'No end date'}${addBack}`);
      return { request: next };
    }
    case 'confirmDoorUpdate': {
      const held = await fobOf(tx, r);
      ensure(held !== null && needsDoorUpdate(held.fob, new Date(now)), 'wrong-status');
      const doorUpdate = { state: 'done' as const, by: by.name, at: now };
      tx.putFob(held.key, touchFob(held.fob, r, { doorUpdate }, now));
      log('doorUpdated');
      return { request: r };
    }
    case 'addNote':
      log('note', action.note);
      return { request: r };
    case 'linkMember': {
      ensure(r.uid === null && !r.accountDeleted, 'wrong-status');
      ensure(linkUid !== null, 'not-found');
      const held = await fobOf(tx, r);
      const next = save({ uid: linkUid, email: r.email || action.email });
      if (held) {
        const patch = { uid: linkUid, holderEmail: held.fob.holderEmail || action.email };
        tx.putFob(held.key, touchFob(held.fob, r, patch, now));
      }
      log('linked');
      return { request: next };
    }
    case 'setBlocked': {
      ensure(r.email !== '', 'not-found');
      const person = personKey(r.email);
      if (action.blocked) {
        const isManager =
          (await tx.manager(person))?.active === true ||
          (r.uid !== null && (await deps.portalAccess(r.uid)) != null);
        ensure(!isManager, 'manager-account');
      }
      if (((await tx.block(person)) !== null) === action.blocked) return { request: r };
      if (action.blocked) tx.putBlock(person, { by: by.uid, at: now });
      else tx.deleteBlock(person);
      log(action.blocked ? 'blocked' : 'unblocked', action.note || null);
      return { request: r };
    }
    default:
      // An action this code does not know is refused.
      throw new FobError('wrong-status');
  }
}

async function createForPerson(
  deps: AdminDeps,
  by: FobManager,
  action: Action<'createForPerson'>,
): Promise<string> {
  const uid = action.email ? await deps.uidForEmail(action.email) : null;
  const id = deps.store.newId();
  await deps.store.run(async (tx) => {
    const now = deps.now();
    const key = await freeKey(tx, action.fobNumber);
    notPast(action.expiresAt, now);
    const r: FobRequest = {
      id,
      uid,
      kind: 'permanent',
      status: 'active',
      name: action.name,
      email: action.email ?? '',
      phone: action.phone ?? '',
      gender: action.gender ?? null,
      reason: null,
      note: '',
      visitStart: null,
      visitEnd: null,
      partySize: null,
      purpose: null,
      message: null,
      fobKey: key,
      numberMissing: false,
      isTest: false,
      source: 'admin',
      portalId: null,
      appManaged: true,
      createdAt: now,
      updatedAt: now,
    };
    tx.putRequest(r);
    const patch = { status: 'active' as const, issuedAt: now, expiresAt: action.expiresAt ?? null };
    tx.putFob(key, newFob(action.fobNumber, r, patch, now));
    addEvent(tx, by, r, 'handedOver', now, action.note || null);
  });
  return id;
}

/** Runs after the commit: the change stands whether or not the email could be queued. */
async function sendEmail(deps: AdminDeps, by: FobManager, { request, email }: Done) {
  if (!email) return;
  const sent = await deps.notify(request, email).catch(() => false);
  if (sent) return;
  try {
    await deps.store.run(async (tx) => addEvent(tx, by, request, 'emailFailed', deps.now()));
  } catch (error) {
    console.error('could not record a failed fob email', request.id, error);
  }
}

function row(request: FobRequest, held: Fob | null | undefined, now: Date): AdminRow {
  const fob = held && belongs(held, request) ? held : null;
  return {
    request,
    fob,
    status: displayStatus({ ...request, expiresAt: fob?.expiresAt }, now),
    doorUpdate: fob !== null && needsDoorUpdate(fob, now),
  };
}

/** Pending oldest first, then ready oldest first, then the rest newest updated first. */
function inListOrder(
  a: { status: string; createdAt?: number; updatedAt: number },
  b: { status: string; createdAt?: number; updatedAt: number },
): number {
  const rank = (s: string) => (s === 'pending' ? 0 : s === 'ready' ? 1 : 2);
  const byRank = rank(a.status) - rank(b.status);
  if (byRank !== 0) return byRank;
  if (rank(a.status) === 2) return b.updatedAt - a.updatedAt;
  // Fobs have no creation time.
  return (a.createdAt ?? a.updatedAt) - (b.createdAt ?? b.updatedAt);
}

async function readAll(deps: AdminDeps) {
  const [requests, fobs] = await Promise.all([deps.store.allRequests(), deps.store.allFobs()]);
  return { requests, fobs, byKey: new Map(fobs.map((f) => [f.key, f.fob])) };
}

async function overview(deps: AdminDeps, by: FobManager): Promise<OverviewReply> {
  const now = new Date(deps.now());
  const [requests, fobs, testIds] = await Promise.all([
    deps.store.openRequests(),
    deps.store.fobsToCheck(localDate(now)),
    deps.store.testRequestIds(),
  ]);
  const real = requests.filter((r) => !r.isTest);
  const tests = new Set(testIds);
  const count = (kind: RequestKind, status: RequestStatus) =>
    real.filter((r) => r.kind === kind && r.status === status).length;
  return {
    manager: { name: by.name, role: by.role },
    counts: {
      pending: count('permanent', 'pending'),
      ready: count('permanent', 'ready'),
      doorUpdates: fobs.filter((f) => !tests.has(f.requestId) && needsDoorUpdate(f, now)).length,
      visitsPending: count('visit', 'pending'),
    },
  };
}

async function list(
  deps: AdminDeps,
  view: Action<'list'>['view'],
): Promise<RequestsReply | FobsReply | VisitorsReply> {
  const { requests, fobs, byKey } = await readAll(deps);
  const now = new Date(deps.now());
  if (view === 'fobs') {
    return {
      fobs: [...fobs]
        .sort((a, b) => inListOrder(a.fob, b.fob))
        .map(({ key, fob }) => ({
          key,
          fob,
          status: displayStatus(fob, now),
          doorUpdate: needsDoorUpdate(fob, now),
          requestId: fob.requestId,
        })),
    };
  }
  const kind: RequestKind = view === 'requests' ? 'permanent' : 'visit';
  const repeats = new Set(fobs.flatMap((f) => f.fob.otherRequestIds));
  const rows = requests
    .filter((r) => r.kind === kind && !repeats.has(r.id))
    .sort(inListOrder)
    .map((r) => row(r, r.fobKey ? byKey.get(r.fobKey) : null, now));
  return view === 'requests' ? { requests: rows } : { visitors: rows };
}

async function detail(deps: AdminDeps, requestId: string): Promise<DetailReply> {
  const found = await deps.store.run(async (tx) => {
    const r = await loadMain(tx, requestId);
    const byUid = r.uid ? await tx.requestsByUid(r.uid) : [];
    const byEmail = r.email ? await tx.requestsByEmail(r.email) : [];
    const others = new Map([...byUid, ...byEmail].map((o) => [o.id, o]));
    others.delete(r.id);
    const byKey = new Map<string, Fob>();
    for (const key of new Set([r, ...others.values()].map((x) => x.fobKey))) {
      const fob = key && (await tx.fob(key));
      if (key && fob) byKey.set(key, fob);
    }
    return {
      request: r,
      others: [...others.values()],
      byKey,
      blocked: r.email ? (await tx.block(personKey(r.email))) !== null : false,
    };
  });
  const { request, byKey } = found;
  // By account or email only: two people can share a name.
  const theirs = await deps.store.fobsHeldBy(request.uid, normaliseEmail(request.email));
  const held = request.fobKey ? byKey.get(request.fobKey) : undefined;
  const repeats = held && belongs(held, request) ? held.otherRequestIds : [];
  const histories = await Promise.all([request.id, ...repeats].map((id) => deps.store.events(id)));
  const fobFor = (r: FobRequest) => (r.fobKey ? byKey.get(r.fobKey) : null);
  const now = new Date(deps.now());
  return {
    row: row(request, fobFor(request), now),
    events: histories
      .flat()
      .reverse()
      .sort((a, b) => b.at - a.at),
    others: found.others
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((o) => ({
        id: o.id,
        kind: o.kind,
        status: row(o, fobFor(o), now).status,
        createdAt: o.createdAt,
      })),
    blocked: found.blocked,
    canLink: request.uid === null && !request.accountDeleted,
    heldFobs: theirs
      .filter(({ fob }) => fob.status === 'ready' || fob.status === 'active')
      .filter(({ fob }) => !belongs(fob, request))
      .map(({ key, fob }) => ({ key, number: fob.number })),
  };
}

export async function handleAdmin(
  deps: AdminDeps,
  caller: ManagerCaller,
  action: AdminAction,
  /** Brings in what changed in the portal. Runs only once the caller is known to be a manager. */
  freshen: () => Promise<void> = async () => {},
): Promise<AdminReply> {
  // Before anything else, reads included.
  const by = await deps.store.run((tx) => requireManager(tx, deps.portalAccess, caller, 'fobs'));

  switch (action.action) {
    case 'overview':
      await freshen();
      return overview(deps, by);
    case 'list':
      await freshen();
      return list(deps, action.view);
    case 'detail':
      return detail(deps, action.requestId);
    case 'createForPerson':
      return detail(deps, await createForPerson(deps, by, action));
    case 'managers':
      return listManagers(deps, caller);
    case 'saveManager':
    case 'removeManager':
      return changeManager(deps, caller, action);
    default: {
      const linkUid = action.action === 'linkMember' ? await deps.uidForEmail(action.email) : null;
      const done = await deps.store.run((tx) => apply(deps, tx, by, action, linkUid));
      await sendEmail(deps, by, done);
      return detail(deps, action.requestId);
    }
  }
}
