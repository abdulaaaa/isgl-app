import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';

import { callableOptions, pushEmail, readPortal } from '../portal';
import { forgetMember } from '../services/member';
import { firestoreServiceStore } from '../services/store';
import { adminCall, CallError, memberCall, type CallDeps, type CallerToken } from './calls';
import { queueEmail } from './email';
import { importPortalFobs } from './portalImport';
import { firestoreFobStore } from './store';

const isMissingUser = (e: unknown) => (e as { code?: string }).code === 'auth/user-not-found';

let deps: CallDeps | undefined;
function callDeps(): CallDeps {
  if (deps) return deps;
  const store = firestoreFobStore(getFirestore());
  const now = () => Date.now();
  const portalAccess = (uid: string) => readPortal(`managerAccess/${uid}`);
  deps = {
    member: {
      store,
      now,
      readPinDirectory: async () => ({
        schedules: await readPortal('travellerAdminDirectory/schedules'),
      }),
      portalAccess,
      forgetServices: (me) =>
        forgetMember({ store: firestoreServiceStore(getFirestore()), now }, me),
      deleteAuthUser: async (uid) => {
        try {
          await getAuth().deleteUser(uid);
        } catch (e) {
          if (!isMissingUser(e)) throw e;
        }
      },
    },
    admin: {
      store,
      now,
      portalAccess,
      allPortalAccess: () => readPortal('managerAccess'),
      uidForEmail: async (email) => {
        try {
          const user = await getAuth().getUserByEmail(email);
          return user.emailVerified && !user.disabled ? user.uid : null;
        } catch (e) {
          if (isMissingUser(e)) return null;
          throw e;
        }
      },
      notify: (r, change) => queueEmail(pushEmail, r, change, now()),
    },
    importPortal: (maxAgeMs) =>
      importPortalFobs({
        store,
        readPortal: () => readPortal('adminRequestsV41/keyFob'),
        now,
        maxAgeMs,
      }),
    warn: (m) => logger.warn(`Key fobs: ${m}`),
  };
  return deps;
}

const serve =
  <T>(call: (d: CallDeps, auth: CallerToken | undefined, data: unknown) => Promise<T>) =>
  async (request: CallableRequest<unknown>): Promise<T> => {
    try {
      return await call(callDeps(), request.auth, request.data);
    } catch (e) {
      if (!(e instanceof CallError)) throw new HttpsError('internal', 'internal');
      throw new HttpsError(e.code, e.message, e.reason && { reason: e.reason });
    }
  };

/** What a signed-in member or visitor may do with their own requests. */
export const fobMember = onCall(callableOptions, serve(memberCall));
/** What a key fob manager may do. */
export const fobAdmin = onCall(callableOptions, serve(adminCall));
