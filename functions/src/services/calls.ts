// The two service functions, without Firebase itself so they can be tested.
import { serviceAdminActionSchema, serviceMemberActionSchema } from '../../../shared/services';
import { normaliseEmail } from '../../../shared/fobs';
import { CallError, label, parse, type CallerToken } from '../fobs/calls';
import { visitorEmail } from '../visitors/identity';
import { handleAdmin, type AdminDeps } from './admin';
import { BadInput, handleMember, type MemberDeps } from './member';
import { ServiceError } from './store';

export type ServiceCallDeps = MemberDeps & AdminDeps;

async function answer<T>(deps: ServiceCallDeps, what: string, work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (e) {
    if (e instanceof CallError) throw e;
    if (e instanceof ServiceError) throw new CallError('failed-precondition', e.code);
    if (e instanceof BadInput) throw new CallError('invalid-argument');
    deps.warn(`${what} failed: ${label(e)}`);
    throw new CallError('internal');
  }
}

/** Google adds the address it saw to the end of the list. Anything before it is the sender's claim. */
export function clientAddress(forwarded: string | string[] | undefined, ip?: string): string {
  const seen = [forwarded ?? []].flat().join(',').split(',').at(-1)?.trim();
  return seen || ip || 'unknown';
}

export function serviceMemberCall(
  deps: ServiceCallDeps,
  auth: CallerToken | undefined,
  data: unknown,
  address: string,
) {
  return answer(deps, 'serviceMember', async () => {
    const action = parse(serviceMemberActionSchema, data);
    const visitor = auth && visitorEmail(auth);
    const member = auth && {
      uid: auth.uid,
      email: visitor ?? normaliseEmail(auth.token.email ?? ''),
      emailVerified: visitor != null || auth.token.email_verified === true,
    };
    return handleMember(deps, { member: member ?? null, address }, action);
  });
}

export function serviceAdminCall(
  deps: ServiceCallDeps,
  auth: CallerToken | undefined,
  data: unknown,
) {
  return answer(deps, 'serviceAdmin', async () => {
    if (!auth) throw new CallError('unauthenticated');
    const action = parse(serviceAdminActionSchema, data);
    const { email, email_verified } = auth.token;
    const caller = { uid: auth.uid, email: email ?? '', emailVerified: email_verified === true };
    return handleAdmin(deps, caller, action);
  });
}
