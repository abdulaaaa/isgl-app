import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { defineSecret } from 'firebase-functions/params';
import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { createKhateebRefresh, refreshReply } from './khateebRefresh';
import { fetchKhateebs } from './khateebs';
import { fetchTimings } from './masjidal';
import { msaEventsReply } from './msaEvents';
import { prayerCalendarReply } from './prayerCalendar';
import { firestoreStore, syncSchedules } from './sync';

initializeApp();

// Links, announcements, Sunday School, documents, magazine and team: changed by leads in the app.
export { contentAdmin } from './content/functions';
// Key fobs: called by the app's Services tab.
export { fobAdmin, fobMember } from './fobs/functions';
// Parking, housing, repairs and staff links: kept by managers.
export { registerAdmin } from './registers/functions';
// Maintenance, space, volunteer and feedback requests: also called by the Services tab.
export { serviceAdmin, serviceMember } from './services/functions';
// Signing in with an emailed code, for visitors without a Google account.
export { visitorCode } from './visitors/functions';

const MASJIDAL_SERVER_KEY = defineSecret('MASJIDAL_SERVER_KEY');
const KHUTBAH_SHEET_CSV_URL = defineSecret('KHUTBAH_SHEET_CSV_URL');

// retryCount: 0 on purpose. Masjidal blocks repeated requests, so a failed run
// waits for tomorrow's schedule instead of retrying.
export const syncMasjidal = onSchedule(
  {
    schedule: '0 2 * * *',
    timeZone: 'America/Indiana/Indianapolis',
    secrets: [MASJIDAL_SERVER_KEY, KHUTBAH_SHEET_CSV_URL],
    retryCount: 0,
    memory: '256MiB',
    timeoutSeconds: 60,
  },
  async () => {
    const apiKey = MASJIDAL_SERVER_KEY.value();
    const url = KHUTBAH_SHEET_CSV_URL.value().trim();
    await syncSchedules({
      now: new Date(),
      fetchTimings: (range) => fetchTimings(range, { apiKey, fetch }),
      fetchKhateebs: url ? () => fetchKhateebs(url, fetch) : undefined,
      store: firestoreStore(getFirestore() as never),
      log: { info: (m) => logger.info(m), warn: (m) => logger.warn(m) },
    });
  },
);

// Served at /api/msa-events.json by a Hosting rewrite (firebase.json).
export const msaEvents = onRequest(
  { region: 'us-central1', memory: '256MiB', timeoutSeconds: 20, maxInstances: 2 },
  async (req, res) => {
    const reply = await msaEventsReply(req.query.month, fetch, (m) =>
      logger.warn(`MSA events: ${m}`),
    );
    res.status(reply.status).set('Cache-Control', reply.cacheControl).json(reply.body);
  },
);

// Served at /api/refresh.json by a Hosting rewrite: the app calls it on open so a khateeb change
// shows without waiting for the nightly sync. Reads the sheet only, never Masjidal.
const refresh = createKhateebRefresh({
  store: firestoreStore(getFirestore() as never),
  sheetUrl: () => KHUTBAH_SHEET_CSV_URL.value().trim(),
  fetch,
  clock: () => new Date(),
  log: { info: (m) => logger.info(m), warn: (m) => logger.warn(m) },
});

export const refreshKhateebs = onRequest(
  {
    region: 'us-central1',
    memory: '256MiB',
    timeoutSeconds: 20,
    maxInstances: 2,
    secrets: [KHUTBAH_SHEET_CSV_URL],
  },
  async (req, res) => {
    const reply = await refreshReply(req.method, refresh);
    res.status(reply.status).set('Cache-Control', reply.cacheControl).json(reply.body);
  },
);

// Served at /api/prayer-times.ics by a Hosting rewrite: a calendar feed people subscribe to from
// Google, Apple or Outlook Calendar. Built from Firestore only, never Masjidal; the CDN caches each
// set of options for an hour, so calendar apps polling it cost almost nothing.
const calendarStore = firestoreStore(getFirestore() as never);
export const prayerCalendar = onRequest(
  { region: 'us-central1', memory: '256MiB', timeoutSeconds: 20, maxInstances: 2 },
  async (req, res) => {
    const reply = await prayerCalendarReply(
      req.query as Record<string, unknown>,
      calendarStore,
      new Date(),
      (m) => logger.warn(`Prayer calendar: ${m}`),
    );
    res
      .status(reply.status)
      .set('Cache-Control', reply.cacheControl)
      .set('Content-Type', reply.contentType)
      .send(reply.body);
  },
);
