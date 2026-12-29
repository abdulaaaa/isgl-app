import { randomBytes } from 'node:crypto';

import { getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';

import { cached } from '../cached';
import { CallError } from '../fobs/calls';
import { callableOptions, pushEmail, readPortal } from '../portal';
import { clientAddress, serviceAdminCall, serviceMemberCall, type ServiceCallDeps } from './calls';
import { firestoreServiceStore } from './store';

const MINUTE = 60_000;

/** Three whole lists, so they are kept a while. Approving reads them again first. */
const portalBookings = cached(async () => {
  const [reservations, ...requests] = await Promise.all([
    readPortal('reservationDirectory'),
    readPortal('adminRequestsV41/roomBooking'),
    readPortal('adminRequestsV41/events'),
  ]);
  return { reservations, requests };
}, 5 * MINUTE);
/** Only to know whom to email. Who may do what is read anew on every call. */
const portalManagers = cached(() => readPortal('managerAccess'), 10 * MINUTE);

let deps: ServiceCallDeps | undefined;
export const callDeps = (): ServiceCallDeps =>
  (deps ??= {
    store: firestoreServiceStore(getFirestore()),
    now: () => Date.now(),
    newSalt: () => randomBytes(16).toString('hex'),
    portalAccess: (uid) => readPortal(`managerAccess/${uid}`),
    allPortalAccess: () => portalManagers(),
    readPortalBookings: portalBookings,
    pushEmail,
    warn: (m) => logger.warn(`Services: ${m}`),
  });

const serve =
  <T>(call: (d: ServiceCallDeps, request: CallableRequest<unknown>) => Promise<T>) =>
  async (request: CallableRequest<unknown>): Promise<T> => {
    try {
      return await call(callDeps(), request);
    } catch (e) {
      if (!(e instanceof CallError)) throw new HttpsError('internal', 'internal');
      throw new HttpsError(e.code, e.message, e.reason && { reason: e.reason });
    }
  };

/** Sending a request, signed in or not, and seeing or cancelling your own. */
export const serviceMember = onCall(
  callableOptions,
  serve((d, { auth, data, rawRequest }) =>
    serviceMemberCall(
      d,
      auth,
      data,
      clientAddress(rawRequest.headers['x-forwarded-for'], rawRequest.ip),
    ),
  ),
);
/** What the managers of each area may do. */
export const serviceAdmin = onCall(
  callableOptions,
  serve((d, { auth, data }) => serviceAdminCall(d, auth, data)),
);
