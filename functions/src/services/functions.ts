import { randomBytes } from 'node:crypto';

import { getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';

import { CallError } from '../fobs/calls';
import { callableOptions, pushEmail, readPortal } from '../portal';
import { clientAddress, serviceAdminCall, serviceMemberCall, type ServiceCallDeps } from './calls';
import { firestoreServiceStore } from './store';

let deps: ServiceCallDeps | undefined;
const callDeps = (): ServiceCallDeps =>
  (deps ??= {
    store: firestoreServiceStore(getFirestore()),
    now: () => Date.now(),
    newSalt: () => randomBytes(16).toString('hex'),
    portalAccess: (uid) => readPortal(`managerAccess/${uid}`),
    allPortalAccess: () => readPortal('managerAccess'),
    readPortalBookings: async () => {
      const [reservations, ...requests] = await Promise.all([
        readPortal('reservationDirectory'),
        readPortal('adminRequestsV41/roomBooking'),
        readPortal('adminRequestsV41/events'),
      ]);
      return { reservations, requests };
    },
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
