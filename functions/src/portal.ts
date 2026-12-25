// What the app's callable functions share: the older portal's database and their settings.
import { getDatabaseWithUrl } from 'firebase-admin/database';
import { defineSecret } from 'firebase-functions/params';

import type { QueuedEmail } from './fobs/email';
import { sendMail } from './mail';

const EMULATED = process.env.FUNCTIONS_EMULATOR === 'true';
const PORTAL_DB = 'https://isgl-community-portal-default-rtdb.firebaseio.com';

/**
 * The portal's Realtime Database. The app only reads it: records, roles, bookings, lists and the PIN
 * schedule.
 */
const portal = () => {
  const host = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
  // A local run must never reach the real portal, so without its emulator there is no database.
  if (EMULATED && !host) throw new Error('The database emulator is not running');
  return getDatabaseWithUrl(host ? `http://${host}?ns=demo-isgl-default-rtdb` : PORTAL_DB);
};

export const readPortal = async (path: string): Promise<unknown> =>
  (await portal().ref(path).get()).val();

const MAIL_LOGIN = defineSecret('MAIL_LOGIN');

/** Sends an email, or throws. Local runs never send: they leave it where tests can look. */
export const pushEmail = async (email: QueuedEmail): Promise<void> => {
  if (EMULATED) await portal().ref('notificationEmailQueue').push(email);
  else await sendMail(MAIL_LOGIN.value(), email);
};

export const callableOptions = {
  region: 'us-central1',
  memory: '256MiB',
  timeoutSeconds: 60,
  maxInstances: 5,
  // Browsers may call from the app's own site only. This is not what protects the data: every call
  // is checked against the caller's token.
  cors: EMULATED ? true : ['https://isgl-prayer.web.app', 'https://isgl-prayer.firebaseapp.com'],
} as const;

/** For the functions that send email. The others can't read the mailbox's password. */
export const mailingOptions = { ...callableOptions, secrets: EMULATED ? [] : [MAIL_LOGIN] };
