// The managers' private lists. Without Firebase itself, so it can be tested.
import type { FobManagerRecord } from '../../../shared/fobs';
import { localDate } from '../../../shared/fobs';
import {
  keyOf,
  REGISTER_SPECS,
  registerActionSchema,
  staysClash,
  wrongValues,
  type Register,
  type RegisterAction,
  type RegisterErrorCode,
  type RegisterRecord,
  type RegisterReplies,
} from '../../../shared/registers';
import { CallError, label, parse, type CallerToken } from '../fobs/calls';
import { findManager, type FobManager, type PortalAccess } from '../fobs/roles';

/** Far more than a masjid has; it only bounds what one reply can cost. */
export const LIST_LIMIT = 2000;

/** Who changed a list and when. It never says what a record held. */
export type RegisterEvent = {
  register: Register;
  /** Null for a vehicle, whose id is its plate: removing it must remove that too. */
  recordId: string | null;
  type: 'added' | 'changed' | 'removed';
  at: number;
  byUid: string;
  byName: string;
};

/** Reads come first, as Firestore wants. */
export interface RegisterTx {
  manager(person: string): Promise<FobManagerRecord | null>;
  record(register: Register, id: string): Promise<RegisterRecord | null>;
  staysIn(room: string): Promise<RegisterRecord[]>;
  put(register: Register, r: RegisterRecord): void;
  /** Makes two changes to one room's stays collide, so the second sees the first. */
  touchRoom(room: string, at: number): void;
  remove(register: Register, id: string): void;
  addEvent(e: RegisterEvent): void;
}

export interface RegisterDeps {
  run<T>(fn: (tx: RegisterTx) => Promise<T>): Promise<T>;
  /** Newest change first. */
  list(register: Register, max: number): Promise<RegisterRecord[]>;
  /** Brings over the older portal's version of a list. Returns how many rows couldn't be used. */
  copy(register: Register): Promise<number>;
  now: () => number;
  portalAccess: PortalAccess;
  warn: (label: string) => void;
}

const refuse = (reason: RegisterErrorCode) => new CallError('failed-precondition', reason);

function check(manager: FobManager | null, { action, register }: RegisterAction): FobManager {
  const { area } = REGISTER_SPECS[register];
  if (!manager || (area && !manager.areas.includes(area))) throw refuse('not-manager');
  if (!area && action !== 'list' && manager.role !== 'lead') throw refuse('not-lead');
  return manager;
}

const same = (a: RegisterRecord['values'], b: RegisterRecord['values']) =>
  Object.keys({ ...a, ...b }).every((key) => a[key] === b[key]);

type Of<A extends RegisterAction['action']> = Extract<RegisterAction, { action: A }>;

async function save(tx: RegisterTx, by: FobManager, a: Of<'save'>, now: number) {
  const { register, id, version, values } = a;
  const key = keyOf(register, values);
  if (key !== null && key !== id) throw new CallError('invalid-argument');
  const old = await tx.record(register, id);
  // The same save again, after its reply was lost.
  if (old && old.version === version + 1 && same(old.values, values)) return { record: old };
  if (old && version === 0) throw refuse(key === null ? 'changed' : 'exists');
  if ((old?.version ?? 0) !== version) throw refuse('changed');

  if (register === 'stays') {
    if (!(await tx.record('rooms', values.room!))) throw refuse('changed');
    // Stays that have ended can't be in anyone's way, and some copied from the portal overlap.
    const today = localDate(new Date(now));
    const others = (await tx.staysIn(values.room!)).filter(
      (s) => s.id !== id && s.values.until! >= today,
    );
    if (others.some((s) => staysClash(s.values, values))) throw refuse('room-taken');
    tx.touchRoom(values.room!, now);
  }
  const record = { id, version: version + 1, values, updatedAt: now, updatedBy: by.name };
  tx.put(register, record);
  tx.addEvent({
    register,
    recordId: key === null ? id : null,
    type: old ? 'changed' : 'added',
    at: now,
    byUid: by.uid,
    byName: by.name,
  });
  return { record };
}

async function remove(tx: RegisterTx, by: FobManager, a: Of<'remove'>, now: number) {
  const { register, id, version } = a;
  const old = await tx.record(register, id);
  if (!old) return { removed: true as const };
  if (old.version !== version) throw refuse('changed');
  if (register === 'rooms' && (await tx.staysIn(id)).length > 0) throw refuse('in-use');
  tx.remove(register, id);
  tx.addEvent({
    register,
    recordId: keyOf(register, old.values) === null ? id : null,
    type: 'removed',
    at: now,
    byUid: by.uid,
    byName: by.name,
  });
  return { removed: true as const };
}

export async function registerCall(
  deps: RegisterDeps,
  auth: CallerToken | undefined,
  data: unknown,
): Promise<RegisterReplies[RegisterAction['action']]> {
  try {
    if (!auth) throw new CallError('unauthenticated');
    const action = parse(registerActionSchema, data);
    const now = deps.now();
    if (action.action === 'save') {
      const wrong = wrongValues(action.register, action.values, localDate(new Date(now)));
      if (wrong.length > 0) throw new CallError('invalid-argument');
    }
    const { email, email_verified } = auth.token;
    const caller = { uid: auth.uid, email: email ?? '', emailVerified: email_verified === true };
    const reply = await deps.run(async (tx) => {
      const by = check(await findManager(tx, deps.portalAccess, caller), action);
      if (action.action === 'save') return save(tx, by, action, now);
      return action.action === 'remove' ? remove(tx, by, action, now) : null;
    });
    if (reply) return reply;
    // Only now, when they are known to be a manager who may see this list.
    const notCopied = await deps.copy(action.register).catch((e: unknown) => {
      deps.warn(`copying ${action.register} failed: ${label(e)}`);
      return 0;
    });
    const records = await deps.list(action.register, LIST_LIMIT + 1);
    return { records: records.slice(0, LIST_LIMIT), full: records.length > LIST_LIMIT, notCopied };
  } catch (e) {
    if (e instanceof CallError) throw e;
    deps.warn(`registerAdmin failed: ${label(e)}`);
    throw new CallError('internal');
  }
}
