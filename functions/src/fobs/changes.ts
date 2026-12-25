import { canTransition, type Fob, type FobRequest, type FobStatus } from '../../../shared/fobs';
import type { FobTx } from './store';

const ENDED: readonly string[] = ['rejected', 'cancelled', 'returned', 'lost', 'revoked'];

/** Contact details removed from a request whose owner deleted their account. */
export function scrubRequest(r: FobRequest): FobRequest {
  return {
    ...r,
    uid: null,
    name: '',
    email: '',
    phone: '',
    gender: null,
    note: '',
    purpose: null,
    message: null,
  };
}

export function scrubFob(f: Fob): Fob {
  return { ...f, uid: null, holderName: '', holderEmail: '', holderPhone: '' };
}

/**
 * A request as changed by someone in the app. From here on the portal import leaves it alone. When a
 * deleted member's last fob ends, their details go too.
 */
export function changeRequest(r: FobRequest, patch: Partial<FobRequest>, now: number): FobRequest {
  const next = { ...r, ...patch, appManaged: true, updatedAt: now };
  return next.accountDeleted && ENDED.includes(next.status) ? scrubRequest(next) : next;
}

/** A fob moved to `status`. Lost and revoked fobs still open the door until someone removes them. */
export function changeFobStatus(f: Fob, status: FobStatus, r: FobRequest, now: number): Fob {
  const next: Fob = {
    ...f,
    status,
    issuedAt: status === 'active' ? (f.issuedAt ?? now) : f.issuedAt,
    doorUpdate: {
      state: status === 'lost' || status === 'revoked' ? 'needed' : 'none',
      by: null,
      at: null,
    },
    updatedAt: now,
  };
  return r.accountDeleted && ENDED.includes(status) ? scrubFob(next) : next;
}

/** The holder's other portal records of the same fob. Read these before writing anything. */
export async function repeatsOf(tx: FobTx, fob: Fob | undefined): Promise<FobRequest[]> {
  const found: FobRequest[] = [];
  for (const id of fob?.otherRequestIds ?? []) {
    const r = await tx.request(id);
    if (r) found.push(r);
  }
  return found;
}

/** Keeps the repeat records in step with the fob. The history stays on the main request. */
export function moveRepeats(tx: FobTx, repeats: FobRequest[], to: FobStatus, now: number) {
  for (const r of repeats) {
    if (canTransition(r.kind, r.status, to)) tx.putRequest(changeRequest(r, { status: to }, now));
  }
}

/** A fob that was never handed over is free again, so its repeat records have nothing to wait for. */
export function closeRepeats(tx: FobTx, repeats: FobRequest[], now: number) {
  for (const r of repeats) {
    if (canTransition(r.kind, r.status, 'cancelled')) {
      tx.putRequest(changeRequest(r, { status: 'cancelled', fobKey: null }, now));
    }
  }
}
