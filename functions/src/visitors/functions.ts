import { randomBytes, randomInt } from 'node:crypto';

import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import { CallError } from '../fobs/calls';
import { mailingOptions, pushEmail } from '../portal';
import { clientAddress } from '../services/calls';
import type { Limit } from '../services/store';
import { visitorCodeCall, type CodeDeps, type StoredCode } from './codes';

const SWEEP = 20;

/** visitorCodes is closed to the app. The counters are the ones the service forms use. */
function codeDeps(): CodeDeps {
  const db = getFirestore();
  const codes = db.collection('visitorCodes');
  const limits = db.collection('serviceLimits');
  return {
    run: (fn) =>
      db.runTransaction((t) =>
        fn({
          code: async (id) =>
            ((await t.get(codes.doc(id))).data() as StoredCode | undefined) ?? null,
          putCode: (id, c) => void t.set(codes.doc(id), c),
          deleteCode: (id) => void t.delete(codes.doc(id)),
          limit: async (key) =>
            ((await t.get(limits.doc(key))).data() as Limit | undefined) ?? null,
          putLimit: (key, l) => void t.set(limits.doc(key), l),
        }),
      ),
    sweep: async (now) => {
      const old = await Promise.all(
        [codes, limits].map((c) => c.where('expiresAt', '<', now).limit(SWEEP).get()),
      );
      await Promise.all(old.flatMap((found) => found.docs.map((d) => d.ref.delete())));
    },
    now: () => Date.now(),
    newId: () => randomBytes(16).toString('hex'),
    newCode: () => String(randomInt(1_000_000)).padStart(6, '0'),
    newSalt: () => randomBytes(16).toString('hex'),
    pushEmail,
    signInToken: (uid, claims) => getAuth().createCustomToken(uid, claims),
    warn: (m) => logger.warn(`Visitor codes: ${m}`),
  };
}

/** Signs a visitor in with a code sent to their email address. Called signed out. */
export const visitorCode = onCall(mailingOptions, async ({ data, rawRequest }) => {
  try {
    const address = clientAddress(rawRequest.headers['x-forwarded-for'], rawRequest.ip);
    return await visitorCodeCall(codeDeps(), data, address);
  } catch (e) {
    if (!(e instanceof CallError)) throw new HttpsError('internal', 'internal');
    throw new HttpsError(e.code, e.message, e.reason && { reason: e.reason });
  }
});
