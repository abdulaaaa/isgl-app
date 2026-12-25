import { normaliseEmail, type ManagerRole } from '../../../shared/fobs';
import { FobError, personKey, type FobTx } from './store';

export type FobManager = { uid: string; name: string; role: ManagerRole };

/** Who is calling, from their verified token. */
export type ManagerCaller = { uid: string; email: string; emailVerified: boolean };

/** Reads the portal's managerAccess/{uid}, or null when there is none. */
export type PortalAccess = (uid: string) => Promise<unknown>;

/**
 * The manager behind a portal managerAccess/{uid} record, or null. The record is untrusted JSON, so
 * only real booleans count. The service dates are for display in the portal; `active` decides
 * access. A Super Admin there is a lead here.
 */
export function portalManager(
  access: unknown,
): { name: string; email: string; role: ManagerRole } | null {
  if (typeof access !== 'object' || access === null) return null;
  const { active, keyFob, role, name, email } = access as Record<string, unknown>;
  if (active !== true || role === 'System Account') return null;
  if (role !== 'Super Admin' && keyFob !== true) return null;
  return {
    name: (typeof name === 'string' && name.trim()) || 'Manager',
    email: typeof email === 'string' ? normaliseEmail(email) : '',
    role: role === 'Super Admin' ? 'lead' : 'manager',
  };
}

/**
 * Decides who is a manager, on every call. The app's own list comes first: someone on it is a
 * manager, or was removed, whatever the portal says. The portal only decides for people the app's
 * list has never named.
 */
export async function findManager(
  tx: FobTx,
  portalAccess: PortalAccess,
  caller: ManagerCaller,
): Promise<(FobManager & { emails: string[] }) | null> {
  const email = normaliseEmail(caller.email);
  const own = email ? await tx.manager(personKey(email)) : null;
  // The list is by email, so an email nobody has proved they own opens nothing.
  if (own) {
    return own.active && caller.emailVerified
      ? { uid: caller.uid, name: own.name, role: own.role, emails: [email] }
      : null;
  }
  const portal = portalManager(await portalAccess(caller.uid));
  if (!portal) return null;
  // The portal may know this account by a different spelling of its email.
  const listed = portal.email ? await tx.manager(personKey(portal.email)) : null;
  if (listed && !listed.active) return null;
  return {
    uid: caller.uid,
    name: listed?.name ?? portal.name,
    role: listed?.role ?? portal.role,
    emails: [email, portal.email].filter(Boolean),
  };
}

export async function requireManager(...args: Parameters<typeof findManager>) {
  const manager = await findManager(...args);
  if (!manager) throw new FobError('not-manager');
  return manager;
}
