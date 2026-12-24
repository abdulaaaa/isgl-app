import type { Fob, FobRequest, FobStatus } from '../../../shared/fobs';

const ENDED: readonly string[] = ['rejected', 'cancelled', 'returned', 'lost', 'revoked'];

/** Contact details removed from a request whose owner deleted their account. */
export function scrubRequest(r: FobRequest): FobRequest {
  return {
    ...r,
    uid: null,
    name: '',
    email: '',
    phone: '',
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
