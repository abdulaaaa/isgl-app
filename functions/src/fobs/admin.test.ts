import {
  adminActionSchema,
  type AdminAction,
  type Fob,
  type FobRequest,
} from '../../../shared/fobs';
import type {
  DetailReply,
  FobsReply,
  OverviewReply,
  RequestsReply,
  VisitorsReply,
} from '../../../shared/fobReplies';
import { handleAdmin, type AdminDeps } from './admin';
import { memoryFobStore } from './memoryStore.testutil';
import { personKey } from './store';

const NOW = Date.parse('2026-03-10T17:00:00Z');
const TODAY = '2026-03-10';
const BOSS = 'boss';
const boss = { uid: BOSS, email: 'boss@example.com', emailVerified: true };

const request = (id: string, patch: Partial<FobRequest> = {}): FobRequest => ({
  id,
  uid: `uid-${id}`,
  kind: 'permanent',
  status: 'pending',
  name: 'Bilal Example',
  email: `${id}@example.com`,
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
  appManaged: false,
  createdAt: 1000,
  updatedAt: 1000,
  ...patch,
});

const visit = (id: string, patch: Partial<FobRequest> = {}) =>
  request(id, {
    kind: 'visit',
    reason: null,
    visitStart: TODAY,
    visitEnd: '2026-03-12',
    partySize: 2,
    purpose: 'Family visit',
    ...patch,
  });

const fob = (requestId: string, patch: Partial<Fob> = {}): Fob => ({
  number: '100',
  status: 'active',
  uid: `uid-${requestId}`,
  holderName: 'Bilal Example',
  holderEmail: `${requestId}@example.com`,
  holderPhone: '765-555-0101',
  requestId,
  otherRequestIds: [],
  issuedAt: 500,
  expiresAt: null,
  doorUpdate: { state: 'none', by: null, at: null },
  updatedAt: 1000,
  ...patch,
});

function setup(over: Partial<AdminDeps> = {}) {
  const mem = memoryFobStore();
  const notify = jest.fn<Promise<boolean>, Parameters<AdminDeps['notify']>>(async () => true);
  const deps: AdminDeps = {
    store: mem.store,
    now: () => NOW,
    portalAccess: async (uid) =>
      uid === BOSS
        ? { active: true, keyFob: true, role: 'Manager', name: 'Amina Example' }
        : uid === 'uid-staff'
          ? { active: true, role: 'Manager' }
          : null,
    allPortalAccess: async () => null,
    uidForEmail: async (email) => (email === 'member@example.com' ? 'uid-member' : null),
    notify,
    ...over,
  };
  const run = <T = DetailReply>(action: AdminAction) =>
    handleAdmin(deps, boss, adminActionSchema.parse(action)) as Promise<T>;
  const addRequest = (r: FobRequest) => mem.seed(`fobRequests/${r.id}`, r);
  /** A request holding fob `key`, both in the given status. */
  const holding = (
    id: string,
    status: 'ready' | 'active' | 'lost' | 'revoked' | 'returned',
    key = '100',
    r: Partial<FobRequest> = {},
    f: Partial<Fob> = {},
  ) => {
    addRequest(request(id, { status, fobKey: key, ...r }));
    mem.seed(`fobs/${key}`, fob(id, { status, number: key, ...f }));
  };
  const req = (id: string) => mem.get<FobRequest>(`fobRequests/${id}`)!;
  const getFob = (key: string) => mem.get<Fob>(`fobs/${key}`);
  const types = () => mem.allEvents().map((e) => e.type);
  return { ...mem, deps, notify, run, addRequest, holding, req, getFob, types };
}

const samples: Record<AdminAction['action'], AdminAction> = {
  overview: { action: 'overview' },
  list: { action: 'list', view: 'requests' },
  detail: { action: 'detail', requestId: 'r1' },
  approve: { action: 'approve', requestId: 'r1', fobNumber: '200' },
  reject: { action: 'reject', requestId: 'r1', message: 'Not this time' },
  handOver: { action: 'handOver', requestId: 'r1' },
  undoAssign: { action: 'undoAssign', requestId: 'r1' },
  createForPerson: {
    action: 'createForPerson',
    name: 'Carim Example',
    email: 'member@example.com',
    fobNumber: '300',
  },
  setFobNumber: { action: 'setFobNumber', requestId: 'r1', fobNumber: '200' },
  changeFob: { action: 'changeFob', requestId: 'r1', to: 'lost' },
  revokeVisit: { action: 'revokeVisit', requestId: 'r1' },
  setExpiry: { action: 'setExpiry', requestId: 'r1', expiresAt: null },
  confirmDoorUpdate: { action: 'confirmDoorUpdate', requestId: 'r1' },
  addNote: { action: 'addNote', requestId: 'r1', note: 'Called' },
  managers: { action: 'managers' },
  saveManager: {
    action: 'saveManager',
    email: 'new@example.com',
    name: 'New Example',
    role: 'manager',
  },
  removeManager: { action: 'removeManager', email: 'new@example.com' },
  linkMember: { action: 'linkMember', requestId: 'r1', email: 'member@example.com' },
  setBlocked: { action: 'setBlocked', requestId: 'r1', blocked: true },
};

describe('who may act', () => {
  const actions = adminActionSchema.options.map((o) => o.shape.action.value);
  const manager = { active: true, keyFob: true, role: 'Manager', name: 'Amina Example' };
  const refused: [string, unknown][] = [
    ['no role record', null],
    ['inactive', { ...manager, active: false }],
    ['manager without keyFob', { ...manager, keyFob: false }],
    ['System Account', { ...manager, role: 'System Account' }],
  ];

  it('has a sample for every action', () => {
    expect(Object.keys(samples).sort()).toEqual([...actions].sort());
  });

  it('lets in an active manager whose service end has passed', async () => {
    const access = { ...manager, serviceEnd: '2020-01-01' };
    const t = setup({ portalAccess: async () => access });
    await expect(t.run({ action: 'overview' })).resolves.toMatchObject({
      manager: { name: 'Amina Example' },
    });
  });

  const elsewhere = { ...manager, keyFob: false, maintenance: true, email: boss.email };
  const listed = {
    email: boss.email,
    name: 'Amina Example',
    role: 'manager',
    active: true,
    by: 'Lead Example',
    at: 1,
    areas: ['maintenance'],
  };
  refused.push(
    ['maintenance only, by the portal', elsewhere],
    ['maintenance given as a string', { ...manager, keyFob: false, maintenance: 'true' }],
    // The app's list comes first, so the portal's keyFob does not count.
    ['maintenance only, by the app list', manager],
  );

  describe.each(refused)('%s', (label, access) => {
    it.each(actions)('cannot %s', async (action) => {
      const uidForEmail = jest.fn(async () => 'uid-member');
      const t = setup({ portalAccess: async () => access, uidForEmail });
      if (label.endsWith('app list')) t.seed(`fobManagers/${personKey(boss.email)}`, listed);
      t.addRequest(request('r1'));
      const spies = (['newId', 'allRequests', 'allFobs', 'allManagers', 'events'] as const).map(
        (m) => jest.spyOn(t.store, m),
      );
      await expect(handleAdmin(t.deps, boss, samples[action])).rejects.toMatchObject({
        code: 'not-manager',
      });
      spies.forEach((s) => expect(s).not.toHaveBeenCalled());
      expect(uidForEmail).not.toHaveBeenCalled();
      expect(t.writes()).toBe(0);
      expect(t.notify).not.toHaveBeenCalled();
    });
  });
});

describe('reads', () => {
  it('counts without test records', async () => {
    const t = setup();
    t.addRequest(request('p'));
    t.addRequest(request('ptest', { isTest: true }));
    t.addRequest(visit('v'));
    t.addRequest(visit('vtest', { isTest: true }));
    t.holding('rd', 'ready', '1');
    t.holding('lost', 'lost', '2', {}, { doorUpdate: { state: 'needed', by: null, at: null } });
    t.holding('ltest', 'lost', '3', { isTest: true });
    t.holding('expired', 'active', '4', {}, { expiresAt: '2026-03-09' });
    expect(await t.run<OverviewReply>({ action: 'overview' })).toEqual({
      manager: { name: 'Amina Example', role: 'manager' },
      counts: { pending: 1, ready: 1, doorUpdates: 2, visitsPending: 1 },
    });
  });

  it('orders pending, then ready, then the rest newest updated first', async () => {
    const t = setup();
    t.addRequest(request('old-rest', { status: 'rejected', updatedAt: 10 }));
    t.addRequest(request('new-pending', { createdAt: 9 }));
    t.holding('new-ready', 'ready', '1', { createdAt: 8 });
    t.addRequest(request('new-rest', { status: 'cancelled', updatedAt: 20 }));
    t.addRequest(request('old-pending', { createdAt: 2 }));
    t.holding('old-ready', 'ready', '2', { createdAt: 3 });
    t.addRequest(visit('v'));
    const { requests } = await t.run<RequestsReply>({ action: 'list', view: 'requests' });
    expect(requests.map((r) => r.request.id)).toEqual([
      'old-pending',
      'new-pending',
      'old-ready',
      'new-ready',
      'new-rest',
      'old-rest',
    ]);
  });

  it('lists fobs and visitors with what is shown', async () => {
    const t = setup();
    t.holding('e', 'active', '1', {}, { expiresAt: '2026-03-09' });
    t.addRequest(visit('v', { status: 'approved', visitEnd: '2026-03-09' }));
    const { fobs } = await t.run<FobsReply>({ action: 'list', view: 'fobs' });
    expect(fobs).toEqual([
      { key: '1', fob: t.getFob('1'), status: 'expired', doorUpdate: true, requestId: 'e' },
    ]);
    const { visitors } = await t.run<VisitorsReply>({ action: 'list', view: 'visitors' });
    expect(visitors).toEqual([
      { request: t.req('v'), fob: null, status: 'expired', doorUpdate: false },
    ]);
  });

  it('does not show a reused fob on the earlier request', async () => {
    const t = setup();
    t.addRequest(request('old', { status: 'returned', fobKey: '100' }));
    t.holding('new', 'active');
    const reply = await t.run({ action: 'detail', requestId: 'old' });
    expect(reply.row.fob).toBeNull();
    expect(reply.row.status).toBe('returned');
  });

  it('gives events newest first, other requests and block state', async () => {
    const t = setup();
    t.addRequest(request('r1'));
    t.addRequest(visit('same-uid', { uid: 'uid-r1', createdAt: 3000 }));
    t.addRequest(request('same-email', { email: 'r1@example.com', createdAt: 2000 }));
    t.addRequest(request('stranger'));
    await t.run({ action: 'addNote', requestId: 'r1', note: 'first' });
    await t.run({ action: 'addNote', requestId: 'r1', note: 'second' });
    const reply = await t.run({ action: 'setBlocked', requestId: 'r1', blocked: true });
    expect(reply.events.map((e) => e.type)).toEqual(['blocked', 'note', 'note']);
    expect(reply.events.map((e) => e.note)).toEqual([null, 'second', 'first']);
    expect(reply.others).toEqual([
      { id: 'same-uid', kind: 'visit', status: 'pending', createdAt: 3000 },
      { id: 'same-email', kind: 'permanent', status: 'pending', createdAt: 2000 },
    ]);
    expect(reply.blocked).toBe(true);
    expect(reply.canLink).toBe(false);
  });

  it('never matches people by name, empty email or null uid', async () => {
    const t = setup();
    t.addRequest(request('r1', { uid: null, email: '' }));
    t.holding('namesake', 'active', '1', { uid: null, email: '' }, { uid: null, holderEmail: '' });
    const reply = await t.run({ action: 'detail', requestId: 'r1' });
    expect(reply.heldFobs).toEqual([]);
    expect(reply.others).toEqual([]);
    expect(reply.canLink).toBe(true);
  });

  it('lists the other live fobs of the same uid or email', async () => {
    const t = setup();
    t.holding('r1', 'active', '1');
    t.holding('byUid', 'active', '2', {}, { uid: 'uid-r1' });
    t.holding('byEmail', 'ready', '3', {}, { holderEmail: 'r1@example.com' });
    t.holding('back', 'returned', '4', {}, { uid: 'uid-r1' });
    t.holding('gone', 'lost', '5', {}, { uid: 'uid-r1' });
    t.holding('namesake', 'active', '6');
    const reply = await t.run({ action: 'detail', requestId: 'r1' });
    expect(reply.heldFobs).toEqual([
      { key: '2', number: '2' },
      { key: '3', number: '3' },
    ]);
  });
});

describe('approve', () => {
  it('makes a permanent request ready and emails', async () => {
    const t = setup();
    t.addRequest(request('r1'));
    const reply = await t.run({
      action: 'approve',
      requestId: 'r1',
      fobNumber: ' 00-42 ',
      expiresAt: TODAY,
      message: 'Welcome',
    });
    expect(t.req('r1')).toMatchObject({
      status: 'ready',
      fobKey: '42',
      numberMissing: false,
      message: 'Welcome',
      appManaged: true,
      updatedAt: NOW,
    });
    expect(t.getFob('42')).toMatchObject({
      number: '00-42',
      status: 'ready',
      requestId: 'r1',
      uid: 'uid-r1',
      expiresAt: TODAY,
      issuedAt: null,
      doorUpdate: { state: 'none' },
    });
    expect(reply.row.status).toBe('ready');
    expect(t.allEvents()).toEqual([
      expect.objectContaining({
        type: 'approved',
        fobKey: '42',
        actorUid: BOSS,
        actorName: 'Amina Example',
      }),
    ]);
    expect(t.notify).toHaveBeenCalledTimes(1);
    expect(t.notify).toHaveBeenCalledWith(t.req('r1'), 'ready');
  });

  it.each([undefined, 'abc', '000'])('refuses the number %p', async (fobNumber) => {
    const t = setup();
    t.addRequest(request('r1'));
    await expect(t.run({ action: 'approve', requestId: 'r1', fobNumber })).rejects.toMatchObject({
      code: 'bad-number',
    });
    expect(t.writes()).toBe(0);
  });

  it('refuses an expiry in the past', async () => {
    const t = setup();
    t.addRequest(request('r1'));
    await expect(
      t.run({ action: 'approve', requestId: 'r1', fobNumber: '1', expiresAt: '2026-03-09' }),
    ).rejects.toMatchObject({ code: 'wrong-status' });
    expect(t.writes()).toBe(0);
  });

  const door = (state: 'none' | 'needed' | 'done') => ({ state, by: null, at: null });

  it.each([
    ['ready', 'none'],
    ['active', 'done'],
    ['lost', 'needed'],
    ['lost', 'done'],
    ['revoked', 'needed'],
    ['revoked', 'none'],
  ] as const)('answers fob-held for a %s fob (door %s)', async (status, state) => {
    const t = setup();
    t.holding('other', status, '100', {}, { doorUpdate: door(state) });
    t.addRequest(request('r1'));
    await expect(
      t.run({ action: 'approve', requestId: 'r1', fobNumber: '100' }),
    ).rejects.toMatchObject({ code: 'fob-held' });
    expect(t.writes()).toBe(0);
    expect(t.notify).not.toHaveBeenCalled();
  });

  it.each([
    ['returned', 'none'],
    ['revoked', 'done'],
  ] as const)('reuses a %s fob (door %s)', async (status, state) => {
    const t = setup();
    t.holding('old', status, '100', {}, { doorUpdate: door(state) });
    t.addRequest(request('r1'));
    await t.run({ action: 'approve', requestId: 'r1', fobNumber: '100' });
    expect(t.getFob('100')).toMatchObject({ requestId: 'r1', status: 'ready', issuedAt: null });
    expect(t.req('old')).toMatchObject({ status, fobKey: '100' });
  });

  it('gives a number to only one of two simultaneous approvals', async () => {
    const t = setup();
    t.addRequest(request('r1'));
    t.addRequest(request('r2'));
    const results = await Promise.allSettled(
      ['r1', 'r2'].map((requestId) => t.run({ action: 'approve', requestId, fobNumber: '100' })),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((r) => r.status === 'rejected')).toMatchObject({
      reason: { code: 'fob-held' },
    });
    expect(t.types()).toEqual(['approved']);
    expect(t.notify).toHaveBeenCalledTimes(1);
  });

  it('approves a request once when asked twice at once', async () => {
    const t = setup();
    t.addRequest(request('r1'));
    const results = await Promise.allSettled(
      [1, 2].map(() => t.run({ action: 'approve', requestId: 'r1', fobNumber: '100' })),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(t.types()).toEqual(['approved']);
    expect(t.notify).toHaveBeenCalledTimes(1);
  });

  it('approves a visit, ignoring the fob fields', async () => {
    const t = setup();
    t.addRequest(visit('v', { visitEnd: TODAY }));
    await t.run({
      action: 'approve',
      requestId: 'v',
      fobNumber: 'junk',
      expiresAt: '2000-01-01',
    });
    expect(t.req('v')).toMatchObject({ status: 'approved', fobKey: null, appManaged: true });
    expect(t.writes()).toBe(2);
    expect(t.types()).toEqual(['approved']);
    expect(t.notify).toHaveBeenCalledWith(t.req('v'), 'approved');
  });

  it.each(['2026-03-09', null])('refuses a visit ending %p', async (visitEnd) => {
    const t = setup();
    t.addRequest(visit('v', { visitEnd }));
    await expect(t.run({ action: 'approve', requestId: 'v' })).rejects.toMatchObject({
      code: 'wrong-status',
    });
    expect(t.writes()).toBe(0);
  });
});

describe('the other changes', () => {
  it('rejects with the message', async () => {
    const t = setup();
    t.addRequest(request('r1'));
    await t.run({ action: 'reject', requestId: 'r1', message: 'Not this time' });
    expect(t.req('r1')).toMatchObject({ status: 'rejected', message: 'Not this time' });
    expect(t.allEvents()).toEqual([
      expect.objectContaining({ type: 'rejected', note: 'Not this time' }),
    ]);
    expect(t.notify).toHaveBeenCalledWith(t.req('r1'), 'rejected');
  });

  it('hands over without email', async () => {
    const t = setup();
    t.holding('r1', 'ready', '100', {}, { issuedAt: null });
    await t.run({ action: 'handOver', requestId: 'r1' });
    expect(t.req('r1').status).toBe('active');
    expect(t.getFob('100')).toMatchObject({ status: 'active', issuedAt: NOW });
    expect(t.types()).toEqual(['handedOver']);
    expect(t.notify).not.toHaveBeenCalled();
  });

  it('undoes an assignment', async () => {
    const t = setup();
    t.holding('r1', 'ready', '100', { message: 'Collect it' });
    await t.run({ action: 'undoAssign', requestId: 'r1' });
    expect(t.req('r1')).toMatchObject({ status: 'pending', fobKey: null, message: null });
    expect(t.getFob('100')).toBeNull();
    expect(t.types()).toEqual(['unassigned']);
  });

  it('leaves a fob of another request alone when undoing', async () => {
    const t = setup();
    t.addRequest(request('r1', { status: 'ready', fobKey: '100' }));
    t.holding('r2', 'active');
    await t.run({ action: 'undoAssign', requestId: 'r1' });
    expect(t.getFob('100')).toMatchObject({ requestId: 'r2' });
  });

  it('creates a request and fob for a person', async () => {
    const t = setup();
    const reply = await t.run({
      action: 'createForPerson',
      name: 'Carim Example',
      email: 'member@example.com',
      gender: 'male',
      fobNumber: '0300',
      note: 'Paper form',
    });
    expect(reply.row.request).toMatchObject({
      kind: 'permanent',
      source: 'admin',
      uid: 'uid-member',
      appManaged: true,
      status: 'active',
      gender: 'male',
      fobKey: '300',
    });
    expect(reply.row.fob).toMatchObject({ status: 'active', issuedAt: NOW, expiresAt: null });
    expect(reply.events).toEqual([
      expect.objectContaining({ type: 'handedOver', note: 'Paper form' }),
    ]);
    expect(t.allEvents()).toHaveLength(1);
    expect(t.notify).not.toHaveBeenCalled();
  });

  it('creates without an account, and refuses a held number', async () => {
    const t = setup();
    const reply = await t.run({ action: 'createForPerson', name: 'Dua Example', fobNumber: '5' });
    expect(reply.row.request).toMatchObject({
      uid: null,
      email: '',
      phone: '',
      gender: null,
    });
    const before = t.writes();
    await expect(
      t.run({ action: 'createForPerson', name: 'Ehan Example', fobNumber: '5' }),
    ).rejects.toMatchObject({ code: 'fob-held' });
    expect(t.writes()).toBe(before);
  });

  it('moves a fob to another number', async () => {
    const t = setup();
    t.holding('r1', 'active', '100', {}, { expiresAt: '2026-05-01' });
    await t.run({ action: 'setFobNumber', requestId: 'r1', fobNumber: '200' });
    expect(t.getFob('100')).toBeNull();
    expect(t.getFob('200')).toMatchObject({
      number: '200',
      status: 'active',
      expiresAt: '2026-05-01',
      issuedAt: 500,
      requestId: 'r1',
    });
    expect(t.req('r1')).toMatchObject({ fobKey: '200', appManaged: true });
    expect(t.allEvents()).toEqual([
      expect.objectContaining({ type: 'assigned', note: 'Number changed', fobKey: '200' }),
    ]);
  });

  it('moves every record of a shared fob to the new number', async () => {
    const t = setup();
    t.holding('r1', 'active', '100', {}, { otherRequestIds: ['r2'] });
    t.addRequest(request('r2', { status: 'active', fobKey: '100' }));
    await t.run({ action: 'setFobNumber', requestId: 'r2', fobNumber: '200' });
    expect(t.getFob('200')).toMatchObject({ requestId: 'r1', otherRequestIds: ['r2'] });
    expect(t.getFob('100')).toBeNull();
    expect([t.req('r1').fobKey, t.req('r2').fobKey]).toEqual(['200', '200']);
  });

  it('adds a missing number, and a lost fob still needs a door update', async () => {
    const t = setup();
    t.addRequest(request('r1', { status: 'lost', numberMissing: true }));
    await t.run({ action: 'setFobNumber', requestId: 'r1', fobNumber: '200' });
    expect(t.getFob('200')).toMatchObject({
      status: 'lost',
      issuedAt: null,
      doorUpdate: { state: 'needed' },
    });
    expect(t.req('r1').numberMissing).toBe(false);
    expect(t.allEvents()).toEqual([expect.objectContaining({ note: 'Number added' })]);
  });

  it.each([
    ['100', 'wrong-status'],
    ['0100', 'wrong-status'],
    ['7', 'fob-held'],
    ['x', 'bad-number'],
  ])('refuses to move to %p', async (fobNumber, code) => {
    const t = setup();
    t.holding('r1', 'active');
    t.holding('r2', 'active', '7');
    await expect(
      t.run({ action: 'setFobNumber', requestId: 'r1', fobNumber }),
    ).rejects.toMatchObject({ code });
    expect(t.writes()).toBe(0);
  });

  it.each([
    ['active', 'returned', 'returned', 'none'],
    ['active', 'lost', 'lost', 'needed'],
    ['active', 'revoked', 'revoked', 'needed'],
    ['ready', 'revoked', 'revoked', 'needed'],
    ['lost', 'active', 'found', 'none'],
  ] as const)('changes a %s fob to %s', async (from, to, event, state) => {
    const t = setup();
    t.holding('r1', from, '100', { message: 'Old welcome' });
    await t.run({ action: 'changeFob', requestId: 'r1', to, note: 'Told at desk' });
    expect(t.req('r1')).toMatchObject({ status: to, appManaged: true });
    expect(t.getFob('100')).toMatchObject({ status: to, doorUpdate: { state } });
    expect(t.allEvents()).toEqual([
      expect.objectContaining({ type: event, note: 'Told at desk', fobKey: '100' }),
    ]);
    if (to === 'revoked') {
      expect(t.notify).toHaveBeenCalledWith(t.req('r1'), 'revoked');
      expect(t.req('r1').message).toBeNull();
    } else expect(t.notify).not.toHaveBeenCalled();
  });

  it('changes only the request when the number is missing', async () => {
    const t = setup();
    t.addRequest(request('r1', { status: 'active', numberMissing: true }));
    await t.run({ action: 'changeFob', requestId: 'r1', to: 'lost' });
    expect(t.req('r1').status).toBe('lost');
    expect(t.writes()).toBe(2);
  });

  it('changes a shared fob through another of its requests', async () => {
    const t = setup();
    t.holding('r1', 'active', '100', {}, { otherRequestIds: ['r2'] });
    t.addRequest(request('r2', { status: 'active', fobKey: '100' }));
    const { requests } = await t.run<RequestsReply>({ action: 'list', view: 'requests' });
    expect(requests.map((x) => x.request.id)).toEqual(['r1']);
    const reply = await t.run({ action: 'changeFob', requestId: 'r2', to: 'revoked' });
    expect(t.getFob('100')).toMatchObject({ status: 'revoked', requestId: 'r1' });
    expect([t.req('r1').status, t.req('r2').status]).toEqual(['revoked', 'revoked']);
    expect(reply.row.request.id).toBe('r1');
    expect(t.types()).toEqual(['revoked']);
  });

  it('taking a number back closes the repeat records of that fob', async () => {
    const t = setup();
    t.holding('r1', 'ready', '100', {}, { otherRequestIds: ['r2'] });
    t.addRequest(request('r2', { status: 'ready', fobKey: '100' }));
    await t.run({ action: 'undoAssign', requestId: 'r1' });
    expect(t.getFob('100')).toBeNull();
    expect(t.req('r1')).toMatchObject({ status: 'pending', fobKey: null });
    expect(t.req('r2')).toMatchObject({ status: 'cancelled', fobKey: null });
    expect(t.types()).toEqual(['unassigned']);
  });

  it('says to add a found fob back when it was already off the door', async () => {
    const t = setup();
    const doorUpdate = { state: 'done', by: 'A', at: 1 } as const;
    t.holding('r1', 'lost', '100', {}, { doorUpdate });
    const reply = await t.run({ action: 'changeFob', requestId: 'r1', to: 'active' });
    expect(reply.events[0]).toMatchObject({
      type: 'found',
      note: 'It had been removed from the door system, so add it back there.',
    });
  });

  it('scrubs a deleted member when the fob comes back', async () => {
    const t = setup();
    t.holding('r1', 'active', '100', { accountDeleted: true });
    await t.run({ action: 'changeFob', requestId: 'r1', to: 'returned' });
    expect(t.req('r1')).toMatchObject({ uid: null, name: '', email: '', phone: '' });
    expect(t.getFob('100')).toMatchObject({
      uid: null,
      holderName: '',
      holderEmail: '',
      holderPhone: '',
    });
  });

  it('revokes a visit', async () => {
    const t = setup();
    t.addRequest(visit('v', { status: 'approved' }));
    await t.run({ action: 'revokeVisit', requestId: 'v', message: 'Plans changed' });
    expect(t.req('v')).toMatchObject({ status: 'revoked', message: 'Plans changed' });
    expect(t.types()).toEqual(['revoked']);
    expect(t.notify).toHaveBeenCalledWith(t.req('v'), 'revoked');
  });

  it.each([
    [null, 'No end date. It had been removed from the door system, so add it back there.'],
    ['2026-04-01', '2026-04-01. It had been removed from the door system, so add it back there.'],
  ])('sets the expiry to %p', async (expiresAt, note) => {
    const t = setup();
    t.holding(
      'r1',
      'active',
      '100',
      {},
      { issuedAt: null, expiresAt: TODAY, doorUpdate: { state: 'done', by: 'A', at: 1 } },
    );
    await t.run({ action: 'setExpiry', requestId: 'r1', expiresAt });
    expect(t.getFob('100')).toMatchObject({
      expiresAt,
      issuedAt: null,
      doorUpdate: { state: 'none' },
    });
    expect(t.req('r1').appManaged).toBe(true);
    expect(t.allEvents()).toEqual([expect.objectContaining({ type: 'expiryChanged', note })]);
  });

  it('confirms a door update and leaves the request alone', async () => {
    const t = setup();
    t.holding('r1', 'lost', '100', {}, { doorUpdate: { state: 'needed', by: null, at: null } });
    const before = t.req('r1');
    const reply = await t.run({ action: 'confirmDoorUpdate', requestId: 'r1' });
    expect(t.getFob('100')).toMatchObject({
      status: 'lost',
      issuedAt: 500,
      doorUpdate: { state: 'done', by: 'Amina Example', at: NOW },
    });
    expect(t.req('r1')).toEqual(before);
    expect(reply.row.doorUpdate).toBe(false);
    expect(t.types()).toEqual(['doorUpdated']);
  });

  it('adds a note and nothing else', async () => {
    const t = setup();
    t.addRequest(request('r1'));
    await t.run({ action: 'addNote', requestId: 'r1', note: 'Called' });
    expect(t.allEvents()).toEqual([expect.objectContaining({ type: 'note', note: 'Called' })]);
    expect(t.writes()).toBe(1);
  });

  it('links a member to the request and fob', async () => {
    const t = setup();
    t.holding(
      'r1',
      'lost',
      '100',
      { uid: null, email: '' },
      { uid: null, holderEmail: '', doorUpdate: { state: 'done', by: 'A', at: 1 } },
    );
    await t.run({ action: 'linkMember', requestId: 'r1', email: 'member@example.com' });
    expect(t.req('r1')).toMatchObject({ uid: 'uid-member', email: 'member@example.com' });
    expect(t.getFob('100')).toMatchObject({
      uid: 'uid-member',
      holderEmail: 'member@example.com',
      issuedAt: 500,
      doorUpdate: { state: 'done' },
    });
    expect(t.types()).toEqual(['linked']);
  });

  it('keeps an existing email, and needs a verified account and a free request', async () => {
    const t = setup();
    t.addRequest(request('r1', { uid: null }));
    t.addRequest(request('r2'));
    const link = (requestId: string, email: string) =>
      t.run({ action: 'linkMember', requestId, email });
    await expect(link('r1', 'nobody@example.com')).rejects.toMatchObject({ code: 'not-found' });
    await expect(link('r2', 'member@example.com')).rejects.toMatchObject({ code: 'wrong-status' });
    expect(t.writes()).toBe(0);
    await link('r1', 'member@example.com');
    expect(t.req('r1').email).toBe('r1@example.com');
  });

  it('blocks and unblocks once each', async () => {
    const t = setup();
    t.addRequest(request('r1'));
    const set = (blocked: boolean) => t.run({ action: 'setBlocked', requestId: 'r1', blocked });
    await set(false);
    expect(t.writes()).toBe(0);
    await set(true);
    await set(true);
    expect(t.blocks()).toEqual([personKey('r1@example.com')]);
    await set(false);
    expect(t.blocks()).toEqual([]);
    expect(t.types()).toEqual(['blocked', 'unblocked']);
  });

  it('cannot block a manager or a request without an email', async () => {
    const t = setup();
    t.addRequest(request('staff', { uid: 'uid-staff' }));
    t.addRequest(request('anon', { uid: null, email: '' }));
    const block = (requestId: string) => t.run({ action: 'setBlocked', requestId, blocked: true });
    await expect(block('staff')).rejects.toMatchObject({ code: 'manager-account' });
    await expect(block('anon')).rejects.toMatchObject({ code: 'not-found' });
    expect(t.writes()).toBe(0);
  });
});

describe('refusals', () => {
  const targeted = Object.values(samples).filter((a) => 'requestId' in a);

  it.each(targeted.map((a) => [a.action, a] as const))(
    '%s answers not-found for a missing request',
    async (_name, action) => {
      const t = setup();
      await expect(t.run(action)).rejects.toMatchObject({ code: 'not-found' });
      expect(t.writes()).toBe(0);
    },
  );

  const on = (requestId: string) => ({
    approve: { action: 'approve', requestId, fobNumber: '900' } as const,
    reject: { action: 'reject', requestId, message: 'No thanks' } as const,
    handOver: { action: 'handOver', requestId } as const,
    undoAssign: { action: 'undoAssign', requestId } as const,
    setFobNumber: { action: 'setFobNumber', requestId, fobNumber: '900' } as const,
    returned: { action: 'changeFob', requestId, to: 'returned' } as const,
    lost: { action: 'changeFob', requestId, to: 'lost' } as const,
    revoked: { action: 'changeFob', requestId, to: 'revoked' } as const,
    found: { action: 'changeFob', requestId, to: 'active' } as const,
    revokeVisit: { action: 'revokeVisit', requestId } as const,
    setExpiry: { action: 'setExpiry', requestId, expiresAt: null } as const,
    confirmDoorUpdate: { action: 'confirmDoorUpdate', requestId } as const,
  });
  type Name = keyof ReturnType<typeof on>;

  const wrong: [string, Name[]][] = [
    ['pending', ['handOver', 'undoAssign', 'setFobNumber', 'found', 'revokeVisit', 'setExpiry']],
    ['ready', ['approve', 'reject', 'returned', 'found', 'revokeVisit', 'confirmDoorUpdate']],
    ['active', ['approve', 'reject', 'handOver', 'undoAssign', 'found', 'revokeVisit']],
    ['lost', ['approve', 'handOver', 'returned', 'revoked', 'lost', 'setExpiry']],
    ['returned', ['setFobNumber', 'lost', 'found', 'setExpiry', 'confirmDoorUpdate']],
    ['revoked', ['approve', 'setFobNumber', 'found', 'revoked', 'setExpiry']],
    ['visit-pending', ['handOver', 'undoAssign', 'setFobNumber', 'lost', 'revokeVisit']],
    ['visit-approved', ['approve', 'reject', 'revoked', 'undoAssign', 'setExpiry']],
  ];

  it.each(wrong.flatMap(([state, names]) => names.map((n) => [n, state] as const)))(
    '%s is wrong-status on %s',
    async (name, state) => {
      const t = setup();
      if (state === 'visit-pending') t.addRequest(visit('r1'));
      else if (state === 'visit-approved') t.addRequest(visit('r1', { status: 'approved' }));
      else if (state === 'pending') t.addRequest(request('r1'));
      else t.holding('r1', state as 'ready');
      await expect(t.run(on('r1')[name])).rejects.toMatchObject({ code: 'wrong-status' });
      expect(t.writes()).toBe(0);
      expect(t.notify).not.toHaveBeenCalled();
    },
  );
});

describe('email failure', () => {
  it.each([
    ['says no', async () => false],
    [
      'throws',
      async () => {
        throw new Error('queue down');
      },
    ],
  ])('records it when notify %s, and the action still succeeds', async (_label, notify) => {
    const t = setup({ notify });
    t.addRequest(request('r1'));
    const reply = await t.run({ action: 'approve', requestId: 'r1', fobNumber: '1' });
    expect(t.req('r1').status).toBe('ready');
    expect(reply.events.map((e) => e.type)).toEqual(['emailFailed', 'approved']);
  });

  it('notifies only after the change is saved', async () => {
    let seen: string | undefined;
    const t = setup({
      notify: async (r) => {
        seen = t.req(r.id).status;
        return true;
      },
    });
    t.addRequest(request('r1'));
    await t.run({ action: 'reject', requestId: 'r1', message: 'Not this time' });
    expect(seen).toBe('rejected');
  });
});
