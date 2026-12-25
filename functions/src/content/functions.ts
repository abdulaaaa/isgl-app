import { getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

import type { ContentState } from '../../../shared/content';
import type { FobManagerRecord } from '../../../shared/fobs';
import { CallError } from '../fobs/calls';
import { callableOptions, readPortal } from '../portal';
import { contentCall, type ContentDeps } from './content';

/** content/current is closed to the app; meta/content is public, like the rest of meta. */
function contentDeps(): ContentDeps {
  const db = getFirestore();
  const current = db.doc('content/current');
  return {
    run: (fn) =>
      db.runTransaction((t) =>
        fn({
          manager: async (person) =>
            ((await t.get(db.doc(`fobManagers/${person}`))).data() as
              FobManagerRecord | undefined) ?? null,
          current: async () => ((await t.get(current)).data() as ContentState | undefined) ?? null,
          save: (state, open, event) => {
            t.set(current, state);
            t.set(db.doc('meta/content'), open);
            t.create(db.collection('contentEvents').doc(), event);
          },
        }),
      ),
    now: () => Date.now(),
    portalAccess: (uid) => readPortal(`managerAccess/${uid}`),
    warn: (m) => logger.warn(`Content: ${m}`),
  };
}

/** Links, announcements, Sunday School, documents, magazine and team: leads only. */
export const contentAdmin = onCall(callableOptions, async ({ auth, data }) => {
  try {
    return await contentCall(contentDeps(), auth, data);
  } catch (e) {
    if (!(e instanceof CallError)) throw new HttpsError('internal', 'internal');
    throw new HttpsError(e.code, e.message, e.reason && { reason: e.reason });
  }
});
