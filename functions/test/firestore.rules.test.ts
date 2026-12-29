import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';

let env: RulesTestEnvironment;
jest.setTimeout(30_000);

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-isgl',
    firestore: {
      // Host and port come from FIRESTORE_EMULATOR_HOST, set by `firebase emulators:exec`.
      rules: readFileSync(join(__dirname, '../../firestore.rules'), 'utf8'),
    },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'schedules/2026-12'), { month: '2026-12' });
    await setDoc(doc(ctx.firestore(), 'meta/sync'), { ok: true });
    await setDoc(doc(ctx.firestore(), 'meta/khateebs'), { ok: true });
    await setDoc(doc(ctx.firestore(), 'other/x'), { ok: true });
  });
});
afterAll(async () => env?.cleanup());

describe('firestore rules', () => {
  it('allows public reads of schedules and meta', async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(db, 'schedules/2026-12')));
    for (const id of ['sync', 'content', 'events']) {
      await assertSucceeds(getDoc(doc(db, `meta/${id}`)));
    }
    // A month that isn't stored yet is missing, not forbidden.
    await assertSucceeds(getDoc(doc(db, 'schedules/2027-01')));
  });
  it('denies lists, and the documents only the server uses', async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(getDocs(collection(db, 'schedules')));
    await assertFails(getDocs(collection(db, 'meta')));
    await assertFails(getDoc(doc(db, 'meta/khateebs')));
  });
  it('denies unauthenticated writes', async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(setDoc(doc(db, 'schedules/2026-12'), { x: 1 }));
    await assertFails(setDoc(doc(db, 'meta/sync'), { x: 1 }));
  });
  it('denies authenticated writes', async () => {
    const db = env.authenticatedContext('user1').firestore();
    await assertFails(setDoc(doc(db, 'schedules/2026-12'), { x: 1 }));
    await assertFails(setDoc(doc(db, 'meta/sync'), { x: 1 }));
  });
  it('denies reads and writes of other collections', async () => {
    const db = env.authenticatedContext('user1').firestore();
    await assertFails(getDoc(doc(db, 'other/x')));
    await assertFails(setDoc(doc(db, 'other/x'), { x: 1 }));
  });
});
