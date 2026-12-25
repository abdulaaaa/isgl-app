// Service requests end to end: real sign-in tokens, the real callables, the real rules and real
// Firestore transactions, all on local emulators with invented people.
import { deleteApp, initializeApp as initAdmin } from 'firebase-admin/app';
import { getDatabaseWithUrl } from 'firebase-admin/database';
import { getFirestore as adminFirestore } from 'firebase-admin/firestore';
import { deleteApp as deleteClient, initializeApp } from 'firebase/app';
import {
  connectAuthEmulator,
  GoogleAuthProvider,
  initializeAuth,
  inMemoryPersistence,
  signInWithCredential,
} from 'firebase/auth';
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  setDoc,
} from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';

import { localDate } from '../../shared/fobs';
import type {
  MineReply,
  PhotoReply,
  ServiceDetailReply,
  ServiceListReply,
} from '../../shared/serviceReplies';
import type { RegisterListReply } from '../../shared/registers';
import type { ServiceRequest } from '../../shared/services';
import { personKey } from '../src/fobs/store';
import { friday, jpeg, maintenance, space } from '../src/services/testSetup.testutil';

jest.setTimeout(60_000);

const PROJECT = 'demo-isgl';
const admin = initAdmin({ projectId: PROJECT });
const portal = getDatabaseWithUrl(
  `http://${process.env.FIREBASE_DATABASE_EMULATOR_HOST}?ns=demo-isgl-default-rtdb`,
);
const db = adminFirestore();
const apps: ReturnType<typeof initializeApp>[] = [];
const DATE = localDate(new Date(Date.now() + 9 * 86_400_000));

function visitor(name = 'visitor') {
  const app = initializeApp({ projectId: PROJECT, apiKey: 'fake' }, name + Math.random());
  apps.push(app);
  const functions = getFunctions(app, 'us-central1');
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
  const firestore = getFirestore(app);
  connectFirestoreEmulator(firestore, '127.0.0.1', 8085);
  const call =
    (fn: string) =>
    async <T = unknown>(action: object) =>
      (await httpsCallable(functions, fn)(action)).data as T;
  return {
    app,
    firestore,
    send: (form: object) => call('serviceMember')({ action: 'submit', form }),
    member: call('serviceMember'),
    manage: call('serviceAdmin'),
    fobMember: call('fobMember'),
    content: call('contentAdmin'),
    lists: call('registerAdmin'),
  };
}
async function person(name: string) {
  const v = visitor(name);
  const email = `${name.toLowerCase()}@example.com`;
  const auth = initializeAuth(v.app, { persistence: inMemoryPersistence });
  connectAuthEmulator(auth, `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`, {
    disableWarnings: true,
  });
  const token = JSON.stringify({ sub: email, email, email_verified: true, name });
  const { user } = await signInWithCredential(auth, GoogleAuthProvider.credential(token));
  return { ...v, uid: user.uid, email };
}
type Person = Awaited<ReturnType<typeof person>>;
const refusal = (reason: string) => ({ details: { reason } });
const stored = async (c: string) => (await db.collection(c).get()).docs.map((d) => d.data());
const mine = async (p: Person) => (await p.member<MineReply>({ action: 'mine' })).requests;

let huda: Person, idris: Person, repairs: Person, bookings: Person;
beforeAll(async () => {
  [huda, idris, repairs, bookings] = (await Promise.all(
    ['Huda', 'Idris', 'Repairs', 'Bookings'].map(person),
  )) as [Person, Person, Person, Person];
  const role = { active: true, role: 'Manager' };
  await portal.ref('managerAccess').update({
    [repairs.uid]: { ...role, maintenance: true, name: 'Repairs', email: repairs.email },
    [bookings.uid]: { ...role, roomBooking: true, name: 'Bookings', email: bookings.email },
  });
  await portal.ref('reservationDirectory').set({
    a: {
      status: 'Reserved',
      date: DATE,
      startTime: '9:00 AM',
      endTime: '10:00 AM',
      space: 'Kitchen',
      title: 'Older booking',
    },
  });
});
afterAll(async () => {
  await Promise.all(apps.map((a) => deleteClient(a)));
  await deleteApp(admin);
});

it('takes a report with a photo from someone signed out, for maintenance managers only', async () => {
  await visitor().send(
    maintenance({ photo: jpeg().toString('base64'), email: 'visitor@example.com' }),
  );
  const { requests } = await repairs.manage<ServiceListReply>({
    action: 'list',
    kind: 'maintenance',
  });
  const [r] = requests;
  expect(r).toMatchObject({ hasPhoto: true, status: 'new' });
  const { photo } = await repairs.manage<PhotoReply>({ action: 'photo', requestId: r!.id });
  const file = Buffer.from(photo, 'base64');
  expect(file.includes('scan')).toBe(true);
  expect(file.includes('SECRET')).toBe(false);
  for (const action of ['photo', 'detail', 'removePhoto']) {
    await expect(bookings.manage({ action, requestId: r!.id })).rejects.toMatchObject(
      refusal('not-found'),
    );
  }
  await expect(huda.manage({ action: 'overview' })).rejects.toMatchObject(refusal('not-manager'));
  await expect(visitor().manage({ action: 'overview' })).rejects.toMatchObject({
    code: 'functions/unauthenticated',
  });
  await repairs.manage({
    action: 'setStatus',
    requestId: r!.id,
    status: 'fixed',
    emailThem: true,
  });
  const queued = Object.values((await portal.ref('notificationEmailQueue').get()).val() as object);
  expect(queued).toContainEqual(
    expect.objectContaining({ to: 'visitor@example.com', body: expect.stringContaining('fixed') }),
  );
  // Whoever manages maintenance has no way into key fobs.
  const { managerAreas, isManager } = await repairs.fobMember<Record<string, unknown>>({
    action: 'home',
  });
  expect({ managerAreas, isManager }).toEqual({ managerAreas: ['maintenance'], isManager: false });
});

it('keeps feedback anonymous for someone signed in', async () => {
  await huda.send(friday({ name: 'Huda Example', email: huda.email }));
  const everything = JSON.stringify([
    await stored('serviceRequests'),
    await stored('serviceEvents'),
  ]);
  expect(everything.toLowerCase()).not.toContain('huda');
  expect(everything).not.toContain(huda.uid);
});

it('never gives one time to two people, however close together the approvals are', async () => {
  await expect(visitor().send(space({ date: DATE }))).rejects.toMatchObject(
    refusal('sign-in-needed'),
  );
  for (let hour = 12; hour < 16; hour++) {
    const slot = { date: DATE, start: `${hour}:00`, end: `${hour + 1}:00` };
    await huda.send(space(slot));
    await idris.send(space(slot));
    const pair = [...(await mine(huda)), ...(await mine(idris))].filter(
      (r) => r.status === 'pending',
    );
    expect(pair).toHaveLength(2);
    const done = await Promise.allSettled(
      pair.map((r) => bookings.manage({ action: 'approveSpace', requestId: r.id })),
    );
    expect(done.filter((d) => d.status === 'fulfilled')).toHaveLength(1);
    expect(done.find((d) => d.status === 'rejected')).toMatchObject({
      reason: refusal('space-taken'),
    });
    const loser = pair[done.findIndex((d) => d.status === 'rejected')]!;
    await bookings.manage({ action: 'declineSpace', requestId: loser.id, message: 'Taken' });
  }
});

it("won't give out a space the portal has already booked", async () => {
  await huda.send(space({ date: DATE, space: 'kitchen', start: '09:30', end: '11:00' }));
  const r = (await mine(huda)).find((x) => x.status === 'pending')!;
  const d = await bookings.manage<ServiceDetailReply>({ action: 'detail', requestId: r.id });
  expect(d).toMatchObject({ portalChecked: true });
  expect(d.sameDay).toContainEqual(
    expect.objectContaining({ source: 'portal', title: 'Older booking', clashes: true }),
  );
  await expect(bookings.manage({ action: 'approveSpace', requestId: r.id })).rejects.toMatchObject(
    refusal('space-taken'),
  );
  await expect(idris.member({ action: 'cancelSpace', requestId: r.id })).rejects.toMatchObject(
    refusal('not-found'),
  );
  await huda.member({ action: 'cancelSpace', requestId: r.id });
});

it('lets no one read or write the collections directly, not even a manager', async () => {
  const names = ['serviceRequests', 'servicePhotos', 'spaceDays', 'serviceEvents', 'serviceLimits'];
  for (const p of [huda, repairs, visitor()]) {
    for (const c of names) {
      const denied = { code: 'permission-denied' };
      await expect(getDocs(collection(p.firestore, c))).rejects.toMatchObject(denied);
      await expect(setDoc(doc(p.firestore, c, 'x'), { uid: 'x' })).rejects.toMatchObject(denied);
    }
  }
});

it('lists an old open request behind a thousand newer finished ones', async () => {
  const base = (await stored('serviceRequests')).find((r) => r.kind === 'maintenance')!;
  for (let from = 0; from < 1100; from += 400) {
    const batch = db.batch();
    for (let i = from; i < Math.min(from + 400, 1100); i++) {
      const id = `done${i}`;
      const createdAt = Date.now() + i;
      batch.set(db.doc(`serviceRequests/${id}`), { ...base, id, status: 'closed', createdAt });
    }
    await batch.commit();
  }
  await db.doc('serviceRequests/old').set({ ...base, id: 'old', status: 'new', createdAt: 1 });
  const { requests } = await repairs.manage<ServiceListReply>({
    action: 'list',
    kind: 'maintenance',
  });
  expect(requests[0]!.id).toBe('done1099');
  expect(requests.at(-1)!.id).toBe('old');
});

it('lists a public event for everyone until it is cancelled', async () => {
  const anyone = visitor().firestore;
  const titles = async () =>
    ((await getDoc(doc(anyone, 'meta/events'))).data()?.events ?? []).map(
      (e: { title: string }) => e.title,
    );
  const event = {
    eventName: 'Quran night',
    details: 'Private note',
    space: 'lawn',
    date: DATE,
    start: '08:00',
    end: '09:00',
    listPublicly: true,
  };
  const add = () => bookings.manage<ServiceDetailReply>({ action: 'addEvent', event });
  // Two managers adding the same thing at once book it once.
  const both = await Promise.allSettled([add(), add()]);
  const done = both.flatMap((r) => (r.status === 'fulfilled' ? [r.value.request.id] : []));
  expect(done).toHaveLength(1);
  expect(await titles()).toEqual(['Quran night']);
  await bookings.manage({ action: 'cancelSpaceFor', requestId: done[0], message: 'Called off' });
  expect(await titles()).toEqual([]);
});

it('keeps a Nikah request to managers of its area, from sending to removal', async () => {
  const lead = await person('Leadnikah');
  await portal
    .ref(`managerAccess/${lead.uid}`)
    .set({ active: true, role: 'Super Admin', name: 'Lead Example', email: lead.email });
  const form = {
    kind: 'nikah',
    name: 'Sana Example',
    email: 'sana@example.com',
    phone: '765-555-0199',
    details: '',
    answers: {
      relation: 'bride',
      groom: 'Private Groom',
      bride: 'Private Bride',
      date: DATE,
      start: '14:00',
      end: '15:00',
      wali: 'guidance',
      basement: 'no',
    },
  } as const;
  await visitor().send(form);
  const found = await db.collection('serviceRequests').where('kind', '==', 'nikah').get();
  expect(found.size).toBe(1);
  const requestId = found.docs[0]!.id;
  await expect(bookings.manage({ action: 'detail', requestId })).rejects.toMatchObject(
    refusal('not-found'),
  );
  const set = (status: string) =>
    lead.manage<ServiceDetailReply>({ action: 'setStatus', requestId, status, emailThem: false });
  expect((await set('approved')).request.status).toBe('approved');
  await set('closed');
  await lead.manage({ action: 'erase', requestId });
  const left = JSON.stringify((await found.docs[0]!.ref.get()).data());
  expect(left).not.toMatch(/Private|Sana|sana@|0199/);
});

it('clears 250 requests with an account', async () => {
  const leaver = await person('Departing');
  await leaver.send(space({ date: DATE, space: 'lawn', name: 'Departing Example' }));
  const [own] = (await stored('serviceRequests')).filter((r) => r.uid === leaver.uid);
  const batch = db.batch();
  for (let i = 0; i < 250; i++) {
    batch.set(db.collection('serviceRequests').doc(`many${i}`), { ...own, id: `many${i}` });
  }
  await batch.commit();
  await leaver.fobMember({ action: 'deleteAccount', confirm: 'DELETE' });
  const all = (await stored('serviceRequests')) as ServiceRequest[];
  expect(JSON.stringify(all)).not.toMatch(/departing/i);
  expect(all.filter((r) => r.accountDeleted && r.status === 'cancelled')).toHaveLength(251);
});

describe('the lists managers keep', () => {
  const save = (register: string, id: string, values: object, version = 0) => ({
    action: 'save',
    register,
    id,
    version,
    values,
  });
  const stay = (over = {}) => ({
    room: 'room-1',
    name: 'Guest Example',
    from: '2027-01-04',
    until: '2027-01-08',
    ...over,
  });

  it('are kept by their own managers, and one room never goes to two people', async () => {
    const [rooms, cars] = await Promise.all([person('Rooms'), person('Cars')]);
    const at = Date.now();
    const manager = (p: Person, areas: string[]) =>
      db.doc(`fobManagers/${personKey(p.email)}`).set({
        email: p.email,
        name: 'Example',
        role: 'manager',
        areas,
        active: true,
        by: 'Boss',
        at,
      });
    await Promise.all([manager(rooms, ['housing']), manager(cars, ['parking'])]);

    // The portal's own rooms and stays come along, overlapping history and all, once each.
    const past = {
      room: '7',
      name: 'Past Example',
      startDate: '2026-01-01',
      endDate: '2026-02-01',
    };
    await portal.ref('housingDirectory').set({
      rooms: { 'Room 7': { room: '7', active: true } },
      stays: { a: past, b: { ...past, name: 'Other Example' }, c: { name: 'No Dates' } },
    });
    const list = (register: string) => rooms.lists<RegisterListReply>({ action: 'list', register });
    const [room] = (await list('rooms')).records;
    // Two managers opening it at once must not copy twice.
    await Promise.all([list('stays'), list('stays')]);
    const stays = await list('stays');
    expect(stays).toMatchObject({ notCopied: 1 });
    expect(stays.records.map((r) => r.values.room)).toEqual([room!.id, room!.id]);

    await rooms.lists(save('rooms', 'room-1', { name: '101' }));
    const race = await Promise.allSettled(
      ['stay-1', 'stay-2', 'stay-3'].map((id) => rooms.lists(save('stays', id, stay()))),
    );
    expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    for (const r of race) {
      if (r.status === 'rejected') expect(r.reason).toMatchObject(refusal('room-taken'));
    }
    await rooms.lists(save('stays', 'stay-4', stay({ from: '2027-01-08', until: '2027-01-09' })));
    await expect(
      rooms.lists({ action: 'remove', register: 'rooms', id: 'room-1', version: 1 }),
    ).rejects.toMatchObject(refusal('in-use'));
    // Saving a stay marks its room, which must not count as a change to the room.
    await rooms.lists(save('rooms', 'room-1', { name: '101A' }, 1));

    const car = { plate: 'abc 123', region: 'in', name: 'Guest Example' };
    await cars.lists(save('vehicles', 'IN-ABC123', car));
    await expect(
      cars.lists(save('vehicles', 'IN-ABC123', { ...car, name: 'Other Example' })),
    ).rejects.toMatchObject(refusal('exists'));
    const allowed = await cars.lists<RegisterListReply>({ action: 'list', register: 'vehicles' });
    expect(allowed).toMatchObject({ full: false, records: [{ values: { plate: 'ABC123' } }] });

    for (const [who, register] of [
      [cars, 'stays'],
      [rooms, 'vehicles'],
      [huda, 'staffLinks'],
    ] as const) {
      await expect(who.lists({ action: 'list', register })).rejects.toMatchObject(
        refusal('not-manager'),
      );
    }
    await expect(cars.lists({ action: 'list', register: 'staffLinks' })).resolves.toMatchObject({
      records: [],
    });
    await expect(
      cars.lists(save('staffLinks', 'link-1', { title: 'x', url: 'https://example.com' })),
    ).rejects.toMatchObject(refusal('not-lead'));
    for (const path of [
      'registers/vehicles/records',
      'registers/stays/records',
      'registerEvents',
      'registerCopies',
    ]) {
      await expect(getDocs(collection(cars.firestore, path))).rejects.toMatchObject({
        code: 'permission-denied',
      });
    }
    await cars.lists({ action: 'remove', register: 'vehicles', id: 'IN-ABC123', version: 1 });
    expect(await stored('registers/vehicles/records')).toEqual([]);
    expect(JSON.stringify(await stored('registerEvents'))).not.toMatch(/ABC123|Guest/);
  });
});

describe('what the masjid tells people', () => {
  it('is published by a lead, read by anyone, and closed where it is edited', async () => {
    const [lead, other] = await Promise.all([person('Leadcontent'), person('Othercontent')]);
    await portal
      .ref(`managerAccess/${lead.uid}`)
      .set({ active: true, role: 'Super Admin', name: 'Lead Example', email: lead.email });
    const people = [
      { id: 'p', hidden: false, name: 'Amina Example', role: '', group: 'board', email: '' },
    ];
    const save = { action: 'save', section: 'team', version: 0, value: { hidden: true, people } };
    await expect(other.content(save)).rejects.toMatchObject(refusal('not-lead'));
    // Two leads saving at once: one is told, neither is lost silently.
    const both = await Promise.allSettled([lead.content(save), lead.content(save)]);
    expect(both.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(both.find((r) => r.status === 'rejected')).toMatchObject({
      reason: refusal('changed'),
    });

    const anyone = visitor().firestore;
    const open = (await getDoc(doc(anyone, 'meta/content'))).data();
    expect(open).toMatchObject({ schemaVersion: 1, team: [] });
    expect(JSON.stringify(open)).not.toContain('Amina');
    for (const who of [anyone, lead.firestore]) {
      await expect(getDoc(doc(who, 'content/current'))).rejects.toMatchObject({
        code: 'permission-denied',
      });
      await expect(getDocs(collection(who, 'contentEvents'))).rejects.toMatchObject({
        code: 'permission-denied',
      });
      await expect(setDoc(doc(who, 'meta/content'), {})).rejects.toMatchObject({
        code: 'permission-denied',
      });
    }
  });
});
