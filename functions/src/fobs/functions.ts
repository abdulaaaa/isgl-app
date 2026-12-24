import { getAuth } from 'firebase-admin/auth';
import { getDatabaseWithUrl } from 'firebase-admin/database';
import { getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';

import { adminCall, CallError, memberCall, type CallDeps, type CallerToken } from './calls';
import { queueEmail } from './email';
import { importPortalFobs } from './portalImport';
import { fobManager } from './roles';
import { firestoreFobStore } from './store';

const EMULATED = process.env.FUNCTIONS_EMULATOR === 'true';
const PORTAL_DB = 'https://isgl-community-portal-default-rtdb.firebaseio.com';

/**
 * The portal's Realtime Database. The app reads its records, roles and PIN schedule, and writes to
 * one place: the email queue.
 */
const portal = () => {
  const host = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
  // A local run must never reach the real portal, so without its emulator there is no database.
  if (EMULATED && !host) throw new Error('The database emulator is not running');
  return getDatabaseWithUrl(host ? `http://${host}?ns=demo-isgl-default-rtdb` : PORTAL_DB);
};
const read = async (path: string): Promise<unknown> => (await portal().ref(path).get()).val();

const isMissingUser = (e: unknown) => (e as { code?: string }).code === 'auth/user-not-found';

let deps: CallDeps | undefined;
function callDeps(): CallDeps {
  if (deps) return deps;
  const store = firestoreFobStore(getFirestore());
  const now = () => Date.now();
  const access = (uid: string) => read(`managerAccess/${uid}`);
  const manager = async (uid: string) => fobManager(await access(uid), uid);
  const hasPortalLogin = async (uid: string) => (await access(uid)) !== null;
  deps = {
    member: {
      store,
      now,
      readPinDirectory: async () => ({
        schedules: await read('travellerAdminDirectory/schedules'),
      }),
      isManager: async (uid) => (await manager(uid)) !== null,
      hasPortalLogin,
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
      manager,
      isManager: hasPortalLogin,
      uidForEmail: async (email) => {
        try {
          const user = await getAuth().getUserByEmail(email);
          return user.emailVerified && !user.disabled ? user.uid : null;
        } catch (e) {
          if (isMissingUser(e)) return null;
          throw e;
        }
      },
      notify: (r, change) =>
        queueEmail(
          async (email) => void (await portal().ref('notificationEmailQueue').push(email)),
          r,
          change,
          now(),
        ),
    },
    importPortal: () =>
      importPortalFobs({ store, readPortal: () => read('adminRequestsV41/keyFob'), now }),
    warn: (m) => logger.warn(`Key fobs: ${m}`),
  };
  return deps;
}

const options = {
  region: 'us-central1',
  memory: '256MiB',
  timeoutSeconds: 60,
  maxInstances: 5,
  // Browsers may call from the app's own site only. This is not what protects the data: every call
  // is checked against the caller's token.
  cors: EMULATED ? true : ['https://isgl-prayer.web.app', 'https://isgl-prayer.firebaseapp.com'],
} as const;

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
export const fobMember = onCall(options, serve(memberCall));
/** What a key fob manager may do. */
export const fobAdmin = onCall(options, serve(adminCall));
