// The key fob system end to end: real sign-in tokens, the real callables, the real rules, all on
// local emulators with invented people.
import { deleteApp, initializeApp as initAdmin } from 'firebase-admin/app';
import { getDatabaseWithUrl } from 'firebase-admin/database';
import { getFirestore as adminFirestore } from 'firebase-admin/firestore';
import { initializeApp } from 'firebase/app';
import {
  connectAuthEmulator,
  GoogleAuthProvider,
  initializeAuth,
  inMemoryPersistence,
  signInWithCredential,
  signInWithCustomToken,
} from 'firebase/auth';
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';

import { localDate, type AdminAction, type MemberAction } from '../../shared/fobs';
import type {
  DetailReply,
  MemberReplies,
  OverviewReply,
  RequestsReply,
} from '../../shared/fobReplies';

jest.setTimeout(60_000);

const PROJECT = 'demo-isgl';
const admin = initAdmin({ projectId: PROJECT });
const portal = getDatabaseWithUrl(
  `http://${process.env.FIREBASE_DATABASE_EMULATOR_HOST}?ns=demo-isgl-default-rtdb`,
);
const db = adminFirestore();
const apps: ReturnType<typeof initializeApp>[] = [];

/** Signs an invented person in with an unsigned Google token, which only the emulator accepts. */
async function person(name: string, verified = true) {
  const email = `${name.toLowerCase()}@example.com`;
  const app = initializeApp({ projectId: PROJECT, apiKey: 'fake' }, name + Math.random());
  apps.push(app);
  const auth = initializeAuth(app, { persistence: inMemoryPersistence });
  connectAuthEmulator(auth, `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`, {
    disableWarnings: true,
  });
  const token = JSON.stringify({ sub: email, email, email_verified: verified, name });
  const { user } = await signInWithCredential(auth, GoogleAuthProvider.credential(token));
  const functions = getFunctions(app, 'us-central1');
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
  const firestore = getFirestore(app);
  connectFirestoreEmulator(firestore, '127.0.0.1', 8085);
  const member = async <A extends MemberAction>(action: A) =>
    (await httpsCallable(functions, 'fobMember')(action)).data as MemberReplies[A['action']];
  const manage = async <T = DetailReply>(action: AdminAction) =>
    (await httpsCallable(functions, 'fobAdmin')(action)).data as T;
  return { uid: user.uid, user, email, firestore, member, manage };
}
const refusal = (reason: string) => ({ details: { reason } });

type Person = Awaited<ReturnType<typeof person>>;
let amina: Person, bilal: Person, boss: Person, other: Person;
const PIN = '1111#';
const contact = { name: 'Amina Example', phone: '765-555-0101' };

beforeAll(async () => {
  [amina, bilal, boss, other] = await Promise.all([
    person('Amina'),
    person('Bilal'),
    person('Boss'),
    person('Other'),
  ]);
  const role = { active: true, role: 'Manager', keyFob: true };
  const day = 86_400_000;
  await portal.ref().set({
    managerAccess: {
      [boss.uid]: { ...role, name: 'Boss Example', email: boss.email },
      [other.uid]: { ...role, keyFob: false, name: 'Other Example', email: other.email },
    },
    travellerAdminDirectory: {
      schedules: {
        a: { id: 'a', active: true, pin: PIN, start: Date.now() - day, end: Date.now() + day },
      },
    },
    adminRequestsV41: {
      keyFob: {
        P1: {
          requestId: 'P1',
          requestType: 'Key Fob',
          status: 'Completed',
          name: 'Bilal Example',
          email: 'Bilal@example.com',
          phone: '765-555-0102',
          fobNumber: '0777',
          submittedAt: 1_780_000_000_000,
          lastUpdated: 1_780_000_000_000,
        },
      },
    },
  });
});
// Another test file may have used up the import's once-a-minute turn on an emptier portal.
beforeAll(() => db.doc('fobState/portalImport').delete());
afterAll(async () => {
  await Promise.all(apps.map((a) => import('firebase/app').then((m) => m.deleteApp(a))));
  await deleteApp(admin);
});

it('takes a request from asking to revoking', async () => {
  const { request } = await amina.member({
    action: 'requestFob',
    ...contact,
    gender: 'female',
    reason: 'new',
  });
  expect(request.status).toBe('pending');
  await expect(
    amina.member({ action: 'requestFob', ...contact, gender: 'female', reason: 'new' }),
  ).rejects.toMatchObject(refusal('already-open'));

  const { requests } = await boss.manage<RequestsReply>({ action: 'list', view: 'requests' });
  expect(requests.map((r) => r.request.id)).toContain(request.id);
  await boss.manage({ action: 'approve', requestId: request.id, fobNumber: '0042' });
  expect((await amina.member({ action: 'home' })).requests[0]).toMatchObject({
    status: 'ready',
    fob: { number: '0042' },
  });
  await amina.member({ action: 'confirmPickup', requestId: request.id });
  const { row } = await boss.manage({ action: 'detail', requestId: request.id });
  expect(row.status).toBe('active');

  await boss.manage({ action: 'changeFob', requestId: request.id, to: 'revoked' });
  const { counts } = await boss.manage<OverviewReply>({ action: 'overview' });
  expect(counts.doorUpdates).toBe(1);
  const done = await boss.manage({ action: 'confirmDoorUpdate', requestId: request.id });
  expect(done.events.map((e) => e.type)).toEqual([
    'doorUpdated',
    'revoked',
    'pickedUp',
    'approved',
    'created',
  ]);
  expect((await amina.member({ action: 'home' })).requests[0]!.status).toBe('revoked');

  const queue = Object.values((await portal.ref('notificationEmailQueue').get()).val() as object);
  expect(queue).toHaveLength(2);
  expect(queue[0]).toMatchObject({ to: amina.email, subject: expect.stringMatching(/ready/) });
});

it('brings in a portal record and gives it to the person with that verified email', async () => {
  const { requests } = await bilal.member({ action: 'home' });
  expect(requests).toMatchObject([{ status: 'active', fob: { number: '0777' } }]);
});

it('gives one fob number to one person when two managers act at once', async () => {
  const [x, y] = await Promise.all([person('Xena'), person('Yusuf')]);
  const ask = {
    action: 'requestFob',
    gender: 'female',
    name: 'X Example',
    phone: '7655550103',
    reason: 'new',
  } as const;
  const [a, b] = await Promise.all([x.member(ask), y.member(ask)]);
  const results = await Promise.allSettled(
    [a, b].map((r) =>
      boss.manage({ action: 'approve', requestId: r.request.id, fobNumber: '555' }),
    ),
  );
  expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
  expect(results.find((r) => r.status === 'rejected')).toMatchObject({
    reason: refusal('fob-held'),
  });
});

it('shows a visitor the PIN today, never stores it, and stops once blocked', async () => {
  const visitor = await person('Vera');
  const today = localDate(new Date());
  const { request, needsApproval } = await visitor.member({
    action: 'requestVisit',
    name: 'Vera Example',
    phone: '765-555-0104',
    visitStart: today,
    visitEnd: today,
    partySize: 2,
    purpose: 'Prayer',
  });
  expect(needsApproval).toBe(false);
  const view = { action: 'viewPin', requestId: request.id } as const;
  await expect(visitor.member(view)).resolves.toMatchObject({ pin: PIN });
  await expect(amina.member(view)).rejects.toMatchObject(refusal('not-found'));

  const stored = await Promise.all(
    (await db.listCollections()).map(async (c) => (await c.get()).docs.map((d) => d.data())),
  );
  expect(JSON.stringify(stored)).not.toContain(PIN);
  await boss.manage({ action: 'setBlocked', requestId: request.id, blocked: true });
  await expect(visitor.member(view)).rejects.toMatchObject(refusal('blocked'));
});

it('refuses an unverified email, even one that matches a portal record', async () => {
  const faker = await person('Bilal2', false);
  for (const action of [
    { action: 'home' },
    { action: 'requestFob', ...contact, gender: 'female', reason: 'new' },
  ] as MemberAction[]) {
    await expect(faker.member(action)).rejects.toMatchObject(refusal('unverified-email'));
  }
});

it('refuses managers of other areas, and members', async () => {
  for (const p of [other, amina]) {
    for (const action of [
      { action: 'overview' },
      { action: 'list', view: 'fobs' },
      { action: 'createForPerson', name: 'Me Example', fobNumber: '9' },
    ] as AdminAction[]) {
      await expect(p.manage(action)).rejects.toMatchObject(refusal('not-manager'));
    }
  }
});

it('drops a manager as soon as the portal does', async () => {
  const temp = await person('Temp');
  const access = portal.ref(`managerAccess/${temp.uid}`);
  await access.set({ active: true, keyFob: true, role: 'Manager', name: 'Temp Example' });
  await expect(temp.manage({ action: 'overview' })).resolves.toBeDefined();
  await access.update({ active: false });
  await expect(temp.manage({ action: 'overview' })).rejects.toMatchObject(refusal('not-manager'));
});

it('lets a lead add and remove a manager by email, without the portal', async () => {
  const [chief, helper] = await Promise.all([person('Chief'), person('Helper')]);
  await portal.ref(`managerAccess/${chief.uid}`).set({
    active: true,
    role: 'Super Admin',
    name: 'Chief Example',
    email: chief.email,
  });
  const before = (await portal.ref('managerAccess').get()).val();
  const add = {
    action: 'saveManager',
    email: helper.email,
    name: 'Helper Example',
    role: 'manager',
  } as const;
  await expect(helper.manage({ action: 'managers' })).rejects.toMatchObject(refusal('not-manager'));
  await expect(boss.manage(add)).rejects.toMatchObject(refusal('not-lead'));
  await chief.manage(add);
  await expect(helper.manage({ action: 'overview' })).resolves.toBeDefined();
  expect((await helper.member({ action: 'home' })).isManager).toBe(true);
  await expect(helper.manage({ ...add, role: 'lead' })).rejects.toMatchObject(refusal('not-lead'));
  await expect(helper.member({ action: 'deleteAccount', confirm: 'DELETE' })).rejects.toMatchObject(
    refusal('manager-account'),
  );
  // Same email, not verified.
  const pretender = await person('Pretender', false);
  await chief.manage({ ...add, email: pretender.email });
  await expect(pretender.manage({ action: 'overview' })).rejects.toMatchObject(
    refusal('not-manager'),
  );
  await chief.manage({ action: 'removeManager', email: helper.email });
  await expect(helper.manage({ action: 'overview' })).rejects.toMatchObject(refusal('not-manager'));
  expect((await helper.member({ action: 'home' })).isManager).toBe(false);
  expect((await portal.ref('managerAccess').get()).val()).toEqual(before);
});

it('lets no one read or write the fob database directly, not even a manager', async () => {
  for (const p of [amina, boss]) {
    for (const c of ['fobRequests', 'fobs', 'fobEvents', 'fobBlocks', 'fobManagers', 'fobState']) {
      await expect(getDocs(collection(p.firestore, c))).rejects.toMatchObject({
        code: 'permission-denied',
      });
      await expect(setDoc(doc(p.firestore, c, 'x'), { uid: p.uid })).rejects.toMatchObject({
        code: 'permission-denied',
      });
    }
    await expect(
      getDocs(query(collection(p.firestore, 'fobRequests'), where('uid', '==', p.uid))),
    ).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(getDoc(doc(p.firestore, 'schedules/2027-01'))).resolves.toBeDefined();
  }
});

it("deletes a member's account and details", async () => {
  const leaver = await person('Leaver');
  await leaver.member({
    action: 'requestFob',
    gender: 'female',
    name: 'Leaver Example',
    phone: '765-555-0109',
    reason: 'new',
  });
  await leaver.member({ action: 'deleteAccount', confirm: 'DELETE' });
  await expect(leaver.user.reload()).rejects.toMatchObject({
    code: expect.stringMatching(/user-not-found|user-token-expired/),
  });
  const left = JSON.stringify((await db.collection('fobRequests').get()).docs.map((d) => d.data()));
  expect(left).not.toMatch(/leaver|555-0109/i);
  await expect(boss.member({ action: 'deleteAccount', confirm: 'DELETE' })).rejects.toMatchObject(
    refusal('manager-account'),
  );
});

describe('a visitor with an emailed code', () => {
  const guest = () => {
    const app = initializeApp({ projectId: PROJECT, apiKey: 'fake' }, `guest${Math.random()}`);
    apps.push(app);
    const auth = initializeAuth(app, { persistence: inMemoryPersistence });
    connectAuthEmulator(auth, `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`, {
      disableWarnings: true,
    });
    const functions = getFunctions(app, 'us-central1');
    connectFunctionsEmulator(functions, '127.0.0.1', 5001);
    const call = async (name: string, action: object) =>
      (await httpsCallable(functions, name)(action)).data as Record<string, never>;
    return { app, auth, call };
  };
  /** The code from the newest email to this address. */
  const codeFor = async (email: string) => {
    const mail = Object.values(
      (await portal.ref('notificationEmailQueue').get()).val() as Record<
        string,
        { to: string; body: string }
      >,
    );
    return /\b\d{6}\b/.exec(mail.filter((m) => m.to === email).at(-1)!.body)![0];
  };

  it('signs in, plans a visit and sees the PIN, but can manage nothing', async () => {
    // The address of a real manager: a code for it must open nothing of theirs.
    const email = boss.email;
    const g = guest();
    const { id } = await g.call('visitorCode', { action: 'send', email });
    const code = await codeFor(email);
    const wrong = code === '000000' ? '111111' : '000000';
    await expect(
      g.call('visitorCode', { action: 'check', id, email, code: wrong }),
    ).rejects.toMatchObject(refusal('bad-code'));
    // Two at once: the code works for one of them.
    const both = await Promise.allSettled(
      [1, 2].map(() => g.call('visitorCode', { action: 'check', id, email, code })),
    );
    const [won] = both.filter((r) => r.status === 'fulfilled');
    expect(both.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const { user } = await signInWithCustomToken(g.auth, won!.value.token!);
    expect(user.uid).not.toBe(boss.uid);
    // A refreshed token still says who they are.
    await user.getIdToken(true);

    const today = localDate(new Date());
    const { request } = await g.call('fobMember', {
      action: 'requestVisit',
      name: 'Guest Example',
      phone: '765-555-0110',
      visitStart: today,
      visitEnd: today,
      partySize: 1,
      purpose: 'Prayer',
    });
    const requestId = (request as unknown as { id: string }).id;
    expect((await g.call('fobMember', { action: 'viewPin', requestId })).pin).toBe(PIN);
    expect(await g.call('fobMember', { action: 'home' })).toMatchObject({
      visitorEmail: email,
      managerAreas: [],
    });
    for (const [name, action] of [
      ['fobAdmin', { action: 'overview' }],
      ['serviceAdmin', { action: 'overview' }],
      ['registerAdmin', { action: 'list', register: 'vehicles' }],
    ] as const) {
      await expect(g.call(name, action)).rejects.toMatchObject(refusal('not-manager'));
    }
    await expect(getDocs(collection(getGuestDb(g.app), 'visitorCodes'))).rejects.toMatchObject({
      code: 'permission-denied',
    });
    await g.call('fobMember', { action: 'deleteAccount', confirm: 'DELETE' });
    expect((await boss.member({ action: 'home' })).isManager).toBe(true);
  });

  it('gets one code a minute', async () => {
    const g = guest();
    const send = () => g.call('visitorCode', { action: 'send', email: 'slow@example.com' });
    await send();
    await expect(send()).rejects.toMatchObject(refusal('too-many'));
  });
});

function getGuestDb(app: ReturnType<typeof initializeApp>) {
  const firestore = getFirestore(app);
  connectFirestoreEmulator(firestore, '127.0.0.1', 8085);
  return firestore;
}
