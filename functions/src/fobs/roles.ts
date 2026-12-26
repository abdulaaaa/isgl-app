import {
  MANAGER_AREAS,
  managerAreas,
  normaliseEmail,
  type ManagerArea,
  type ManagerRole,
} from '../../../shared/fobs';
import { isVisitor } from '../visitors/identity';
import { FobError, personKey, type FobTx } from './store';

export type FobManager = { uid: string; name: string; role: ManagerRole; areas: ManagerArea[] };

/** Who is calling, from their verified token. */
export type ManagerCaller = { uid: string; email: string; emailVerified: boolean };

/** Reads the portal's managerAccess/{uid}, or null when there is none. */
export type PortalAccess = (uid: string) => Promise<unknown>;

/** The portal's permission flags that open each area. The private ones are given out only here. */
const PORTAL_FLAGS: Record<ManagerArea, readonly string[]> = {
  fobs: ['keyFob'],
  maintenance: ['maintenance'],
  spaces: ['roomBooking', 'events'],
  volunteers: ['volunteer'],
  feedback: ['fridayFeedback', 'generalRequests'],
  ceremonies: [],
  housing: [],
  accounting: [],
  media: [],
  parking: [],
};

export type PortalManager = {
  name: string;
  email: string;
  role: ManagerRole;
  areas: ManagerArea[];
};

/**
 * The manager behind a portal managerAccess/{uid} record, or null. The record is untrusted JSON, so
 * only real booleans count. The service dates are for display in the portal; `active` decides
 * access. A Super Admin there is a lead here.
 */
export function portalManager(access: unknown): PortalManager | null {
  if (typeof access !== 'object' || access === null) return null;
  const record = access as Record<string, unknown>;
  const { active, role, name, email } = record;
  if (active !== true || role === 'System Account') return null;
  const lead = role === 'Super Admin';
  const areas = MANAGER_AREAS.filter(
    (area) => lead || PORTAL_FLAGS[area].some((flag) => record[flag] === true),
  );
  if (areas.length === 0) return null;
  return {
    name: (typeof name === 'string' && name.trim()) || 'Manager',
    email: typeof email === 'string' ? normaliseEmail(email) : '',
    role: lead ? 'lead' : 'manager',
    areas,
  };
}

/**
 * Decides who is a manager, on every call. The app's own list comes first: someone on it is a
 * manager, or was removed, whatever the portal says. The portal only decides for people the app's
 * list has never named.
 */
export async function findManager(
  tx: Pick<FobTx, 'manager'>,
  portalAccess: PortalAccess,
  caller: ManagerCaller,
): Promise<(FobManager & { emails: string[] }) | null> {
  // An emailed code is enough for a visit, never for looking after other people's records.
  if (isVisitor(caller.uid)) return null;
  const email = normaliseEmail(caller.email);
  const own = email ? await tx.manager(personKey(email)) : null;
  // The list is by email, so an email nobody has proved they own opens nothing.
  if (own) {
    if (!own.active || !caller.emailVerified) return null;
    const { name, role } = own;
    return { uid: caller.uid, name, role, areas: managerAreas(own), emails: [email] };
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
    areas: listed ? managerAreas(listed) : portal.areas,
    emails: [email, portal.email].filter(Boolean),
  };
}

/** The manager calling, who must look after `area`. */
export async function requireManager(
  tx: Pick<FobTx, 'manager'>,
  portalAccess: PortalAccess,
  caller: ManagerCaller,
  area: ManagerArea,
) {
  const manager = await findManager(tx, portalAccess, caller);
  if (!manager?.areas.includes(area)) throw new FobError('not-manager');
  return manager;
}
