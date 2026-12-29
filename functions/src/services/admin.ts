import { normaliseEmail } from '../../../shared/fobs';
import {
  canMove,
  clashes,
  dateProblem,
  hasStarted,
  isOpen,
  isUnderway,
  KIND_AREA,
  labelOf,
  ServiceKindSchema,
  SPACES,
  SpaceStatusSchema,
  TaskStatusSchema,
  type RequestOf,
  type ServiceAdminAction,
  type ServiceKind,
  type ServiceRequest,
  type ServiceStatus,
} from '../../../shared/services';
import type {
  DayBooking,
  MonthBooking,
  ServiceAdminReplies,
  ServiceBookingsReply,
  ServiceDetailReply,
  ServiceRow,
} from '../../../shared/serviceReplies';
import { findManager, type FobManager, type ManagerCaller, type PortalAccess } from '../fobs/roles';
import { emailForRequester } from './email';
import { BadInput, scrub } from './member';
import { relist } from './listing';
import type { NotifyDeps } from './notify';
import { portalDay, type PortalData, type PortalDay } from './portalBookings';
import { ServiceError, type NewEvent, type ServiceTx } from './store';

export type AdminDeps = NotifyDeps & {
  portalAccess: PortalAccess;
  /** May be a few minutes old, unless a fresh copy is asked for. */
  readPortalBookings: (fresh?: boolean) => Promise<PortalData>;
};

type Action<A extends ServiceAdminAction['action']> = Extract<ServiceAdminAction, { action: A }>;

const KINDS = ServiceKindSchema.options;
const OPEN: ServiceStatus[] = [...TaskStatusSchema.options, ...SpaceStatusSchema.options].filter(
  isOpen,
);

const looksAfter = (m: FobManager, kind: ServiceKind) => m.areas.includes(KIND_AREA[kind]);

async function manager(
  deps: AdminDeps,
  tx: Pick<ServiceTx, 'manager'>,
  caller: ManagerCaller,
): Promise<FobManager> {
  const found = await findManager(tx, deps.portalAccess, caller);
  if (!found || !KINDS.some((kind) => looksAfter(found, kind))) {
    throw new ServiceError('not-manager');
  }
  return found;
}

/** The request, if this manager looks after its kind. Otherwise it might as well not exist. */
async function load(deps: AdminDeps, tx: ServiceTx, caller: ManagerCaller, id: string) {
  const by = await manager(deps, tx, caller);
  const r = await tx.request(id);
  if (!r || !looksAfter(by, r.kind)) throw new ServiceError('not-found');
  return { by, r };
}

const row = (r: ServiceRequest): ServiceRow => {
  const { uid: _uid, ...rest } = r;
  return rest;
};

/** The portal's bookings that day. Not being able to read them is an answer too. */
async function portalOn(deps: AdminDeps, date: string, fresh = false): Promise<PortalDay> {
  try {
    return portalDay(await deps.readPortalBookings(fresh), date);
  } catch {
    deps.warn('portal bookings could not be read');
    return { bookings: [], readable: false };
  }
}

async function sameDay(deps: AdminDeps, r: RequestOf<'space'>) {
  const [app, portal] = await Promise.all([deps.store.spacesOn(r.date), portalOn(deps, r.date)]);
  const bookings: DayBooking[] = app
    .filter((o): o is RequestOf<'space'> => o.kind === 'space')
    .filter((o) => o.id !== r.id && o.status === 'approved')
    .map((o) => ({
      source: 'app' as const,
      space: o.space,
      place: labelOf(SPACES, o.space)!,
      title: o.eventName || o.organization || o.name,
      start: o.start,
      end: o.end,
      clashes: clashes(o, r),
    }));
  for (const { space, place, title, start, end } of portal.bookings) {
    const clash = space !== null && clashes({ space, date: r.date, start, end }, r);
    bookings.push({ source: 'portal', space, place, title, start, end, clashes: clash });
  }
  bookings.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  return { sameDay: bookings, portalChecked: portal.readable };
}

/** Everything booked or asked for in a month, in the app and in the portal. */
async function bookings(deps: AdminDeps, month: string): Promise<ServiceBookingsReply> {
  const days = new Date(
    Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0),
  ).getUTCDate();
  const dates = Array.from(
    { length: days },
    (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`,
  );
  const [app, portal] = await Promise.all([
    deps.store.spacesBetween(dates[0]!, dates[days - 1]!),
    deps.readPortalBookings().catch(() => {
      deps.warn('portal bookings could not be read');
      return null;
    }),
  ]);
  const found: MonthBooking[] = app
    .filter((r): r is RequestOf<'space'> => r.kind === 'space')
    .filter((r) => r.status === 'approved' || r.status === 'pending')
    .map((r) => ({
      source: 'app' as const,
      requestId: r.id,
      waiting: r.status === 'pending',
      space: r.space,
      place: labelOf(SPACES, r.space)!,
      title: r.eventName || r.organization || r.name,
      date: r.date,
      start: r.start,
      end: r.end,
    }));
  let portalChecked = portal !== null;
  for (const date of portal ? dates : []) {
    const day = portalDay(portal!, date);
    portalChecked &&= day.readable;
    for (const b of day.bookings) {
      found.push({ ...b, source: 'portal', requestId: null, waiting: false, date });
    }
  }
  const at = (b: MonthBooking) => `${b.date} ${b.start}`;
  found.sort((a, b) => (at(a) < at(b) ? -1 : at(a) > at(b) ? 1 : 0));
  return { bookings: found, portalChecked };
}

async function detail(deps: AdminDeps, r: ServiceRequest): Promise<ServiceDetailReply> {
  const [events, day] = await Promise.all([
    deps.store.events(r.id),
    r.kind === 'space' ? sameDay(deps, r) : { sameDay: [], portalChecked: true },
  ]);
  return { request: row(r), events, ...day };
}

const event = (
  by: FobManager,
  r: ServiceRequest,
  type: NewEvent['type'],
  at: number,
  more: Partial<Pick<NewEvent, 'status' | 'note'>> = {},
): NewEvent => ({
  requestId: r.id,
  type,
  status: null,
  note: null,
  actorUid: by.uid,
  actorName: by.name,
  at,
  ...more,
});

/** Runs after the commit: the change stands whether or not the email could be queued. */
async function tellThem(deps: AdminDeps, by: FobManager, r: ServiceRequest) {
  const email = emailForRequester(r, deps.now());
  if (!email) return;
  try {
    await deps.pushEmail(email);
  } catch {
    deps.warn('requester email failed');
    await deps.store
      .run(async (tx) => tx.addEvent(event(by, r, 'emailFailed', deps.now())))
      .catch(() => deps.warn('email failure could not be recorded'));
  }
}

/** How long a repair's photo is kept once the repair is finished. */
const PHOTO_KEPT_MS = 90 * 86_400_000;

type Move = { by: FobManager; r: ServiceRequest };

function moved(
  tx: ServiceTx,
  { by, r }: Move,
  status: ServiceStatus,
  message: string | undefined,
  now: number,
): Move {
  const text = message || null;
  // The type of `status` was settled by canMove, which the compiler cannot follow.
  const next = { ...r, status, message: text ?? r.message, updatedAt: now } as ServiceRequest;
  tx.putRequest(next);
  tx.addEvent(event(by, next, 'moved', now, { status, note: text }));
  // Receipts are ISGL's records, so only a manager removes those.
  if (next.kind === 'maintenance' && next.hasPhoto) {
    tx.setPhotoExpiry(next.id, isOpen(next.status) ? null : now + PHOTO_KEPT_MS);
  }
  return { by, r: next };
}

function setStatus(deps: AdminDeps, caller: ManagerCaller, action: Action<'setStatus'>) {
  return deps.store.run(async (tx) => {
    const found = await load(deps, tx, caller, action.requestId);
    const { r } = found;
    if (r.kind === 'space' || r.accountDeleted || !canMove(r.kind, r.status, action.status)) {
      throw new ServiceError('wrong-status');
    }
    return moved(tx, found, action.status, action.message, deps.now());
  });
}

/** Makes sure the space is free that day and takes it. True when the portal couldn't be checked. */
async function book(
  tx: ServiceTx,
  r: RequestOf<'space'>,
  portal: PortalDay,
  checkedByHand: boolean | undefined,
  now: number,
): Promise<boolean> {
  const others = (await tx.lockDay(r.date)).some(
    (o) => o.kind === 'space' && o.id !== r.id && o.status === 'approved' && clashes(o, r),
  );
  const inPortal = portal.bookings.some(
    ({ space, start, end }) => space && clashes({ space, date: r.date, start, end }, r),
  );
  if (others || inPortal) throw new ServiceError('space-taken');
  // "Other" can't clash with anything, so there is nothing to check for it.
  const unsure = !portal.readable && r.space !== 'other';
  if (unsure && !checkedByHand) throw new ServiceError('portal-unreadable');
  tx.touchDay(r.date, now);
  return unsure;
}

/** An event ISGL holds itself: booked at once, with nobody to email. */
async function addEvent(deps: AdminDeps, caller: ManagerCaller, action: Action<'addEvent'>) {
  const { event: e, checkedByHand } = action;
  const allowed = async (tx: ServiceTx) => {
    const by = await manager(deps, tx, caller);
    if (!looksAfter(by, 'space')) throw new ServiceError('not-manager');
    return by;
  };
  await deps.store.run(allowed);
  const portal = await portalOn(deps, e.date, true);
  const id = deps.store.newId();
  return deps.store.run(async (tx) => {
    const by = await allowed(tx);
    const now = deps.now();
    const problem = dateProblem(e, new Date(now));
    if (problem === 'date-passed') throw new ServiceError('date-passed');
    if (problem) throw new BadInput(problem);
    const r: RequestOf<'space'> = {
      ...e,
      id,
      kind: 'space',
      status: 'approved',
      uid: null,
      // The history says which manager it was.
      name: 'ISGL',
      email: '',
      emailVerified: false,
      phone: '',
      message: null,
      createdAt: now,
      updatedAt: now,
      use: 'event',
      organization: '',
      people: null,
      help: '',
    };
    const list = await relist(tx, deps.now());
    const unsure = await book(tx, r, portal, checkedByHand, now);
    tx.putRequest(r);
    list([r]);
    tx.addEvent(event(by, r, 'submitted', now));
    if (unsure) tx.addEvent(event(by, r, 'checkedByHand', now));
    return r;
  });
}

async function approveSpace(
  deps: AdminDeps,
  caller: ManagerCaller,
  action: Action<'approveSpace'>,
) {
  // The portal is read before the change, because it can't be part of it.
  const { r: first } = await deps.store.run((tx) => load(deps, tx, caller, action.requestId));
  if (first.kind !== 'space') throw new ServiceError('wrong-status');
  const portal = await portalOn(deps, first.date, true);

  return deps.store.run(async (tx) => {
    const found = await load(deps, tx, caller, action.requestId);
    const { by, r } = found;
    const now = deps.now();
    if (r.kind !== 'space' || !canMove('space', r.status, 'approved')) {
      throw new ServiceError('wrong-status');
    }
    if (hasStarted(r, new Date(now))) throw new ServiceError('date-passed');
    const list = await relist(tx, deps.now());
    const unsure = await book(tx, r, portal, action.checkedByHand, now);
    if (unsure) tx.addEvent(event(by, r, 'checkedByHand', now));
    const done = moved(tx, found, 'approved', action.message, now);
    list([done.r]);
    return done;
  });
}

function endSpace(
  deps: AdminDeps,
  caller: ManagerCaller,
  { requestId, message }: Action<'declineSpace' | 'cancelSpaceFor'>,
  to: 'declined' | 'cancelled',
) {
  return deps.store.run(async (tx) => {
    const found = await load(deps, tx, caller, requestId);
    const { r } = found;
    const list = await relist(tx, deps.now());
    const now = deps.now();
    if (r.kind !== 'space' || !canMove('space', r.status, to)) {
      throw new ServiceError('wrong-status');
    }
    if (r.status === 'approved' && hasStarted(r, new Date(now))) {
      throw new ServiceError('date-passed');
    }
    const done = moved(tx, found, to, message, now);
    list([done.r]);
    return done;
  });
}

function addNote(deps: AdminDeps, caller: ManagerCaller, action: Action<'addNote'>) {
  return deps.store.run(async (tx) => {
    const { by, r } = await load(deps, tx, caller, action.requestId);
    tx.addEvent(event(by, r, 'note', deps.now(), { note: action.note }));
    return { by, r };
  });
}

function removePhoto(deps: AdminDeps, caller: ManagerCaller, id: string) {
  return deps.store.run(async (tx) => {
    const { by, r } = await load(deps, tx, caller, id);
    if (!('hasPhoto' in r) || !r.hasPhoto) throw new ServiceError('not-found');
    const now = deps.now();
    const next: ServiceRequest = { ...r, hasPhoto: false, updatedAt: now };
    tx.putRequest(next);
    tx.deletePhoto(id);
    tx.addEvent(event(by, r, 'photoRemoved', now));
    return { by, r: next };
  });
}

/** Removes the personal details of a finished request, and the notes about it. The history stays. */
function erase(deps: AdminDeps, caller: ManagerCaller, id: string) {
  return deps.store.run(async (tx) => {
    const { by, r } = await load(deps, tx, caller, id);
    if (r.kind === 'space' || isOpen(r.status) || isUnderway(r) || r.accountDeleted) {
      throw new ServiceError('wrong-status');
    }
    const now = deps.now();
    const next = scrub(r, now);
    const noted = await tx.notedEvents(id);
    noted.forEach((e) => tx.clearNote(e));
    tx.putRequest(next);
    if ('hasPhoto' in r && r.hasPhoto) tx.deletePhoto(id);
    tx.addEvent(event(by, next, 'erased', now));
    return next;
  });
}

export async function handleAdmin(
  deps: AdminDeps,
  raw: ManagerCaller,
  action: ServiceAdminAction,
): Promise<ServiceAdminReplies[ServiceAdminAction['action']]> {
  const caller = { ...raw, email: normaliseEmail(raw.email) };
  switch (action.action) {
    case 'overview': {
      const by = await deps.store.run((tx) => manager(deps, tx, caller));
      const kinds = KINDS.filter((kind) => looksAfter(by, kind)).map(async (kind) => ({
        kind,
        open: await deps.store.count(kind, OPEN),
      }));
      return { kinds: await Promise.all(kinds) };
    }
    case 'list': {
      const by = await deps.store.run((tx) => manager(deps, tx, caller));
      if (!looksAfter(by, action.kind)) throw new ServiceError('not-manager');
      return { requests: (await deps.store.byKind(action.kind)).map(row) };
    }
    case 'bookings': {
      const by = await deps.store.run((tx) => manager(deps, tx, caller));
      if (!looksAfter(by, 'space')) throw new ServiceError('not-manager');
      return bookings(deps, action.month);
    }
    case 'detail':
      return detail(
        deps,
        (await deps.store.run((tx) => load(deps, tx, caller, action.requestId))).r,
      );
    case 'photo': {
      const { r } = await deps.store.run((tx) => load(deps, tx, caller, action.requestId));
      const jpeg = 'hasPhoto' in r && r.hasPhoto ? await deps.store.photo(r.id) : null;
      if (!jpeg) throw new ServiceError('not-found');
      return { photo: jpeg.toString('base64') };
    }
    case 'removePhoto':
      return detail(deps, (await removePhoto(deps, caller, action.requestId)).r);
    case 'erase':
      return detail(deps, await erase(deps, caller, action.requestId));
    case 'addNote':
      return detail(deps, (await addNote(deps, caller, action)).r);
    case 'setStatus': {
      const { by, r } = await setStatus(deps, caller, action);
      if (action.emailThem) await tellThem(deps, by, r);
      return detail(deps, r);
    }
    case 'addEvent':
      return detail(deps, await addEvent(deps, caller, action));
    case 'approveSpace':
    case 'declineSpace':
    case 'cancelSpaceFor': {
      const { by, r } =
        action.action === 'approveSpace'
          ? await approveSpace(deps, caller, action)
          : await endSpace(
              deps,
              caller,
              action,
              action.action === 'declineSpace' ? 'declined' : 'cancelled',
            );
      await tellThem(deps, by, r);
      return detail(deps, r);
    }
  }
}
