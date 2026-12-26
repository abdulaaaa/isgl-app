import {
  MAX_SAME_DAY_VISITS,
  localDate,
  memberActionSchema,
  type Fob,
  type FobRequest,
  type MemberAction,
} from '../../../shared/fobs';
import type { MemberReplies } from '../../../shared/fobReplies';
import { handleMember, type Member, type MemberDeps } from './member';
import { memoryFobStore } from './memoryStore.testutil';
import { personKey } from './store';

// Noon on 2026-12-24 at the masjid.
const NOW = Date.parse('2026-12-24T17:00:00Z');
const TODAY = '2026-12-24';
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const PIN = '1111';

const amina: Member = {
  uid: 'uAmina',
  email: ' Amina@Example.com ',
  emailVerified: true,
  name: 'Amina Example',
  visitor: false,
};
const bilal: Member = {
  uid: 'uBilal',
  email: 'bilal@example.com',
  emailVerified: true,
  name: 'Bilal Sample',
  visitor: false,
};
/** The same person as Amina, signed in with an emailed code. */
const visitor: Member = { ...amina, uid: 'visitor-1', name: '', visitor: true };

const schedule = (extra: object = {}) => ({
  schedules: {
    s1: { active: true, pin: PIN, kind: 'range', start: NOW - HOUR, end: NOW + 30 * DAY, ...extra },
  },
});

function request(id: string, patch: Partial<FobRequest> = {}): FobRequest {
  return {
    id,
    uid: amina.uid,
    kind: 'permanent',
    status: 'pending',
    name: 'Amina Example',
    email: 'amina@example.com',
    phone: '765-555-0101',
    reason: 'new',
    note: '',
    visitStart: null,
    visitEnd: null,
    partySize: null,
    purpose: null,
    message: null,
    fobKey: null,
    numberMissing: false,
    isTest: false,
    source: 'app',
    portalId: null,
    appManaged: true,
    createdAt: NOW - 100 * DAY,
    updatedAt: NOW - 100 * DAY,
    ...patch,
  };
}

const visit = (id: string, patch: Partial<FobRequest> = {}) =>
  request(id, {
    kind: 'visit',
    status: 'approved',
    reason: null,
    visitStart: TODAY,
    visitEnd: TODAY,
    partySize: 2,
    purpose: 'Prayer',
    ...patch,
  });

function fob(requestId: string, patch: Partial<Fob> = {}): Fob {
  return {
    number: '0042',
    status: 'ready',
    uid: amina.uid,
    holderName: 'Amina Example',
    holderEmail: 'amina@example.com',
    holderPhone: '765-555-0101',
    requestId,
    otherRequestIds: [],
    issuedAt: null,
    expiresAt: null,
    doorUpdate: { state: 'none', by: null, at: null },
    updatedAt: NOW - 100 * DAY,
    ...patch,
  };
}

function setup(over: Partial<MemberDeps> = {}) {
  const mem = memoryFobStore();
  const clock = { now: NOW };
  const deps: MemberDeps = {
    store: mem.store,
    now: () => clock.now,
    readPinDirectory: jest.fn(async () => schedule()),
    portalAccess: jest.fn(async () => null),
    forgetServices: jest.fn(async () => {}),
    deleteAuthUser: jest.fn(async () => {}),
    ...over,
  };
  const call = <A extends MemberAction>(action: A, member: Member = amina) =>
    handleMember(deps, member, action) as Promise<MemberReplies[A['action']]>;
  const put = (...rs: FobRequest[]) => rs.forEach((r) => mem.seed(`fobRequests/${r.id}`, r));
  const putFob = (key: string, f: Fob) => mem.seed(`fobs/${key}`, f);
  const req = (id: string) => mem.get<FobRequest>(`fobRequests/${id}`);
  const getFob = (key: string) => mem.get<Fob>(`fobs/${key}`);
  const events = () => mem.allEvents().map((e) => [e.type, e.requestId, e.actorName]);
  const dump = async () =>
    JSON.stringify([
      await mem.store.allRequests(),
      await mem.store.allFobs(),
      mem.allEvents(),
      mem.blocks(),
    ]);
  return { mem, deps, clock, call, put, putFob, req, getFob, events, dump };
}

const home = { action: 'home' } as const;
const askFob = {
  action: 'requestFob',
  name: 'Amina Example',
  phone: '765-555-0101',
  gender: 'female',
  reason: 'new',
} as const;
const askVisit = (visitStart = TODAY, visitEnd = visitStart) =>
  ({
    action: 'requestVisit',
    name: 'Amina Example',
    phone: '765-555-0101',
    visitStart,
    visitEnd,
    partySize: 2,
    purpose: 'Prayer',
  }) as const;
const on = <A extends 'cancelRequest' | 'confirmPickup' | 'reportLost' | 'viewPin'>(
  action: A,
  requestId = 'r1',
) => ({ action, requestId });
const erase = { action: 'deleteAccount', confirm: 'DELETE' } as const;

const everyAction: MemberAction[] = [
  home,
  askFob,
  askVisit(),
  on('cancelRequest'),
  on('confirmPickup'),
  on('reportLost'),
  on('viewPin'),
  erase,
];

describe('who may call', () => {
  it.each(everyAction)('$action needs a verified email', async (action) => {
    for (const member of [
      { ...amina, emailVerified: false },
      { ...amina, email: '' },
      { ...amina, email: '   ' },
    ]) {
      const t = setup();
      t.put(request('r1'));
      await expect(t.call(action, member)).rejects.toMatchObject({ code: 'unverified-email' });
      expect(t.mem.writes()).toBe(0);
      expect(t.deps.forgetServices).not.toHaveBeenCalled();
      expect(t.deps.deleteAuthUser).not.toHaveBeenCalled();
    }
  });

  it('never takes the caller from the payload', () => {
    for (const action of everyAction) {
      expect(memberActionSchema.safeParse(action).success).toBe(true);
      for (const extra of [{ uid: 'uBilal' }, { email: 'bilal@example.com' }]) {
        expect(memberActionSchema.safeParse({ ...action, ...extra }).success).toBe(false);
      }
    }
  });

  it.each(['cancelRequest', 'confirmPickup', 'reportLost', 'viewPin'] as const)(
    "%s treats someone else's request like a missing one",
    async (action) => {
      const others = [
        request('r1', { status: 'ready', uid: bilal.uid, fobKey: '42' }),
        visit('r1', { uid: bilal.uid }),
        // Same email, but linked to another account.
        request('r1', { status: 'active', uid: bilal.uid }),
        // Not linked yet, and one that must never be linked again.
        request('r1', { status: 'active', uid: null }),
        request('r1', { status: 'active', uid: null, accountDeleted: true }),
      ];
      for (const other of others) {
        const t = setup();
        t.put(other);
        t.putFob('42', fob('r1', { uid: other.uid }));
        await expect(t.call(on(action))).rejects.toMatchObject({ code: 'not-found' });
        expect(t.mem.writes()).toBe(0);
        expect(t.deps.readPinDirectory).not.toHaveBeenCalled();
      }
      const t = setup();
      await expect(t.call(on(action, 'nothing'))).rejects.toMatchObject({ code: 'not-found' });
      expect(t.mem.writes()).toBe(0);
    },
  );
});

describe('home', () => {
  it('returns safe views of own requests, newest first', async () => {
    const t = setup();
    t.put(
      request('r1', {
        status: 'active',
        fobKey: '42',
        source: 'portal',
        portalId: 'SECRET-PORTAL',
        createdAt: NOW - 2 * DAY,
      }),
      visit('r2', { message: 'Welcome', createdAt: NOW - DAY }),
      request('r3', { uid: bilal.uid, email: 'bilal@example.com', name: 'Bilal Sample' }),
    );
    t.putFob('42', fob('r1', { status: 'active', issuedAt: NOW - DAY, expiresAt: '2026-12-01' }));
    const reply = await t.call(home);
    expect(reply.requests.map((r) => r.id)).toEqual(['r2', 'r1']);
    expect(reply.requests[1]).toEqual({
      id: 'r1',
      kind: 'permanent',
      status: 'expired',
      reason: 'new',
      note: '',
      visitStart: null,
      visitEnd: null,
      partySize: null,
      purpose: null,
      message: null,
      createdAt: NOW - 2 * DAY,
      updatedAt: NOW - 100 * DAY,
      fob: { number: '0042', issuedAt: NOW - DAY, expiresAt: '2026-12-01' },
      numberMissing: false,
    });
    expect(reply.isManager).toBe(false);
    expect(JSON.stringify(reply)).not.toMatch(/Bilal|bilal|uAmina|SECRET|portal|example\.com/);
    expect(t.mem.writes()).toBe(0);
  });

  it('hides a fob that now belongs to another request', async () => {
    const t = setup();
    t.put(request('r1', { status: 'returned', fobKey: '42' }));
    t.putFob('42', fob('r9', { uid: bilal.uid, holderName: 'Bilal Sample' }));
    const reply = await t.call(home);
    expect(reply.requests[0]?.fob).toBeNull();
  });

  it('says whether the caller is a manager', async () => {
    const t = setup({
      portalAccess: async (uid) => (uid === amina.uid ? { active: true, keyFob: true } : null),
    });
    expect(await t.call(home)).toMatchObject({ isManager: true, managerAreas: ['fobs'] });
    expect(await t.call(home, bilal)).toMatchObject({ isManager: false, managerAreas: [] });
  });

  it('keeps the fobs row from managers of other areas', async () => {
    const t = setup({ portalAccess: async () => ({ active: true, maintenance: true }) });
    expect(await t.call(home)).toMatchObject({
      isManager: false,
      managerAreas: ['maintenance'],
    });
  });

  it('takes the profile from the latest non-empty values, else the token', async () => {
    const t = setup();
    expect((await t.call(home)).profile).toEqual({
      name: 'Amina Example',
      phone: '',
      gender: null,
    });
    t.put(
      request('r1', { name: 'Old Name', phone: '765-555-0102', gender: 'female', createdAt: 1 }),
      request('r2', { name: 'New Name', phone: '', createdAt: 2 }),
    );
    expect((await t.call(home)).profile).toEqual({
      name: 'New Name',
      phone: '765-555-0102',
      gender: 'female',
    });
  });

  it.each([
    ['today', visit('r1'), 'r1'],
    ['pending', visit('r1', { status: 'pending' }), null],
    ['later', visit('r1', { visitStart: '2026-12-25', visitEnd: '2026-12-26' }), null],
    ['over', visit('r1', { visitStart: '2026-12-22', visitEnd: '2026-12-23' }), null],
  ])('offers the PIN for a visit that is %s', async (_, r, expected) => {
    const t = setup();
    t.put(r);
    expect((await t.call(home)).canViewPinToday).toBe(expected);
    expect(t.deps.readPinDirectory).not.toHaveBeenCalled();
  });

  it('does not offer the PIN to a blocked member', async () => {
    const t = setup();
    t.put(visit('r1'));
    t.mem.seed(`fobBlocks/${personKey(amina.email)}`, { by: 'A Manager', at: 1 });
    expect((await t.call(home)).canViewPinToday).toBeNull();
  });

  it('links old records by verified email once, without taking them over', async () => {
    const t = setup();
    t.put(
      request('r1', { uid: null, status: 'active', fobKey: '42', appManaged: false }),
      request('r2', { uid: null, status: 'returned', fobKey: '43', appManaged: false }),
      request('rTest', { uid: null, isTest: true }),
      request('rGone', { uid: null, status: 'active', accountDeleted: true }),
      request('rBilal', { uid: null, email: 'bilal@example.com' }),
    );
    t.putFob('42', fob('r1', { uid: null, status: 'active' }));
    t.putFob('43', fob('rBilal', { uid: null }));
    const reply = await t.call(home);
    expect(reply.requests.map((r) => r.id).sort()).toEqual(['r1', 'r2']);
    expect(reply.requests.find((r) => r.id === 'r1')?.fob?.number).toBe('0042');
    expect(t.req('r1')).toEqual(
      request('r1', { status: 'active', fobKey: '42', appManaged: false }),
    );
    expect(t.getFob('42')?.uid).toBe(amina.uid);
    expect(t.getFob('43')?.uid).toBeNull();
    for (const id of ['rTest', 'rGone', 'rBilal']) expect(t.req(id)?.uid).toBeNull();
    expect(t.events().sort()).toEqual([
      ['linked', 'r1', 'Member'],
      ['linked', 'r2', 'Member'],
    ]);
    const writes = t.mem.writes();
    await t.call(home);
    expect(t.mem.writes()).toBe(writes);
  });
});

describe('requestFob', () => {
  it('creates a pending request under the token email', async () => {
    const t = setup();
    const reply = await t.call({ ...askFob, note: 'Thank you' });
    expect(reply.request).toMatchObject({
      kind: 'permanent',
      status: 'pending',
      reason: 'new',
      note: 'Thank you',
      fob: null,
    });
    expect(t.req(reply.request.id)).toMatchObject({
      uid: amina.uid,
      email: 'amina@example.com',
      name: 'Amina Example',
      phone: '765-555-0101',
      gender: 'female',
      source: 'app',
      appManaged: true,
      isTest: false,
      createdAt: NOW,
    });
    expect(t.events()).toEqual([['created', reply.request.id, 'Member']]);
    expect(JSON.stringify(reply)).not.toMatch(/uAmina|example\.com/);
  });

  it.each([
    ['pending', 'new', {}],
    ['ready', 'lost', {}],
    ['pending', 'lost', { uid: null }],
    ['active', 'new', {}],
    ['active', 'new', { uid: null }],
  ] as const)('refuses reason %s/%s as already open (%o)', async (status, reason, patch) => {
    const t = setup();
    t.put(request('r1', { status, ...patch }));
    await expect(t.call({ ...askFob, reason })).rejects.toMatchObject({ code: 'already-open' });
    expect(t.mem.writes()).toBe(0);
  });

  it('allows a new request when the active fob has expired', async () => {
    const t = setup();
    t.put(request('r1', { status: 'active', fobKey: '42' }));
    t.putFob('42', fob('r1', { status: 'active', expiresAt: '2026-12-23' }));
    await t.call(askFob);
    expect(t.req('r1')?.status).toBe('active');
  });

  it('ignores records of a deleted account with the same email', async () => {
    const t = setup();
    t.put(request('r1', { uid: null, status: 'active', accountDeleted: true }));
    await t.call({ ...askFob, reason: 'lost' });
    expect(t.req('r1')?.status).toBe('active');
  });

  it('marks the active fob lost when replacing a lost one', async () => {
    const t = setup();
    t.put(request('r1', { status: 'active', fobKey: '42', appManaged: false }));
    t.putFob('42', fob('r1', { status: 'active' }));
    const reply = await t.call({ ...askFob, reason: 'lost' });
    expect(t.req('r1')).toMatchObject({ status: 'lost', appManaged: true, updatedAt: NOW });
    expect(t.getFob('42')).toMatchObject({ status: 'lost', doorUpdate: { state: 'needed' } });
    expect(t.events().sort()).toEqual([
      ['created', reply.request.id, 'Member'],
      ['lost', 'r1', 'Member'],
    ]);
  });

  it('creates one request when called twice at once', async () => {
    const t = setup();
    const results = await Promise.allSettled([t.call(askFob), t.call(askFob)]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(results.find((r) => r.status === 'rejected')).toMatchObject({
      reason: { code: 'already-open' },
    });
    expect(await t.mem.store.allRequests()).toHaveLength(1);
    expect(t.mem.allEvents()).toHaveLength(1);
  });
});

describe('requestVisit', () => {
  it.each(['2026-12-23', '2027-02-23'])('refuses a start on %s', async (date) => {
    const t = setup();
    await expect(t.call(askVisit(date))).rejects.toMatchObject({ code: 'not-today' });
    expect(t.mem.writes()).toBe(0);
  });

  it("uses the masjid's today, not UTC's", async () => {
    const t = setup();
    t.clock.now = Date.parse('2026-12-25T03:00:00Z');
    expect((await t.call(askVisit(TODAY))).request.status).toBe('approved');
  });

  it('approves a same-day visit at once', async () => {
    const t = setup();
    const reply = await t.call(askVisit());
    expect(reply).toMatchObject({ needsApproval: false, request: { status: 'approved' } });
    expect(t.req(reply.request.id)).toMatchObject({
      uid: amina.uid,
      email: 'amina@example.com',
      kind: 'visit',
      reason: null,
      partySize: 2,
      purpose: 'Prayer',
      appManaged: true,
    });
    expect(t.events()).toEqual([
      ['created', reply.request.id, 'Member'],
      ['approved', reply.request.id, 'Automatic'],
    ]);
  });

  it.each([
    ['2026-12-25', '2026-12-25'],
    [TODAY, '2026-12-25'],
    ['2027-02-22', '2027-02-22'],
  ])('keeps %s to %s pending', async (start, end) => {
    const t = setup();
    const reply = await t.call(askVisit(start, end));
    expect(reply).toMatchObject({ needsApproval: true, request: { status: 'pending' } });
    expect(t.events()).toEqual([['created', reply.request.id, 'Member']]);
  });

  const allow = (t: ReturnType<typeof setup>, ...daysAgo: number[]) =>
    t.mem.seed(`fobState/visits-${personKey(amina.email)}`, {
      dates: daysAgo.map((d) => localDate(new Date(NOW - d * DAY))),
    });

  it('sends the visit after the last allowed one to a manager', async () => {
    const t = setup();
    for (let i = 0; i < MAX_SAME_DAY_VISITS; i++) {
      const { request: r, needsApproval } = await t.call(askVisit());
      expect(needsApproval).toBe(false);
      await t.call({ action: 'cancelRequest', requestId: r.id });
    }
    const reply = await t.call(askVisit());
    expect(reply).toMatchObject({ needsApproval: true, request: { status: 'pending' } });
  });

  it('forgets visits older than the window', async () => {
    const t = setup();
    allow(t, 30, 29, 2);
    expect((await t.call(askVisit())).needsApproval).toBe(false);
    const u = setup();
    allow(u, 29, 10, 2);
    expect((await u.call(askVisit())).needsApproval).toBe(true);
  });

  it('keeps the limit and the block when someone deletes their account and returns', async () => {
    const t = setup();
    const again: Member = { ...amina, uid: 'uAminaAgain' };
    allow(t, 1, 2, 3);
    await t.call({ action: 'deleteAccount', confirm: 'DELETE' });
    const reply = await t.call(askVisit(), again);
    expect(reply.needsApproval).toBe(true);
    await t.call({ action: 'cancelRequest', requestId: reply.request.id }, again);
    t.mem.seed(`fobBlocks/${personKey(amina.email)}`, { by: 'A Manager', at: 1 });
    await expect(t.call(askVisit(), again)).rejects.toMatchObject({ code: 'blocked' });
    expect(JSON.stringify(t.mem.get(`fobState/visits-${personKey(amina.email)}`))).not.toMatch(
      /amina/i,
    );
  });

  it.each([
    ['a pending visit', visit('v1', { status: 'pending', visitStart: '2027-01-10' })],
    ['an overlapping approved visit', visit('v1', { visitStart: '2026-12-20' })],
    ['an unlinked one', visit('v1', { uid: null })],
  ])('refuses with %s', async (_, existing) => {
    const t = setup();
    t.put(existing);
    await expect(t.call(askVisit())).rejects.toMatchObject({ code: 'already-open' });
    expect(t.mem.writes()).toBe(0);
  });

  it('allows a visit that does not overlap an approved one', async () => {
    const t = setup();
    t.put(visit('v1', { visitStart: '2026-12-28', visitEnd: '2026-12-29' }));
    await expect(t.call(askVisit())).resolves.toBeDefined();
  });

  it('refuses a blocked member', async () => {
    const t = setup();
    t.mem.seed(`fobBlocks/${personKey(amina.email)}`, { by: 'A Manager', at: 1 });
    await expect(t.call(askVisit())).rejects.toMatchObject({ code: 'blocked' });
    expect(t.mem.writes()).toBe(0);
  });
});

describe('cancelRequest', () => {
  it.each([request('r1'), visit('r1'), visit('r1', { status: 'pending' })])(
    'cancels a $kind request that is $status',
    async (r) => {
      const t = setup();
      t.put(r);
      const reply = await t.call(on('cancelRequest'));
      expect(reply.request.status).toBe('cancelled');
      expect(t.req('r1')).toMatchObject({ status: 'cancelled', updatedAt: NOW });
      expect(t.events()).toEqual([['cancelled', 'r1', 'Member']]);
    },
  );

  it('releases the fob that was waiting for pickup', async () => {
    const t = setup();
    t.put(request('r1', { status: 'ready', fobKey: '42' }));
    t.putFob('42', fob('r1'));
    const reply = await t.call(on('cancelRequest'));
    expect(reply.request.fob).toBeNull();
    expect(t.req('r1')?.fobKey).toBeNull();
    expect(t.getFob('42')).toBeNull();
  });

  it("leaves another request's fob alone", async () => {
    const t = setup();
    t.put(request('r1', { status: 'ready', fobKey: '42' }));
    t.putFob('42', fob('r9', { uid: bilal.uid }));
    await t.call(on('cancelRequest'));
    expect(t.getFob('42')).not.toBeNull();
  });

  it.each(['active', 'returned', 'cancelled'] as const)('refuses when %s', async (status) => {
    const t = setup();
    t.put(request('r1', { status }));
    await expect(t.call(on('cancelRequest'))).rejects.toMatchObject({ code: 'wrong-status' });
    expect(t.mem.writes()).toBe(0);
  });
});

describe('confirmPickup', () => {
  it('activates the request and fob', async () => {
    const t = setup();
    t.put(request('r1', { status: 'ready', fobKey: '42' }));
    t.putFob('42', fob('r1'));
    const reply = await t.call(on('confirmPickup'));
    expect(reply.request).toMatchObject({ status: 'active', fob: { issuedAt: NOW } });
    expect(t.req('r1')?.status).toBe('active');
    expect(t.getFob('42')).toMatchObject({ status: 'active', issuedAt: NOW });
    expect(t.events()).toEqual([['pickedUp', 'r1', 'Member']]);
  });

  it('changes only the request when the number is missing', async () => {
    const t = setup();
    t.put(request('r1', { status: 'ready', numberMissing: true }));
    const reply = await t.call(on('confirmPickup'));
    expect(reply.request).toMatchObject({ status: 'active', fob: null, numberMissing: true });
  });

  it.each([
    request('r1'),
    request('r1', { status: 'active' }),
    request('r1', { status: 'lost' }),
    visit('r1'),
  ])('refuses a $kind request that is $status', async (r) => {
    const t = setup();
    t.put(r);
    await expect(t.call(on('confirmPickup'))).rejects.toMatchObject({ code: 'wrong-status' });
    expect(t.mem.writes()).toBe(0);
  });
});

describe('reportLost', () => {
  it.each(['active', 'ready'] as const)('marks a fob that is %s lost', async (status) => {
    const t = setup();
    t.put(request('r1', { status, fobKey: '42' }));
    t.putFob('42', fob('r1', { status }));
    const reply = await t.call(on('reportLost'));
    expect(reply.request.status).toBe('lost');
    expect(t.getFob('42')).toMatchObject({ status: 'lost', doorUpdate: { state: 'needed' } });
    expect(t.events()).toEqual([['lost', 'r1', 'Member']]);
  });

  it.each([request('r1'), request('r1', { status: 'returned' }), visit('r1')])(
    'refuses a $kind request that is $status',
    async (r) => {
      const t = setup();
      t.put(r);
      await expect(t.call(on('reportLost'))).rejects.toMatchObject({ code: 'wrong-status' });
      expect(t.mem.writes()).toBe(0);
    },
  );
});

describe('viewPin', () => {
  const view = on('viewPin');
  const endOfToday = Date.parse('2026-12-25T05:00:00Z');

  it('gives the PIN, valid no longer than the last visit day', async () => {
    const t = setup();
    t.put(visit('r1'));
    expect(await t.call(view)).toEqual({ pin: PIN, validUntil: endOfToday });
    expect(t.events()).toEqual([['pinViewed', 'r1', 'Member']]);
    expect(t.mem.allEvents()[0]?.note).toBeNull();
    expect(t.req('r1')).toEqual(visit('r1'));
    expect(await t.dump()).not.toContain(PIN);
  });

  it('gives an earlier schedule end as it is', async () => {
    const t = setup({ readPinDirectory: async () => schedule({ end: NOW + HOUR }) });
    t.put(visit('r1'));
    expect((await t.call(view)).validUntil).toBe(NOW + HOUR);
  });

  it('records every view, and never the PIN', async () => {
    const t = setup();
    t.put(visit('r1'));
    await Promise.all([t.call(view), t.call(view)]);
    t.clock.now = NOW + 1000;
    await t.call(view);
    expect(t.mem.allEvents()).toHaveLength(3);
    expect(await t.dump()).not.toContain(PIN);
  });

  it.each([
    ['needs-approval', visit('r1', { status: 'pending' })],
    ['wrong-status', visit('r1', { status: 'cancelled' })],
    ['wrong-status', visit('r1', { status: 'revoked' })],
    ['wrong-status', visit('r1', { visitStart: '2026-12-23', visitEnd: '2026-12-23' })],
    ['wrong-status', request('r1', { status: 'active' })],
    ['not-today', visit('r1', { visitStart: '2026-12-25', visitEnd: '2026-12-25' })],
  ])('refuses with %s without reading the PIN', async (code, r) => {
    const t = setup();
    t.put(r);
    await expect(t.call(view)).rejects.toMatchObject({ code });
    expect(t.deps.readPinDirectory).not.toHaveBeenCalled();
    expect(t.mem.writes()).toBe(0);
  });

  it('refuses a blocked member without reading the PIN', async () => {
    const t = setup();
    t.put(visit('r1'));
    t.mem.seed(`fobBlocks/${personKey(amina.email)}`, { by: 'A Manager', at: 1 });
    await expect(t.call(view)).rejects.toMatchObject({ code: 'blocked' });
    expect(t.deps.readPinDirectory).not.toHaveBeenCalled();
    expect(t.mem.writes()).toBe(0);
  });

  it('checks again after reading the PIN', async () => {
    const t = setup({
      readPinDirectory: async () => {
        t.mem.seed(`fobBlocks/${personKey(amina.email)}`, { by: 'A Manager', at: 1 });
        return schedule();
      },
    });
    t.put(visit('r1'));
    await expect(t.call(view)).rejects.toMatchObject({ code: 'blocked' });
    expect(t.mem.writes()).toBe(0);
  });

  it.each([
    ['none', async () => ({ schedules: {} })],
    [
      'conflicting',
      async () => ({
        schedules: {
          ...schedule().schedules,
          s2: { active: true, pin: '2222', kind: 'range', start: NOW - HOUR, end: NOW + HOUR },
        },
      }),
    ],
    [
      'unreadable',
      async () => {
        throw new Error(`upstream said ${PIN}`);
      },
    ],
  ])('says there is no PIN when the schedules are %s', async (_, readPinDirectory) => {
    const t = setup({ readPinDirectory });
    t.put(visit('r1'));
    const error = await t.call(view).catch((e: unknown) => e);
    expect(error).toMatchObject({ code: 'no-pin-now', message: 'no-pin-now' });
    expect((error as Error).cause).toBeUndefined();
    expect(t.mem.writes()).toBe(0);
  });
});

describe('deleteAccount', () => {
  it('removes the gender with the other details', async () => {
    const t = setup();
    const { request: r } = await t.call(askFob);
    expect(t.req(r.id)).toMatchObject({ gender: 'female' });
    await t.call(erase);
    expect(t.req(r.id)).toMatchObject({ name: '', gender: null });
  });

  const contact = /Amina|amina|765-555|uAmina/;

  function withHistory(over: Partial<MemberDeps> = {}) {
    const t = setup(over);
    t.put(
      request('rReady', { status: 'ready', fobKey: '1', note: 'Amina note' }),
      visit('rVisit', { uid: null, message: 'Hi Amina' }),
      request('rPending', { status: 'pending' }),
      request('rOld', { status: 'lost', fobKey: '2', appManaged: false }),
      request('rActive', { status: 'active', fobKey: '3', appManaged: false }),
      request('rBilal', {
        uid: bilal.uid,
        email: 'bilal@example.com',
        name: 'Bilal Sample',
        phone: '765-555-0199',
      }),
    );
    t.putFob('1', fob('rReady'));
    t.putFob(
      '2',
      fob('rOld', { status: 'lost', doorUpdate: { state: 'needed', by: null, at: null } }),
    );
    t.putFob('3', fob('rActive', { status: 'active' }));
    t.mem.seed(`fobBlocks/${personKey(amina.email)}`, { by: 'A Manager', at: 1 });
    return t;
  }

  it('cancels and scrubs, but keeps track of a fob still held', async () => {
    const t = withHistory();
    const bilalBefore = t.req('rBilal');
    expect(await t.call(erase)).toEqual({ deleted: true });
    for (const [id, status] of [
      ['rReady', 'cancelled'],
      ['rVisit', 'cancelled'],
      ['rPending', 'cancelled'],
      ['rOld', 'lost'],
    ] as const) {
      expect(t.req(id)).toMatchObject({ status, uid: null, appManaged: true });
      expect(JSON.stringify(t.req(id))).not.toMatch(contact);
    }
    expect(t.getFob('1')).toBeNull();
    expect(t.req('rReady')?.fobKey).toBeNull();
    expect(t.getFob('2')).toMatchObject({ status: 'lost', doorUpdate: { state: 'needed' } });
    expect(JSON.stringify(t.getFob('2'))).not.toMatch(contact);
    expect(t.req('rActive')).toMatchObject({
      status: 'active',
      uid: null,
      accountDeleted: true,
      email: 'amina@example.com',
    });
    expect(t.getFob('3')).toMatchObject({
      uid: null,
      holderName: 'Amina Example',
      holderEmail: 'amina@example.com',
      holderPhone: '765-555-0101',
    });
    expect(t.req('rBilal')).toEqual(bilalBefore);
    expect(
      t
        .events()
        .map((e) => e[1])
        .sort(),
    ).toEqual(['rActive', 'rOld', 'rPending', 'rReady', 'rVisit']);
    for (const e of t.mem.allEvents()) {
      expect(e).toMatchObject({
        type: 'deletedMember',
        actorUid: null,
        actorName: 'Deleted member',
        note: null,
      });
    }
    expect(t.mem.blocks()).toEqual([personKey(amina.email)]);
    expect(t.deps.forgetServices).toHaveBeenCalledWith({
      uid: amina.uid,
      email: 'amina@example.com',
      emailVerified: true,
    });
    expect(t.deps.deleteAuthUser).toHaveBeenCalledWith(amina.uid);
  });

  it('never links the held fob again', async () => {
    const t = withHistory();
    await t.call(erase);
    const writes = t.mem.writes();
    const reply = await t.call(home, { ...amina, uid: 'uNew' });
    expect(reply.requests).toEqual([]);
    expect(t.mem.writes()).toBe(writes);
  });

  it('can be retried when the sign-in could not be deleted', async () => {
    const deleteAuthUser = jest
      .fn<Promise<void>, [string]>()
      .mockRejectedValueOnce(new Error('auth down'))
      .mockResolvedValue(undefined);
    const t = withHistory({ deleteAuthUser });
    await expect(t.call(erase)).rejects.toThrow('auth down');
    const writes = t.mem.writes();
    expect(await t.call(erase)).toEqual({ deleted: true });
    expect(t.mem.writes()).toBe(writes);
    expect(deleteAuthUser).toHaveBeenCalledTimes(2);
  });

  it('refuses someone on the managers list, and clears a former manager\u2019s details', async () => {
    const path = `fobManagers/${personKey('amina@example.com')}`;
    const listed = {
      email: 'amina@example.com',
      name: 'Amina Example',
      role: 'manager',
      active: true,
      by: 'Lead Example',
      at: NOW,
    };
    const t = withHistory();
    t.mem.seed(path, listed);
    await expect(t.call(erase)).rejects.toMatchObject({ code: 'manager-account' });
    expect(t.mem.writes()).toBe(0);
    t.mem.seed(path, { ...listed, active: false });
    await t.call(erase);
    expect(t.mem.get(path)).toBeNull();
  });

  it('refuses a listed manager of another area', async () => {
    const t = withHistory();
    t.mem.seed(`fobManagers/${personKey('amina@example.com')}`, {
      email: 'amina@example.com',
      name: 'Amina Example',
      role: 'manager',
      areas: ['feedback'],
      active: true,
      by: 'Lead Example',
      at: NOW,
    });
    await expect(t.call(erase)).rejects.toMatchObject({ code: 'manager-account' });
    expect(t.mem.writes()).toBe(0);
  });

  it('refuses a portal manager and changes nothing', async () => {
    const t = withHistory({ portalAccess: async () => ({ active: false }) });
    await expect(t.call(erase)).rejects.toMatchObject({ code: 'manager-account' });
    expect(t.mem.writes()).toBe(0);
    expect(t.deps.deleteAuthUser).not.toHaveBeenCalled();
  });
});

describe('repeat portal records of one fob', () => {
  const repeats = () => {
    const t = setup();
    const row = { source: 'portal', appManaged: false, status: 'active', fobKey: '42' } as const;
    t.put(request('main', row), request('extra', { ...row, createdAt: NOW - DAY }));
    t.putFob('42', fob('main', { status: 'active', otherRequestIds: ['extra'] }));
    return t;
  };

  it('are shown once', async () => {
    expect((await repeats().call(home)).requests.map((r) => r.id)).toEqual(['main']);
  });

  it('losing the fob marks the real one, and a new one can then be asked for', async () => {
    const t = repeats();
    const { request: asked } = await t.call({ ...askFob, reason: 'lost' });
    expect(t.getFob('42')).toMatchObject({ status: 'lost', doorUpdate: { state: 'needed' } });
    await t.call({ action: 'cancelRequest', requestId: asked.id });
    await expect(t.call(askFob)).resolves.toBeDefined();
  });

  it('cancelling before pickup closes them all', async () => {
    const t = setup();
    const row = { source: 'portal', status: 'ready', fobKey: '42' } as const;
    t.put(request('main', row), request('extra', row));
    t.putFob('42', fob('main', { otherRequestIds: ['extra'] }));
    await t.call({ action: 'cancelRequest', requestId: 'main' });
    expect(t.getFob('42')).toBeNull();
    for (const id of ['main', 'extra']) {
      expect(t.req(id)).toMatchObject({ status: 'cancelled', fobKey: null });
    }
  });
});

describe('signed in with an emailed code', () => {
  it('visits like anyone else, with the same limits', async () => {
    const t = setup();
    const { request: r, needsApproval } = await t.call(askVisit(), visitor);
    expect(needsApproval).toBe(false);
    expect(await t.call(on('viewPin', r.id), visitor)).toMatchObject({ pin: PIN });
    t.mem.seed(`fobBlocks/${personKey('amina@example.com')}`, { by: 'x', at: NOW });
    await expect(t.call(on('viewPin', r.id), visitor)).rejects.toThrow('blocked');
  });

  it('shares the same-day limit with the Google account of that address', async () => {
    const t = setup();
    for (let i = 0; i < MAX_SAME_DAY_VISITS; i++) {
      const { request: r } = await t.call(askVisit(), amina);
      await t.call(on('cancelRequest', r.id), amina);
    }
    expect((await t.call(askVisit(), visitor)).needsApproval).toBe(true);
  });

  it('sees and takes nothing of the Google account or old records with that address', async () => {
    const t = setup();
    t.put(request('mine'), request('old', { uid: null, source: 'portal' }));
    const reply = await t.call(home, visitor);
    expect(reply).toMatchObject({
      requests: [],
      profile: { name: '', phone: '' },
      visitorEmail: 'amina@example.com',
    });
    expect(t.req('old')!.uid).toBeNull();
    await expect(t.call(on('cancelRequest', 'mine'), visitor)).rejects.toThrow('not-found');
  });

  it.each([askFob, on('confirmPickup'), on('reportLost')])('has no key fobs: %j', async (a) => {
    const t = setup();
    t.put(request('r1', { uid: visitor.uid, status: 'active' }));
    await expect(t.call(a, visitor)).rejects.toThrow('google-needed');
  });

  it('is never a manager, whatever either list says', async () => {
    const lead = { active: true, role: 'Super Admin', name: 'A', email: 'amina@example.com' };
    const t = setup({ portalAccess: async () => lead });
    t.mem.seed(`fobManagers/${personKey('amina@example.com')}`, {
      email: 'amina@example.com',
      name: 'Amina',
      role: 'lead',
      active: true,
      by: 'x',
      at: NOW,
    });
    expect(await t.call(home, visitor)).toMatchObject({ managerAreas: [], isLead: false });
  });

  it('deletes only what was sent with the code sign-in', async () => {
    const t = setup();
    const key = `fobManagers/${personKey('amina@example.com')}`;
    // Someone whose access was removed: without this record the portal would decide again.
    const removed = { email: 'a@b.c', name: 'A', role: 'manager', active: false, by: 'x', at: NOW };
    t.mem.seed(key, removed);
    t.put(request('mine'), request('old', { uid: null }), visit('v1', { uid: visitor.uid }));
    await t.call(erase, visitor);
    expect(t.req('mine')).toEqual(request('mine'));
    expect(t.req('old')).toEqual(request('old', { uid: null }));
    expect(t.req('v1')).toMatchObject({ status: 'cancelled', name: '', email: '' });
    expect(t.mem.get(key)).toEqual(removed);
    expect(t.deps.forgetServices).toHaveBeenCalledWith({
      uid: visitor.uid,
      email: 'amina@example.com',
      emailVerified: false,
    });
    expect(t.deps.deleteAuthUser).toHaveBeenCalledWith(visitor.uid);
  });
});
