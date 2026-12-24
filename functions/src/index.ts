import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { defineSecret } from 'firebase-functions/params';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { fetchKhateebs } from './khateebs';
import { fetchTimings } from './masjidal';
import { firestoreStore, syncSchedules } from './sync';

initializeApp();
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
