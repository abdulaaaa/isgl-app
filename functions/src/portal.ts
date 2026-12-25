// What the app's callable functions share: the older portal's database and their settings.
import { getDatabaseWithUrl } from 'firebase-admin/database';

const EMULATED = process.env.FUNCTIONS_EMULATOR === 'true';
const PORTAL_DB = 'https://isgl-community-portal-default-rtdb.firebaseio.com';

/**
 * The portal's Realtime Database. The app reads its records, roles, bookings and PIN schedule, and
 * writes to one place: the email queue.
 */
const portal = () => {
  const host = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
  // A local run must never reach the real portal, so without its emulator there is no database.
  if (EMULATED && !host) throw new Error('The database emulator is not running');
  return getDatabaseWithUrl(host ? `http://${host}?ns=demo-isgl-default-rtdb` : PORTAL_DB);
};

export const readPortal = async (path: string): Promise<unknown> =>
  (await portal().ref(path).get()).val();

export const pushEmail = async (email: object): Promise<void> =>
  void (await portal().ref('notificationEmailQueue').push(email));

export const callableOptions = {
  region: 'us-central1',
  memory: '256MiB',
  timeoutSeconds: 60,
  maxInstances: 5,
  // Browsers may call from the app's own site only. This is not what protects the data: every call
  // is checked against the caller's token.
  cors: EMULATED ? true : ['https://isgl-prayer.web.app', 'https://isgl-prayer.firebaseapp.com'],
} as const;
