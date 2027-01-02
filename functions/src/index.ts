import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { defineSecret } from 'firebase-functions/params';
import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { DEFAULT_CONTENT, PublishedContentSchema } from '../../shared/content';
import { createKhateebRefresh, refreshReply } from './khateebRefresh';
import { keepMonths } from './cached';
import { fetchKhateebs } from './khateebs';
import { fetchTimings } from './masjidal';
import { msaEventsReply } from './msaEvents';
import { prayerCalendarReply } from './prayerCalendar';
import { callDeps } from './services/functions';
import { firestoreStore } from './sync';
import { alertLeads, upcoming, worthAlerting } from './syncAlert';
import { isNightRun, runSync, SYNC_SCHEDULE, SYNC_TIME_ZONE } from './syncRun';

initializeApp();

// Links, announcements, Sunday School, documents, magazine and team: changed by leads in the app.
export { contentAdmin } from './content/functions';
// Key fobs: called by the app's Services tab.
export { fobAdmin, fobMember } from './fobs/functions';
// Parking, housing, repairs and staff links: kept by managers.
export { registerAdmin } from './registers/functions';
// Maintenance, space, volunteer and feedback requests: also called by the Services tab.
export { serviceAdmin, serviceMember } from './services/functions';

const MASJIDAL_SERVER_KEY = defineSecret('MASJIDAL_SERVER_KEY');
const KHUTBAH_SHEET_CSV_URL = defineSecret('KHUTBAH_SHEET_CSV_URL');

// retryCount: 0 on purpose. Masjidal blocks repeated requests, so a failed run
// waits for the next one instead of retrying.
export const syncMasjidal = onSchedule(
  {
    schedule: SYNC_SCHEDULE,
    timeZone: SYNC_TIME_ZONE,
    secrets: [MASJIDAL_SERVER_KEY, KHUTBAH_SHEET_CSV_URL],
    retryCount: 0,
    memory: '256MiB',
    timeoutSeconds: 60,
  },
  async () => {
    const apiKey = MASJIDAL_SERVER_KEY.value();
    const url = KHUTBAH_SHEET_CSV_URL.value().trim();
    const now = new Date();
    const store = firestoreStore(getFirestore() as never);
    const pauseRef = getFirestore().doc('meta/masjidal');
    const otherDays: string[] = [];
    try {
      const result = await runSync({
        now,
        fetchTimings: (range) => fetchTimings(range, { apiKey, fetch }),
        fetchKhateebs: url
          ? () => fetchKhateebs(url, fetch, (date) => otherDays.push(date))
          : undefined,
        // Nothing is stored until a lead first saves something.
        readSchool: async () => {
          const saved = await getFirestore().doc('meta/content').get();
          return saved.exists
            ? PublishedContentSchema.parse(saved.data()).school
            : DEFAULT_CONTENT.school;
        },
        store,
        log: { info: (m) => logger.info(m), warn: (m) => logger.warn(m) },
        pause: {
          get: async () => (await pauseRef.get()).get('paused') === true,
          set: async (paused) => void (await pauseRef.set({ paused })),
        },
      });
      if (!result) return;
      const { problems } = result;
      if (problems.length > 0) await alertLeads(callDeps(), 'days', problems);
      const rows = upcoming(otherDays, now);
      if (rows.length > 0) await alertLeads(callDeps(), 'fridays', rows);
    } catch (e) {
      // The night run tries again whatever happened, so only its failures are worth an email.
      if (!isNightRun(now)) throw e;
      const meta = await store.transaction((tx) => tx.getMeta()).catch(() => null);
      if (worthAlerting(now, meta?.lastSyncedAt ?? null)) await alertLeads(callDeps(), 'failed');
      throw e;
    }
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
// shows without waiting for the next sync. Reads the sheet only, never Masjidal.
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
const { getMonth } = firestoreStore(getFirestore() as never);
const calendarStore = { getMonth: keepMonths(getMonth) };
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
