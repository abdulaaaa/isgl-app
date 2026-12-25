// Who is on the managers list, and how leads change it.
import {
  MANAGER_AREAS,
  managerAreas,
  normaliseEmail,
  type AdminAction,
} from '../../../shared/fobs';
import type { ManagerRow, ManagersReply } from '../../../shared/fobReplies';
import type { AdminDeps } from './admin';
import { portalManager, requireManager, type ManagerCaller, type PortalManager } from './roles';
import { FobError, personKey } from './store';

type Change = Extract<AdminAction, { action: 'saveManager' | 'removeManager' }>;

/** The portal's managers, by personKey. Someone without an email there cannot be listed here. */
async function portalManagers(deps: AdminDeps) {
  const all = await deps.allPortalAccess();
  const found = new Map<string, PortalManager>();
  if (typeof all !== 'object' || all === null) return found;
  for (const access of Object.values(all)) {
    const m = portalManager(access);
    if (m?.email) found.set(personKey(m.email), m);
  }
  return found;
}

export async function listManagers(deps: AdminDeps, caller: ManagerCaller): Promise<ManagersReply> {
  const me = await deps.store.run((tx) => requireManager(tx, deps.portalAccess, caller, 'fobs'));
  const [listed, portal] = await Promise.all([deps.store.allManagers(), portalManagers(deps)]);
  const rows = new Map<string, Omit<ManagerRow, 'isYou'>>();
  for (const [key, m] of portal) rows.set(key, { ...m, by: null, at: null });
  for (const { key, manager } of listed) {
    const { email, name, role, by, at, active } = manager;
    if (active) rows.set(key, { email, name, role, areas: managerAreas(manager), by, at });
    else rows.delete(key);
  }
  return {
    managers: [...rows.values()]
      .map((m) => ({ ...m, isYou: me.emails.includes(m.email) }))
      .sort((a, b) =>
        a.role === b.role ? a.name.localeCompare(b.name) : a.role === 'lead' ? -1 : 1,
      ),
    canEdit: me.role === 'lead',
  };
}

export async function changeManager(
  deps: AdminDeps,
  caller: ManagerCaller,
  action: Change,
): Promise<ManagersReply> {
  const email = normaliseEmail(action.email);
  const key = personKey(email);
  const portal = (await portalManagers(deps)).get(key);
  await deps.store.run(async (tx) => {
    // Read again inside the change, so that two leads removing each other cannot both succeed.
    const by = await requireManager(tx, deps.portalAccess, caller, 'fobs');
    if (by.role !== 'lead') throw new FobError('not-lead');
    // Nobody changes their own access, so there is always a lead left.
    if (by.emails.includes(email)) throw new FobError('own-access');

    const record = await tx.manager(key);
    const before = record ? (record.active ? record : null) : (portal ?? null);
    const now = deps.now();
    let note: string;
    if (action.action === 'removeManager') {
      if (!before) throw new FobError('not-found');
      const { name, role } = before;
      // Kept as inactive, which also outranks an entry in the portal.
      tx.putManager(key, { email, name, role, active: false, by: by.name, at: now });
      note = name;
    } else {
      const { name, role } = action;
      // A lead has every area, so none are stored. A lead made a manager starts on fobs only.
      const areas =
        role === 'lead'
          ? undefined
          : action.areas
            ? MANAGER_AREAS.filter((a) => action.areas!.includes(a))
            : before && before.role !== 'lead'
              ? managerAreas(before)
              : managerAreas({ role });
      const unchanged =
        record?.active &&
        record.name === name &&
        record.role === role &&
        (!areas || managerAreas(record).join() === areas.join());
      if (unchanged) return;
      const stored = areas && { areas };
      tx.putManager(key, { email, name, role, ...stored, active: true, by: by.name, at: now });
      note = `${name} (${areas ? `${role}: ${areas.join(', ')}` : role})`;
    }
    tx.addEvent({
      requestId: null,
      fobKey: null,
      type:
        action.action === 'removeManager'
          ? 'managerRemoved'
          : before
            ? 'managerRoleChanged'
            : 'managerAdded',
      actorUid: by.uid,
      actorName: by.name,
      note,
      at: now,
    });
  });
  return listManagers(deps, caller);
}
