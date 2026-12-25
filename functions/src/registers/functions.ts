import { getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import type { FobManagerRecord } from '../../../shared/fobs';
import { RegisterRecordSchema, type Register } from '../../../shared/registers';
import { CallError } from '../fobs/calls';
import { callableOptions, readPortal } from '../portal';
import { registerCall, type RegisterDeps } from './registers';

/** registers/{register}/records and registerEvents are closed to the app. */
function registerDeps(): RegisterDeps {
  const db = getFirestore();
  const records = (register: Register) => db.collection(`registers/${register}/records`);
  // Drops the room's own bookkeeping.
  const read = (data: unknown) => RegisterRecordSchema.parse(data);
  return {
    run: (fn) =>
      db.runTransaction((t) =>
        fn({
          manager: async (person) =>
            ((await t.get(db.doc(`fobManagers/${person}`))).data() as
              FobManagerRecord | undefined) ?? null,
          record: async (register, id) => {
            const doc = await t.get(records(register).doc(id));
            return doc.exists ? read(doc.data()) : null;
          },
          staysIn: async (room) =>
            (await t.get(records('stays').where('values.room', '==', room))).docs.map((d) =>
              read(d.data()),
            ),
          put: (register, r) => void t.set(records(register).doc(r.id), r),
          touchRoom: (room, at) => void t.update(records('rooms').doc(room), { usedAt: at }),
          remove: (register, id) => void t.delete(records(register).doc(id)),
          addEvent: (e) => void t.create(db.collection('registerEvents').doc(), e),
        }),
      ),
    list: async (register, max) =>
      (await records(register).orderBy('updatedAt', 'desc').limit(max).get()).docs.map((d) =>
        read(d.data()),
      ),
    now: () => Date.now(),
    portalAccess: (uid) => readPortal(`managerAccess/${uid}`),
    warn: (m) => logger.warn(`Registers: ${m}`),
  };
}

/** Parking, housing, repairs and staff links, for the managers who keep them. */
export const registerAdmin = onCall(callableOptions, async ({ auth, data }) => {
  try {
    return await registerCall(registerDeps(), auth, data);
  } catch (e) {
    if (!(e instanceof CallError)) throw new HttpsError('internal', 'internal');
    throw new HttpsError(e.code, e.message, e.reason && { reason: e.reason });
  }
});
