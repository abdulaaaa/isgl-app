// What a signed-in member or visitor may do. The caller's identity comes only from
// the verified token; replies are built field by field, never from stored documents.
import {
  canTransition,
  displayStatus,
  isExpired,
  localDate,
  MAX_SAME_DAY_VISITS,
  normaliseEmail,
  SAME_DAY_WINDOW_DAYS,
  type Fob,
  type FobEventType,
  type FobRequest,
  type MemberAction,
  type RequestKind,
  type RequestReason,
  type RequestStatus,
} from '../../../shared/fobs';
import type {
  DeleteAccountReply,
  HomeReply,
  MemberReply,
  MemberRequest,
  RequestReply,
  RequestVisitReply,
  ViewPinReply,
} from '../../../shared/fobReplies';
import {
  changeFobStatus,
  changeRequest,
  closeRepeats,
  moveRepeats,
  repeatsOf,
  scrubFob,
  scrubRequest,
} from './changes';
import { currentPin } from './doorPin';
import { findManager, type PortalAccess } from './roles';
import { FobError, personKey, type FobStore, type FobTx } from './store';

/** From the verified token only. */
export type Member = {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  /**
   * Signed in with an emailed code. They have visits of their own, but nothing that belongs to the
   * Google account with the same address: no old records, fobs or manager's access.
   */
  visitor: boolean;
};

export type MemberDeps = {
  store: FobStore;
  now: () => number;
  readPinDirectory: () => Promise<unknown>;
  /** Any record there, of whatever role, means this account is also a portal sign-in. */
  portalAccess: PortalAccess;
  /** Removes them from everything they sent through the service forms. */
  forgetServices: (me: { uid: string; email: string; emailVerified: boolean }) => Promise<void>;
  deleteAuthUser: (uid: string) => Promise<void>;
};

type Action<A extends MemberAction['action']> = Extract<MemberAction, { action: A }>;
/** A caller who passed the email check; `email` is normalised. */
type Caller = Omit<Member, 'emailVerified'>;

const DAY = 86_400_000;
const MAX_DAYS_AHEAD = 60;
/** Key fobs stay with the account that asked for them, for years. */
const GOOGLE_ONLY: readonly MemberAction['action'][] = [
  'requestFob',
  'confirmPickup',
  'reportLost',
];
const OPEN: readonly RequestStatus[] = ['pending', 'ready', 'approved'];

const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);

/** The first instant after `date` on the masjid's calendar. */
function endOfLocalDay(date: string): number {
  let low = Date.parse(`${date}T00:00:00Z`);
  let high = low + 2 * DAY;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (localDate(new Date(middle)) > date) high = middle;
    else low = middle;
  }
  return high;
}

/** Records with this email that no account holds. A deleted account's are never anyone's again. */
async function unlinked(tx: FobTx, { email, visitor }: Caller): Promise<FobRequest[]> {
  if (visitor) return [];
  const found = await tx.requestsByEmail(email);
  return found.filter((r) => r.uid === null && !r.accountDeleted);
}

/** The caller's requests, including old records that are not linked yet. */
async function allMine(tx: FobTx, me: Caller): Promise<FobRequest[]> {
  const own = await tx.requestsByUid(me.uid);
  return [...own, ...(await unlinked(tx, me)).filter((r) => !r.isTest)];
}

/** Someone else's request is indistinguishable from a missing one. */
async function ownRequest(tx: FobTx, me: Caller, id: string): Promise<FobRequest> {
  const r = await tx.request(id);
  if (!r || r.uid !== me.uid) throw new FobError('not-found');
  return r;
}

/** The fob document, only while it still belongs to this request. */
async function fobOf(tx: FobTx, r: FobRequest): Promise<{ key: string; fob: Fob } | null> {
  if (!r.fobKey) return null;
  const fob = await tx.fob(r.fobKey);
  return fob && fob.requestId === r.id ? { key: r.fobKey, fob } : null;
}

/**
 * A second portal record of a fob the person already has under another request. It says nothing new,
 * so members never see it and it never counts as a fob of its own.
 */
const isRepeat = (r: FobRequest, held: unknown) => r.status === 'active' && !!r.fobKey && !held;

function view(r: FobRequest, fob: Fob | null, now: number): MemberRequest {
  return {
    id: r.id,
    kind: r.kind,
    status: displayStatus(
      { status: r.status, visitEnd: r.visitEnd, expiresAt: fob?.expiresAt },
      new Date(now),
    ),
    reason: r.reason,
    note: r.note,
    visitStart: r.visitStart,
    visitEnd: r.visitEnd,
    partySize: r.partySize,
    purpose: r.purpose,
    message: r.message,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    fob: fob && { number: fob.number, issuedAt: fob.issuedAt, expiresAt: fob.expiresAt },
    numberMissing: r.numberMissing,
  };
}

function record(
  tx: FobTx,
  type: FobEventType,
  r: FobRequest,
  now: number,
  actor: { uid: string | null; name: string },
) {
  tx.addEvent({
    requestId: r.id,
    fobKey: r.fobKey,
    type,
    actorUid: actor.uid,
    actorName: actor.name,
    note: null,
    at: now,
  });
}

// Events carry no names or contact details, so they can outlive an account.
const byMember = (me: Caller) => ({ uid: me.uid, name: 'Member' });

function newRequest(
  me: Caller,
  id: string,
  now: number,
  fields: Pick<FobRequest, 'kind' | 'status' | 'name' | 'phone'> & Partial<FobRequest>,
): FobRequest {
  return {
    id,
    uid: me.uid,
    email: me.email,
    reason: null,
    note: '',
    visitStart: null,
    visitEnd: null,
    partySize: null,
    purpose: null,
    message: null,
    fobKey: null,
    numberMissing: false,
    isTest: false,
    source: 'app',
    portalId: null,
    appManaged: true,
    createdAt: now,
    updatedAt: now,
    ...fields,
  };
}

/** Whether today's PIN is this visit's to see, leaving blocks aside. */
function pinRefusal(r: FobRequest, now: number) {
  if (r.kind !== 'visit') return 'wrong-status';
  if (r.status === 'pending') return 'needs-approval';
  if (r.status !== 'approved' || isExpired(r.visitEnd, new Date(now))) return 'wrong-status';
  const today = localDate(new Date(now));
  if (!r.visitStart || !r.visitEnd || today < r.visitStart || today > r.visitEnd)
    return 'not-today';
  return null;
}

async function home(deps: MemberDeps, me: Caller): Promise<HomeReply> {
  return deps.store.run(async (tx) => {
    const caller = { uid: me.uid, email: me.email, emailVerified: true };
    const manager = await findManager(tx, deps.portalAccess, caller);
    const areas = manager?.areas ?? [];
    const now = deps.now();
    const own = await tx.requestsByUid(me.uid);
    const old = (await unlinked(tx, me)).filter((r) => !r.isTest);
    const linked = old.map((r) => ({ ...r, uid: me.uid }));
    const requests = [...own, ...linked].sort((a, b) => b.createdAt - a.createdAt);
    const fobs = new Map<string, { key: string; fob: Fob }>();
    for (const r of requests) {
      const held = await fobOf(tx, r);
      if (held) fobs.set(r.id, held);
    }
    const blocked = (await tx.block(personKey(me.email))) !== null;

    // Linking is not a change to the record, so appManaged and updatedAt stay as they are.
    for (const r of linked) {
      tx.putRequest(r);
      const held = fobs.get(r.id);
      if (held && held.fob.uid === null) tx.putFob(held.key, { ...held.fob, uid: me.uid });
      record(tx, 'linked', r, now, byMember(me));
    }

    const latest = (field: 'name' | 'phone') => requests.find((r) => r[field])?.[field];
    return {
      requests: requests
        .filter((r) => !isRepeat(r, fobs.get(r.id)))
        .map((r) => view(r, fobs.get(r.id)?.fob ?? null, now)),
      isManager: areas.includes('fobs'),
      managerAreas: areas,
      isLead: manager?.role === 'lead',
      visitorEmail: me.visitor ? me.email : null,
      profile: {
        name: latest('name') ?? me.name,
        phone: latest('phone') ?? '',
        gender: requests.find((r) => r.gender)?.gender ?? null,
      },
      canViewPinToday: blocked ? null : (requests.find((r) => !pinRefusal(r, now))?.id ?? null),
    };
  });
}

function requestFob(
  deps: MemberDeps,
  me: Caller,
  action: Action<'requestFob'>,
): Promise<RequestReply> {
  const id = deps.store.newId();
  return deps.store.run(async (tx) => {
    const now = deps.now();
    const permanent = (await allMine(tx, me)).filter((r) => r.kind === 'permanent');
    if (permanent.some((r) => r.status === 'pending' || r.status === 'ready')) {
      throw new FobError('already-open');
    }
    const active: { r: FobRequest; held: { key: string; fob: Fob } | null; expired: boolean }[] =
      [];
    for (const r of permanent.filter((p) => p.status === 'active')) {
      const held = await fobOf(tx, r);
      if (isRepeat(r, held)) continue;
      active.push({ r, held, expired: isExpired(held?.fob.expiresAt, new Date(now)) });
    }
    if (action.reason === 'new' && active.some((a) => !a.expired)) {
      throw new FobError('already-open');
    }

    // Only one fob is being replaced: the newest one still in date.
    const [lost] =
      action.reason === 'lost'
        ? active.sort(
            (a, b) => Number(a.expired) - Number(b.expired) || b.r.createdAt - a.r.createdAt,
          )
        : [];
    const repeats = await repeatsOf(tx, lost?.held?.fob);

    const created = newRequest(me, id, now, {
      kind: 'permanent',
      status: 'pending',
      reason: action.reason,
      name: action.name,
      phone: action.phone,
      gender: action.gender,
      note: action.note ?? '',
    });
    tx.putRequest(created);
    record(tx, 'created', created, now, byMember(me));

    if (lost) {
      tx.putRequest(changeRequest(lost.r, { status: 'lost' }, now));
      if (lost.held) {
        tx.putFob(lost.held.key, changeFobStatus(lost.held.fob, 'lost', lost.r, now));
      }
      moveRepeats(tx, repeats, 'lost', now);
      record(tx, 'lost', lost.r, now, byMember(me));
    }
    return { request: view(created, null, now) };
  });
}

function requestVisit(
  deps: MemberDeps,
  me: Caller,
  action: Action<'requestVisit'>,
): Promise<RequestVisitReply> {
  const id = deps.store.newId();
  const { visitStart, visitEnd } = action;
  return deps.store.run(async (tx) => {
    const now = deps.now();
    const today = localDate(new Date(now));
    if (visitStart < today || visitStart > addDays(today, MAX_DAYS_AHEAD)) {
      throw new FobError('not-today');
    }
    if (await tx.block(personKey(me.email))) throw new FobError('blocked');

    // Dates of visits approved without a manager. Kept apart from the requests, which are cleared when
    // an account is deleted.
    const allowanceKey = `visits-${personKey(me.email)}`;
    const allowance = await tx.state<{ dates: string[] }>(allowanceKey);
    const visits = (await allMine(tx, me)).filter((r) => r.kind === 'visit');
    const clashes = (r: FobRequest) =>
      r.status === 'pending' ||
      (r.status === 'approved' &&
        !isExpired(r.visitEnd, new Date(now)) &&
        r.visitStart! <= visitEnd &&
        visitStart <= r.visitEnd!);
    if (visits.some(clashes)) throw new FobError('already-open');

    const sameDay = visitStart === today && visitEnd === today;
    const windowStart = addDays(today, 1 - SAME_DAY_WINDOW_DAYS);
    const recent = (allowance?.dates ?? []).filter((d) => d >= windowStart);
    const approved = sameDay && recent.length < MAX_SAME_DAY_VISITS;

    const created = newRequest(me, id, now, {
      kind: 'visit',
      status: approved ? 'approved' : 'pending',
      name: action.name,
      phone: action.phone,
      visitStart,
      visitEnd,
      partySize: action.partySize,
      purpose: action.purpose,
    });
    tx.putRequest(created);
    record(tx, 'created', created, now, byMember(me));
    if (approved) {
      tx.putState(allowanceKey, { dates: [...recent, today] });
      record(tx, 'approved', created, now, { uid: null, name: 'Automatic' });
    }
    return { request: view(created, null, now), needsApproval: !approved };
  });
}

function cancelRequest(deps: MemberDeps, me: Caller, requestId: string): Promise<RequestReply> {
  return deps.store.run(async (tx) => {
    const now = deps.now();
    const r = await ownRequest(tx, me, requestId);
    if (!canTransition(r.kind, r.status, 'cancelled')) throw new FobError('wrong-status');
    const held = await fobOf(tx, r);
    const release = held?.fob.status === 'ready';
    const repeats = release ? await repeatsOf(tx, held.fob) : [];
    const next = changeRequest(
      r,
      { status: 'cancelled', ...(release ? { fobKey: null } : {}) },
      now,
    );
    tx.putRequest(next);
    if (release) tx.deleteFob(held.key);
    closeRepeats(tx, repeats, now);
    record(tx, 'cancelled', r, now, byMember(me));
    return { request: view(next, release ? null : (held?.fob ?? null), now) };
  });
}

/** Moves the caller's permanent request and its fob together. */
function moveFob(
  deps: MemberDeps,
  me: Caller,
  requestId: string,
  from: readonly RequestStatus[],
  to: 'active' | 'lost',
  event: 'pickedUp' | 'lost',
): Promise<RequestReply> {
  return deps.store.run(async (tx) => {
    const now = deps.now();
    const r = await ownRequest(tx, me, requestId);
    if (r.kind !== 'permanent' || !from.includes(r.status)) throw new FobError('wrong-status');
    const held = await fobOf(tx, r);
    const repeats = await repeatsOf(tx, held?.fob);
    const next = changeRequest(r, { status: to }, now);
    const fob = held && changeFobStatus(held.fob, to, r, now);
    tx.putRequest(next);
    if (held && fob) tx.putFob(held.key, fob);
    moveRepeats(tx, repeats, to, now);
    record(tx, event, r, now, byMember(me));
    return { request: view(next, fob, now) };
  });
}

/** The PIN goes into the reply and nowhere else: not a document, event, error or log. */
async function viewPin(deps: MemberDeps, me: Caller, requestId: string): Promise<ViewPinReply> {
  const check = async (tx: FobTx) => {
    const r = await ownRequest(tx, me, requestId);
    const refusal = pinRefusal(r, deps.now());
    if (refusal) throw new FobError(refusal);
    if (await tx.block(personKey(me.email))) throw new FobError('blocked');
    return r;
  };
  // Refused callers never cause the PIN to be read.
  await deps.store.run(check);
  let directory: unknown;
  try {
    directory = await deps.readPinDirectory();
  } catch {
    // The cause may quote what was read, so it is dropped.
    throw new FobError('no-pin-now');
  }
  return deps.store.run(async (tx) => {
    const r = await check(tx);
    const now = deps.now();
    const result = currentPin(directory, now);
    if (result.kind !== 'pin') throw new FobError('no-pin-now');
    record(tx, 'pinViewed', r, now, byMember(me));
    return { pin: result.pin, validUntil: Math.min(result.end, endOfLocalDay(r.visitEnd!)) };
  });
}

async function deleteAccount(deps: MemberDeps, me: Caller): Promise<DeleteAccountReply> {
  if ((await deps.portalAccess(me.uid)) != null) throw new FobError('manager-account');
  await deps.store.run(async (tx) => {
    const listed = me.visitor ? null : await tx.manager(personKey(me.email));
    if (listed?.active) throw new FobError('manager-account');
    const now = deps.now();
    // Both lists are empty of anything already dealt with, so a retry writes nothing.
    const mine = [...(await tx.requestsByUid(me.uid)), ...(await unlinked(tx, me))];
    const rows: { r: FobRequest; held: { key: string; fob: Fob } | null }[] = [];
    for (const r of mine) rows.push({ r, held: await fobOf(tx, r) });

    // A former manager's name and email go too. The block, if any, stays.
    if (listed) tx.deleteManager(personKey(me.email));
    for (const { r, held } of rows) {
      if (r.status === 'active') {
        tx.putRequest(changeRequest(r, { accountDeleted: true, uid: null }, now));
        if (held) tx.putFob(held.key, { ...held.fob, uid: null, updatedAt: now });
      } else {
        const open = OPEN.includes(r.status);
        const release = open && held?.fob.status === 'ready';
        const patch: Partial<FobRequest> = {
          ...(open ? { status: 'cancelled' } : {}),
          ...(release ? { fobKey: null } : {}),
        };
        tx.putRequest(scrubRequest(changeRequest(r, patch, now)));
        if (held && release) tx.deleteFob(held.key);
        else if (held) tx.putFob(held.key, { ...scrubFob(held.fob), updatedAt: now });
      }
      record(tx, 'deletedMember', r, now, { uid: null, name: 'Deleted member' });
    }
  });
  // Unverified means that only this sign-in's own requests are cleared, not all with this address.
  await deps.forgetServices({ uid: me.uid, email: me.email, emailVerified: !me.visitor });
  // Last, so a failure here leaves the caller signed in and able to try again.
  await deps.deleteAuthUser(me.uid);
  return { deleted: true };
}

export async function handleMember(
  deps: MemberDeps,
  member: Member,
  action: MemberAction,
): Promise<MemberReply> {
  const email = normaliseEmail(member.email);
  if (!member.emailVerified || !email) throw new FobError('unverified-email');
  const { uid, name, visitor } = member;
  const me: Caller = { uid, email, name, visitor };
  if (visitor && GOOGLE_ONLY.includes(action.action)) throw new FobError('google-needed');
  switch (action.action) {
    case 'home':
      return home(deps, me);
    case 'requestFob':
      return requestFob(deps, me, action);
    case 'requestVisit':
      return requestVisit(deps, me, action);
    case 'cancelRequest':
      return cancelRequest(deps, me, action.requestId);
    case 'confirmPickup':
      return moveFob(deps, me, action.requestId, ['ready'], 'active', 'pickedUp');
    case 'reportLost':
      return moveFob(deps, me, action.requestId, ['active', 'ready'], 'lost', 'lost');
    case 'viewPin':
      return viewPin(deps, me, action.requestId);
    case 'deleteAccount':
      return deleteAccount(deps, me);
  }
}
