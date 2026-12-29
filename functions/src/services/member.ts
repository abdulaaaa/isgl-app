import { createHash } from 'node:crypto';

import {
  canMove,
  caseDateProblems,
  dateProblem,
  hasStarted,
  isOpen,
  type ServiceForm,
  type ServiceMemberAction,
  type ServiceRequest,
} from '../../../shared/services';
import type { MyServiceRequest, ServiceMemberReplies } from '../../../shared/serviceReplies';
import { allow, urgentKind } from './limits';
import { alertManagers, type NotifyDeps } from './notify';
import { CASE_FORMS } from '../../../shared/cases';
import { cleanJpeg } from './photo';
import { relist } from './listing';
import { ServiceError, type NewEvent, type ServiceTx } from './store';

/** From the verified token only. */
export type Member = { uid: string; email: string; emailVerified: boolean };
export type Caller = { member: Member | null; address: string };

export type MemberDeps = NotifyDeps & { newSalt: () => string };

/** A form the app would not have sent. */
export class BadInput extends Error {}

const MAX_OPEN_SPACE_REQUESTS = 5;
const SCRUB_BATCH = 100;

const memberEvent = (
  r: ServiceRequest,
  type: NewEvent['type'],
  at: number,
  status: NewEvent['status'] = null,
): NewEvent => ({
  requestId: r.id,
  type,
  status,
  // Events outlive an account, so they never say which member it was.
  actorUid: null,
  actorName: r.uid || r.accountDeleted ? 'Member' : 'Visitor',
  note: null,
  at,
});

function mine(r: ServiceRequest): MyServiceRequest {
  const { uid: _uid, emailVerified: _verified, accountDeleted: _deleted, ...rest } = r;
  return rest;
}

/** Who the request is from. Feedback is nobody's unless they chose to share their name. */
function sender(form: ServiceForm, member: Member | null) {
  const phone = 'phone' in form ? form.phone : '';
  if ('share' in form && !form.share) {
    return { uid: null, name: '', email: '', emailVerified: false, phone: '' };
  }
  if (member) {
    const { uid, email, emailVerified } = member;
    return { uid, name: form.name, email, emailVerified, phone };
  }
  const email = 'email' in form ? form.email : '';
  return { uid: null, name: form.name, email, emailVerified: false, phone };
}

function build(form: ServiceForm, member: Member | null, id: string, now: number): ServiceRequest {
  const base = {
    id,
    ...sender(form, member),
    details: form.details,
    message: null,
    createdAt: now,
    updatedAt: now,
  };
  switch (form.kind) {
    case 'maintenance':
      return {
        ...base,
        kind: form.kind,
        status: 'new',
        location: form.location,
        category: form.category ?? null,
        urgency: form.urgency,
        hasPhoto: form.photo !== undefined,
      };
    case 'space': {
      const { kind, space, date, start, end, use, organization, listPublicly } = form;
      const event = use === 'event';
      return {
        ...base,
        kind,
        status: 'pending',
        space,
        date,
        start,
        end,
        use,
        organization,
        people: form.people ?? null,
        // Asked for events only.
        eventName: event ? form.eventName : '',
        help: event ? form.help : '',
        listPublicly: event && listPublicly,
      };
    }
    case 'volunteer':
      return { ...base, kind: form.kind, status: 'new', area: form.area ?? null };
    case 'friday': {
      const { overall, relevance, delivery, clarity, hearing } = form.ratings;
      return {
        ...base,
        kind: form.kind,
        status: 'new',
        session: form.session,
        ratings: {
          overall: overall ?? null,
          relevance: relevance ?? null,
          delivery: delivery ?? null,
          clarity: clarity ?? null,
          hearing: hearing ?? null,
        },
        khutbahLength: form.khutbahLength ?? null,
        topic: form.topic ?? null,
      };
    }
    case 'general':
      return { ...base, kind: form.kind, status: 'new' };
    default:
      return {
        ...base,
        kind: form.kind,
        status: 'new',
        answers: form.answers,
        hasPhoto: form.photo !== undefined,
      };
  }
}

/** The same attempt by the same person always gets the same id. */
const idFor = (key: string, member: Member | null) =>
  `s${createHash('sha256')
    .update(`${member?.uid ?? ''}|${key}`)
    .digest('hex')
    .slice(0, 24)}`;

async function submit(
  deps: MemberDeps,
  { member, address }: Caller,
  { form, key }: Extract<ServiceMemberAction, { action: 'submit' }>,
) {
  if (form.kind === 'space') {
    if (!member) throw new ServiceError('sign-in-needed');
    if (!member.emailVerified || !member.email) throw new ServiceError('unverified-email');
    const problem = dateProblem(form, new Date(deps.now()));
    if (problem === 'date-passed') throw new ServiceError('date-passed');
    if (problem) throw new BadInput(problem);
  }
  if ('answers' in form) {
    if (CASE_FORMS[form.kind].needsSignIn && !member) throw new ServiceError('sign-in-needed');
    const [late] = caseDateProblems(form, new Date(deps.now()));
    if (late) throw new BadInput(late);
    // A family in a hurry may only have a phone number, and that is asked for.
    if (!member && !form.email && form.kind !== 'janazah') throw new BadInput('email');
  }
  // Nobody could answer them otherwise.
  if (form.kind === 'volunteer' && !member && !form.email) throw new BadInput('email');
  const jpeg = 'photo' in form && form.photo ? cleanJpeg(form.photo) : null;

  const id = key ? idFor(key, member) : deps.store.newId();
  const { created, again } = await deps.store.run(async (tx) => {
    const now = deps.now();
    // It arrived the first time and only the answer was lost.
    const before = key ? await tx.request(id) : null;
    if (before) return { created: before, again: true };
    const used = await allow(tx, member ? { uid: member.uid } : { address }, now, deps.newSalt, {
      urgent: urgentKind(form),
      photo: jpeg !== null,
    });
    if (form.kind === 'space') {
      const open = (await tx.requestsByUid(member!.uid)).filter(
        (r) => r.kind === 'space' && r.status === 'pending' && !hasStarted(r, new Date(now)),
      );
      if (open.length >= MAX_OPEN_SPACE_REQUESTS) throw new ServiceError('too-many');
    }
    const r = build(form, member, id, now);
    used();
    tx.putRequest(r);
    if (jpeg) tx.putPhoto(id, jpeg);
    tx.addEvent(memberEvent(r, 'submitted', now));
    return { created: r, again: false };
  });
  if (!again) {
    await alertManagers(deps, created, 'new');
    await deps.store.sweepLimits(deps.now(), 20).catch(() => deps.warn('limit clean-up failed'));
    await expirePhotos(deps).catch(() => deps.warn('photo clean-up failed'));
  }
  return { tracked: created.uid !== null };
}

/** Deletes a few photos of repairs that were finished long ago. */
async function expirePhotos(deps: MemberDeps) {
  for (const id of await deps.store.expiredPhotos(deps.now(), 5)) {
    await deps.store.run(async (tx) => {
      const r = await tx.request(id);
      // Opened again since it was found.
      if (r?.kind === 'maintenance' && isOpen(r.status)) return;
      const now = deps.now();
      tx.deletePhoto(id);
      if (!r || !('hasPhoto' in r) || !r.hasPhoto) return;
      tx.putRequest({ ...r, hasPhoto: false });
      tx.addEvent({ ...memberEvent(r, 'photoRemoved', now), actorName: 'Automatic' });
    });
  }
}

async function cancelSpace(deps: MemberDeps, me: Member, id: string) {
  const { before, after } = await deps.store.run(async (tx) => {
    const now = deps.now();
    const r = await tx.request(id);
    // Someone else's request is indistinguishable from a missing one.
    if (!r || r.uid !== me.uid || r.kind !== 'space') throw new ServiceError('not-found');
    const list = await relist(tx, deps.now());
    if (!canMove('space', r.status, 'cancelled')) throw new ServiceError('wrong-status');
    if (r.status === 'approved' && hasStarted(r, new Date(now))) {
      throw new ServiceError('date-passed');
    }
    const next: ServiceRequest = { ...r, status: 'cancelled', updatedAt: now };
    tx.putRequest(next);
    list([next]);
    tx.addEvent(memberEvent(next, 'moved', now, 'cancelled'));
    return { before: r, after: next };
  });
  if (before.status === 'approved') await alertManagers(deps, after, 'cancelled');
  return { request: mine(after) };
}

export async function handleMember(
  deps: MemberDeps,
  caller: Caller,
  action: ServiceMemberAction,
): Promise<ServiceMemberReplies[ServiceMemberAction['action']]> {
  if (action.action === 'submit') return submit(deps, caller, action);
  const me = caller.member;
  if (!me) throw new ServiceError('sign-in-needed');
  if (action.action === 'cancelSpace') return cancelSpace(deps, me, action.requestId);
  const own = await deps.store.run((tx) => tx.requestsByUid(me.uid));
  return { requests: own.sort((a, b) => b.createdAt - a.createdAt).map(mine) };
}

/** The request with nothing left that says who sent it, ended if it was still open. */
export function scrub(r: ServiceRequest, now: number): ServiceRequest {
  const gone = {
    uid: null,
    name: '',
    email: '',
    emailVerified: false,
    phone: '',
    details: '',
    message: null,
    accountDeleted: true as const,
    updatedAt: now,
  };
  switch (r.kind) {
    case 'space': {
      const ends = r.status === 'pending' || !hasStarted(r, new Date(now));
      const status = ends && canMove('space', r.status, 'cancelled') ? 'cancelled' : r.status;
      return {
        ...r,
        ...gone,
        status,
        eventName: '',
        organization: '',
        help: '',
        listPublicly: false,
      };
    }
    case 'maintenance':
      return {
        ...r,
        ...gone,
        status: r.status === 'fixed' ? r.status : 'closed',
        location: '',
        hasPhoto: false,
      };
    case 'volunteer':
    case 'friday':
    case 'general':
      return { ...r, ...gone, status: 'closed' };
    default:
      return {
        ...r,
        ...gone,
        status: r.status === 'declined' ? r.status : 'closed',
        answers: {},
        hasPhoto: false,
      };
  }
}

/**
 * Removes a member's details from everything they sent, including what they sent signed out from the
 * same address. In batches, because one Firestore change has a size limit; if a batch fails the
 * earlier ones stand and running it again finishes the job.
 */
export async function forgetMember(
  deps: Pick<MemberDeps, 'store' | 'now'>,
  me: Member,
): Promise<void> {
  const batch = async (tx: ServiceTx) => {
    const now = deps.now();
    const own = await tx.requestsByUid(me.uid, SCRUB_BATCH);
    const typed =
      own.length === 0 && me.emailVerified && me.email
        ? await tx.requestsByEmail(me.email, SCRUB_BATCH)
        : [];
    const found = own.length > 0 ? own : typed;
    const list = await relist(tx, deps.now());
    const noted = await Promise.all(found.map((r) => tx.notedEvents(r.id)));
    noted.flat().forEach((e) => tx.clearNote(e));
    const gone: ServiceRequest[] = [];
    for (const r of found) {
      const next = scrub(r, now);
      gone.push(next);
      tx.putRequest(next);
      if ('hasPhoto' in r && r.hasPhoto) tx.deletePhoto(r.id);
      tx.addEvent(
        memberEvent(next, 'deletedMember', now, next.status === r.status ? null : next.status),
      );
    }
    list(gone);
    return found.length;
  };
  while ((await deps.store.run(batch)) > 0);
}
