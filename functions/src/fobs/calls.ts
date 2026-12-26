// The two callable functions, without Firebase itself so they can be tested: who is calling, is the
// request well formed, and which errors the app may see.
import type { z } from 'zod';

import { adminActionSchema, memberActionSchema } from '../../../shared/fobs';
import type { AdminReply, MemberReply } from '../../../shared/fobReplies';
import { handleAdmin, type AdminDeps } from './admin';
import { handleMember, type MemberDeps } from './member';
import { visitorEmail } from '../visitors/identity';
import { requireManager } from './roles';
import { FobError } from './store';

/** The verified token behind a call, as Firebase hands it over. */
export interface CallerToken {
  uid: string;
  token: { email?: string; email_verified?: boolean; name?: string; visitorEmail?: unknown };
}

export type CallErrorCode =
  'unauthenticated' | 'invalid-argument' | 'failed-precondition' | 'internal';

export class CallError extends Error {
  constructor(
    readonly code: CallErrorCode,
    readonly reason?: string,
  ) {
    super(reason ?? code);
  }
}

export interface CallDeps {
  member: MemberDeps;
  admin: AdminDeps;
  /** Brings in what changed in the portal. Its failure must not stop anyone using the app. */
  importPortal: () => Promise<{ status: string; skipped?: number }>;
  /** Gets a short label only: errors can quote personal details. */
  warn: (label: string) => void;
}

/** A name for the log that cannot contain anyone's data. */
export const label = (e: unknown) => {
  const { name, code } = (e ?? {}) as { name?: unknown; code?: unknown };
  return [name, code].filter((x) => typeof x === 'string' || typeof x === 'number').join(' ');
};

export function parse<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new CallError('invalid-argument');
  return parsed.data;
}

async function answer<T>(deps: CallDeps, what: string, work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (e) {
    if (e instanceof CallError) throw e;
    if (e instanceof FobError) throw new CallError('failed-precondition', e.code);
    deps.warn(`${what} failed: ${label(e)}`);
    throw new CallError('internal');
  }
}

async function freshen(deps: CallDeps) {
  try {
    const { skipped } = await deps.importPortal();
    // Most likely a status word this app doesn't know yet, so someone's record isn't showing.
    if (skipped) deps.warn(`portal import skipped ${skipped} records`);
  } catch (e) {
    deps.warn(`portal import failed: ${label(e)}`);
  }
}

export function memberCall(
  deps: CallDeps,
  auth: CallerToken | undefined,
  data: unknown,
): Promise<MemberReply> {
  return answer(deps, 'fobMember', async () => {
    if (!auth) throw new CallError('unauthenticated');
    const action = parse(memberActionSchema, data);
    const visitor = visitorEmail(auth);
    if (visitor) {
      const me = { uid: auth.uid, email: visitor, emailVerified: true, name: '', visitor: true };
      return handleMember(deps.member, me, action);
    }
    const { email, email_verified, name } = auth.token;
    if (action.action === 'home' && email_verified === true) await freshen(deps);
    return handleMember(
      deps.member,
      {
        uid: auth.uid,
        email: email ?? '',
        emailVerified: email_verified === true,
        name: name ?? '',
        visitor: false,
      },
      action,
    );
  });
}

export function adminCall(
  deps: CallDeps,
  auth: CallerToken | undefined,
  data: unknown,
): Promise<AdminReply> {
  return answer(deps, 'fobAdmin', async () => {
    if (!auth) throw new CallError('unauthenticated');
    const action = parse(adminActionSchema, data);
    const { email, email_verified } = auth.token;
    const caller = { uid: auth.uid, email: email ?? '', emailVerified: email_verified === true };
    if (action.action === 'overview' || action.action === 'list') {
      // handleAdmin checks this again; here it stops anyone else from setting off an import.
      await deps.admin.store.run((tx) =>
        requireManager(tx, deps.admin.portalAccess, caller, 'fobs'),
      );
      await freshen(deps);
    }
    return handleAdmin(deps.admin, caller, action);
  });
}
