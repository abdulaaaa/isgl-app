import { managerAreas, normaliseEmail, type ManagerArea } from '../../../shared/fobs';
import { KIND_AREA, type ServiceRequest } from '../../../shared/services';
import type { QueuedEmail } from '../fobs/email';
import { portalManager } from '../fobs/roles';
import { emailForManager, type AlertReason } from './email';
import { allowAlert } from './limits';
import type { ServiceStore } from './store';

export type NotifyDeps = {
  store: ServiceStore;
  now: () => number;
  /** The whole of the portal's managerAccess, by uid. */
  allPortalAccess: () => Promise<unknown>;
  pushEmail: (email: QueuedEmail) => Promise<unknown>;
  /** Gets a short label only: errors can quote personal details. */
  warn: (label: string) => void;
};

/** Everyone who looks after an area. The app's own list outranks the portal, as for access. */
export async function managersOf(deps: NotifyDeps, area: ManagerArea): Promise<string[]> {
  const [listed, portal] = await Promise.all([deps.store.allManagers(), deps.allPortalAccess()]);
  const emails = new Set<string>();
  for (const access of typeof portal === 'object' && portal !== null ? Object.values(portal) : []) {
    const m = portalManager(access);
    if (m?.email && m.areas.includes(area)) emails.add(m.email);
  }
  for (const m of listed) {
    const email = normaliseEmail(m.email);
    if (m.active && managerAreas(m).includes(area)) emails.add(email);
    else emails.delete(email);
  }
  return [...emails];
}

/** Runs after the commit: the request stands whether or not anyone could be told. */
export async function alertManagers(deps: NotifyDeps, r: ServiceRequest, reason: AlertReason) {
  try {
    const area = KIND_AREA[r.kind];
    if (!(await deps.store.run((tx) => allowAlert(tx, area, deps.now())))) return;
    const emails = (await managersOf(deps, area))
      .map((to) => emailForManager(to, r, reason, deps.now()))
      .filter((e) => e !== null);
    // Every one is waited for: work still going when the call ends may never finish.
    const sent = await Promise.allSettled(emails.map((e) => deps.pushEmail(e)));
    if (sent.some((s) => s.status === 'rejected')) deps.warn('manager alert failed');
  } catch {
    deps.warn('manager alert failed');
  }
}
