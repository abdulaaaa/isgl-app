import { normaliseEmail } from '../../../shared/fobs';
import {
  canMove,
  clashes,
  hasStarted,
  isOpen,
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
  ServiceAdminReplies,
  ServiceDetailReply,
  ServiceRow,
} from '../../../shared/serviceReplies';
import { findManager, type FobManager, type ManagerCaller, type PortalAccess } from '../fobs/roles';
import { emailForRequester } from './email';
import type { NotifyDeps } from './notify';
import { portalDay, type PortalData, type PortalDay } from './portalBookings';
import { ServiceError, type NewEvent, type ServiceTx } from './store';

export type AdminDeps = NotifyDeps & {
  portalAccess: PortalAccess;
  readPortalBookings: () => Promise<PortalData>;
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
async function portalOn(deps: AdminDeps, date: string): Promise<PortalDay> {
  try {
    return portalDay(await deps.readPortalBookings(), date);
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

async function approveSpace(
  deps: AdminDeps,
  caller: ManagerCaller,
  action: Action<'approveSpace'>,
) {
  // The portal is read before the change, because it can't be part of it.
  const { r: first } = await deps.store.run((tx) => load(deps, tx, caller, action.requestId));
  if (first.kind !== 'space') throw new ServiceError('wrong-status');
  const portal = await portalOn(deps, first.date);

  return deps.store.run(async (tx) => {
    const found = await load(deps, tx, caller, action.requestId);
    const { by, r } = found;
    const now = deps.now();
    if (r.kind !== 'space' || !canMove('space', r.status, 'approved')) {
      throw new ServiceError('wrong-status');
    }
    if (hasStarted(r, new Date(now))) throw new ServiceError('date-passed');
    const others = (await tx.lockDay(r.date)).some(
      (o) => o.kind === 'space' && o.id !== r.id && o.status === 'approved' && clashes(o, r),
    );
    const inPortal = portal.bookings.some(
      ({ space, start, end }) => space && clashes({ space, date: r.date, start, end }, r),
    );
    if (others || inPortal) throw new ServiceError('space-taken');
    // "Other" can't clash with anything, so there is nothing to check for it.
    const unsure = !portal.readable && r.space !== 'other';
    if (unsure && !action.checkedByHand) throw new ServiceError('portal-unreadable');
    tx.touchDay(r.date, now);
    if (unsure) tx.addEvent(event(by, r, 'checkedByHand', now));
    return moved(tx, found, 'approved', action.message, now);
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
    const now = deps.now();
    if (r.kind !== 'space' || !canMove('space', r.status, to)) {
      throw new ServiceError('wrong-status');
    }
    if (r.status === 'approved' && hasStarted(r, new Date(now))) {
      throw new ServiceError('date-passed');
    }
    return moved(tx, found, to, message, now);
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
    if (r.kind !== 'maintenance' || !r.hasPhoto) throw new ServiceError('not-found');
    const now = deps.now();
    const next: ServiceRequest = { ...r, hasPhoto: false, updatedAt: now };
    tx.putRequest(next);
    tx.deletePhoto(id);
    tx.addEvent(event(by, r, 'photoRemoved', now));
    return { by, r: next };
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
      const kinds = KINDS.filter((kind) => looksAfter(by, kind)).map(async (kind) => {
        const counts = await Promise.all(OPEN.map((s) => deps.store.count(kind, s)));
        return { kind, open: counts.reduce((a, b) => a + b, 0) };
      });
      return { kinds: await Promise.all(kinds) };
    }
    case 'list': {
      const by = await deps.store.run((tx) => manager(deps, tx, caller));
      if (!looksAfter(by, action.kind)) throw new ServiceError('not-manager');
      return { requests: (await deps.store.byKind(action.kind)).map(row) };
    }
    case 'detail':
      return detail(
        deps,
        (await deps.store.run((tx) => load(deps, tx, caller, action.requestId))).r,
      );
    case 'photo': {
      const { r } = await deps.store.run((tx) => load(deps, tx, caller, action.requestId));
      const jpeg = r.kind === 'maintenance' && r.hasPhoto ? await deps.store.photo(r.id) : null;
      if (!jpeg) throw new ServiceError('not-found');
      return { photo: jpeg.toString('base64') };
    }
    case 'removePhoto':
      return detail(deps, (await removePhoto(deps, caller, action.requestId)).r);
    case 'addNote':
      return detail(deps, (await addNote(deps, caller, action)).r);
    case 'setStatus': {
      const { by, r } = await setStatus(deps, caller, action);
      if (action.emailThem) await tellThem(deps, by, r);
      return detail(deps, r);
    }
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
