import {
  adminActionSchema,
  canTransition,
  displayStatus,
  FOB_ERRORS,
  FOB_TIME_ZONE,
  FobEventSchema,
  FobRequestSchema,
  FobSchema,
  FobStatusSchema,
  isExpired,
  localDate,
  MAX_SAME_DAY_VISITS,
  memberActionSchema,
  needsDoorUpdate,
  normaliseEmail,
  normaliseFobNumber,
  normalisePhone,
  PermanentStatusSchema,
  SAME_DAY_WINDOW_DAYS,
  VisitStatusSchema,
  MANAGER_AREAS,
  managerAreas,
} from './fobs';

const at = (iso: string) => new Date(iso);
const ok = (s: { safeParse: (v: unknown) => { success: boolean } }, v: unknown) =>
  s.safeParse(v).success;

describe('normalisers', () => {
  it.each([
    ['123', '123'],
    ['0123', '123'],
    ['  000123  ', '123'],
    ['12 34', '1234'],
    ['12-34', '1234'],
    ['0 0-12', '12'],
    ['123456789012', '123456789012'],
    ['000123456789012', '123456789012'],
  ])('fob number %j -> %j', (raw, out) => expect(normaliseFobNumber(raw)).toBe(out));

  it.each([
    '',
    '   ',
    '0',
    '0000',
    'Already given',
    '12a',
    '#12',
    '1.5',
    '-12',
    '12-',
    '1234567890123',
  ])('fob number %j -> null', (raw) => expect(normaliseFobNumber(raw)).toBeNull());

  it('email is trimmed and lowercased', () => {
    expect(normaliseEmail('  Sam.Rivera@Example.COM ')).toBe('sam.rivera@example.com');
  });

  it.each([
    ['(765) 555-0142', '7655550142'],
    ['+1 765-555-0142', '7655550142'],
    ['17655550142', '7655550142'],
    ['765.555.0142', '7655550142'],
    ['555-0142', '5550142'],
    ['+44 765 555 01420', '4476555501420'],
  ])('phone %j -> %j', (raw, out) => expect(normalisePhone(raw)).toBe(out));
});

describe('canTransition', () => {
  const permanent: Record<string, string[]> = {
    pending: ['ready', 'active', 'rejected', 'cancelled'],
    ready: ['active', 'cancelled', 'revoked', 'lost', 'pending'],
    active: ['returned', 'lost', 'revoked'],
    rejected: [],
    cancelled: [],
    returned: [],
    lost: ['active'],
    revoked: [],
  };
  const visit: Record<string, string[]> = {
    pending: ['approved', 'rejected', 'cancelled'],
    approved: ['revoked', 'cancelled'],
    rejected: [],
    cancelled: [],
    revoked: [],
  };

  it('covers every status', () => {
    expect(Object.keys(permanent).sort()).toEqual([...PermanentStatusSchema.options].sort());
    expect(Object.keys(visit).sort()).toEqual([...VisitStatusSchema.options].sort());
  });

  describe.each([
    ['permanent', PermanentStatusSchema.options, permanent],
    ['visit', VisitStatusSchema.options, visit],
  ] as const)('%s', (kind, statuses, table) => {
    const pairs = statuses.flatMap((from) => statuses.map((to) => [from, to] as const));
    it.each(pairs)('%s -> %s', (from, to) => {
      expect(canTransition(kind, from, to)).toBe(table[from]!.includes(to));
    });
  });

  it('refuses statuses that belong to the other kind', () => {
    expect(canTransition('visit', 'pending', 'active')).toBe(false);
    expect(canTransition('visit', 'active', 'lost')).toBe(false);
    expect(canTransition('permanent', 'pending', 'approved')).toBe(false);
    expect(canTransition('permanent', 'approved', 'revoked')).toBe(false);
  });
});

describe('dates and expiry', () => {
  it('uses the masjid zone', () => {
    expect(FOB_TIME_ZONE).toBe('America/Indiana/Indianapolis');
    expect(localDate(at('2027-01-01T04:59:59Z'))).toBe('2026-12-31');
    expect(localDate(at('2027-01-01T05:00:00Z'))).toBe('2027-01-01');
  });

  // [end date, last instant still valid, first expired instant]
  it.each([
    ['2026-12-31', '2027-01-01T04:59:59.999Z', '2027-01-01T05:00:00Z'],
    ['2027-07-10', '2027-07-11T03:59:59.999Z', '2027-07-11T04:00:00Z'],
    // spring forward, 2027-03-14
    ['2027-03-13', '2027-03-14T04:59:59.999Z', '2027-03-14T05:00:00Z'],
    ['2027-03-14', '2027-03-15T03:59:59.999Z', '2027-03-15T04:00:00Z'],
    // fall back, 2027-11-07
    ['2027-11-06', '2027-11-07T03:59:59.999Z', '2027-11-07T04:00:00Z'],
    ['2027-11-07', '2027-11-08T04:59:59.999Z', '2027-11-08T05:00:00Z'],
  ])('%s ends at masjid midnight', (end, last, first) => {
    expect(isExpired(end, at(last))).toBe(false);
    expect(isExpired(end, at(first))).toBe(true);
  });

  it('never expires without an end date', () => {
    expect(isExpired(null, at('2099-01-01T00:00:00Z'))).toBe(false);
    expect(isExpired(undefined, at('2099-01-01T00:00:00Z'))).toBe(false);
  });

  const now = at('2027-06-15T16:00:00Z');

  it('displayStatus reports expired only for approved visits and active records', () => {
    expect(displayStatus({ status: 'approved', visitEnd: '2027-06-14' }, now)).toBe('expired');
    expect(displayStatus({ status: 'approved', visitEnd: '2027-06-15' }, now)).toBe('approved');
    expect(displayStatus({ status: 'pending', visitEnd: '2027-06-14' }, now)).toBe('pending');
    expect(displayStatus({ status: 'active', expiresAt: '2027-06-14' }, now)).toBe('expired');
    expect(displayStatus({ status: 'active', expiresAt: '2027-06-15' }, now)).toBe('active');
    expect(displayStatus({ status: 'active', expiresAt: null }, now)).toBe('active');
    expect(displayStatus({ status: 'returned', expiresAt: '2027-06-14' }, now)).toBe('returned');
  });

  const fob = (
    status: (typeof FobStatusSchema.options)[number],
    state: 'none' | 'needed' | 'done' = 'none',
    expiresAt: string | null = null,
  ) => ({ status, expiresAt, doorUpdate: { state, by: null, at: null } });

  it('needsDoorUpdate', () => {
    expect(needsDoorUpdate(fob('lost'), now)).toBe(true);
    expect(needsDoorUpdate(fob('revoked', 'needed'), now)).toBe(true);
    expect(needsDoorUpdate(fob('lost', 'done'), now)).toBe(false);
    expect(needsDoorUpdate(fob('active', 'none', '2027-06-14'), now)).toBe(true);
    expect(needsDoorUpdate(fob('active', 'done', '2027-06-14'), now)).toBe(false);
    expect(needsDoorUpdate(fob('active', 'none', '2027-06-15'), now)).toBe(false);
    expect(needsDoorUpdate(fob('active'), now)).toBe(false);
    expect(needsDoorUpdate(fob('ready'), now)).toBe(false);
    expect(needsDoorUpdate(fob('returned', 'needed', '2027-06-14'), now)).toBe(false);
  });
});

describe('doc schemas', () => {
  const request = {
    id: 'req_1',
    uid: null,
    kind: 'permanent',
    status: 'pending',
    name: 'Sam Rivera',
    email: 'sam@example.com',
    phone: '7655550142',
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
    createdAt: 1_800_000_000_000,
    updatedAt: 1_800_000_000_000,
  };

  it('FobRequest', () => {
    expect(ok(FobRequestSchema, request)).toBe(true);
    expect(ok(FobRequestSchema, { ...request, note: 'x'.repeat(501) })).toBe(false);
    expect(ok(FobRequestSchema, { ...request, partySize: 21 })).toBe(false);
    expect(ok(FobRequestSchema, { ...request, createdAt: '2027-01-01' })).toBe(false);
    expect(ok(FobRequestSchema, { ...request, status: 'expired' })).toBe(false);
  });

  it('Fob and FobEvent', () => {
    const doc = {
      number: '123',
      status: 'active',
      uid: null,
      holderName: 'Sam Rivera',
      holderEmail: 'sam@example.com',
      holderPhone: '7655550142',
      requestId: 'req_1',
      otherRequestIds: [],
      issuedAt: 1_800_000_000_000,
      expiresAt: null,
      doorUpdate: { state: 'none', by: null, at: null },
      updatedAt: 1_800_000_000_000,
    };
    expect(ok(FobSchema, doc)).toBe(true);
    expect(ok(FobSchema, { ...doc, expiresAt: '2027-02-30' })).toBe(false);
    const event = {
      id: 'e1',
      requestId: 'req_1',
      fobKey: null,
      type: 'created',
      actorUid: null,
      actorName: 'Sam Rivera',
      note: null,
      at: 1_800_000_000_000,
    };
    expect(ok(FobEventSchema, event)).toBe(true);
    expect(ok(FobEventSchema, { ...event, type: 'other' })).toBe(false);
  });
});

const person = { name: 'Sam Rivera', phone: '765-555-0142' };
const visitFields = {
  ...person,
  visitStart: '2027-03-01',
  visitEnd: '2027-03-01',
  partySize: 2,
  purpose: 'Family visit',
};
const id = { requestId: 'req_1' };

const memberActions = [
  { action: 'home' },
  { action: 'requestFob', ...person, gender: 'female', reason: 'new' },
  { action: 'requestVisit', ...visitFields },
  { action: 'cancelRequest', ...id },
  { action: 'confirmPickup', ...id },
  { action: 'reportLost', ...id },
  { action: 'viewPin', ...id },
  { action: 'deleteAccount', confirm: 'DELETE' },
];

const adminActions = [
  { action: 'overview' },
  { action: 'list', view: 'visitors' },
  { action: 'detail', ...id },
  { action: 'approve', ...id },
  { action: 'reject', ...id, message: 'Not yet' },
  { action: 'handOver', ...id },
  { action: 'undoAssign', ...id },
  { action: 'createForPerson', name: 'Sam Rivera', fobNumber: '123' },
  { action: 'setFobNumber', ...id, fobNumber: '123' },
  { action: 'changeFob', ...id, to: 'lost' },
  { action: 'revokeVisit', ...id },
  { action: 'setExpiry', ...id, expiresAt: null },
  { action: 'confirmDoorUpdate', ...id },
  { action: 'addNote', ...id, note: 'Called' },
  { action: 'linkMember', ...id, email: 'sam@example.com' },
  { action: 'managers' },
  { action: 'saveManager', email: 'sam@example.com', name: 'Sam Rivera', role: 'lead' },
  { action: 'removeManager', email: 'sam@example.com' },
  { action: 'setBlocked', ...id, blocked: true },
];

describe.each([
  ['member', memberActionSchema, memberActions],
  ['admin', adminActionSchema, adminActions],
] as const)('%s actions', (_name, schema, actions) => {
  it.each(actions.map((a) => [a.action, a] as const))(
    '%s parses, and rejects unknown fields and uid',
    (_action, input) => {
      expect(ok(schema, input)).toBe(true);
      expect(ok(schema, { ...input, uid: 'someone' })).toBe(false);
      expect(ok(schema, { ...input, extra: 1 })).toBe(false);
    },
  );

  it('rejects an unknown action', () => expect(ok(schema, { action: 'nope' })).toBe(false));

  it('lists every action once', () => {
    const names = schema.options.map((o) => o.shape.action.value);
    expect(names.sort()).toEqual(actions.map((a) => a.action).sort());
  });
});

describe('action fields', () => {
  const visit = (over: object) => ({ action: 'requestVisit', ...visitFields, ...over });
  const fobReq = (over: object) => ({
    action: 'requestFob',
    ...person,
    gender: 'male',
    reason: 'lost',
    ...over,
  });

  it('needs a gender to request a fob, but not to hand one over', () => {
    for (const gender of ['male', 'female'])
      expect(ok(memberActionSchema, fobReq({ gender }))).toBe(true);
    for (const gender of [undefined, null, '', 'Male', 'other'])
      expect(ok(memberActionSchema, fobReq({ gender }))).toBe(false);
    const handOver = (over: object) =>
      ok(adminActionSchema, {
        action: 'createForPerson',
        name: 'Sam Rivera',
        fobNumber: '1',
        ...over,
      });
    expect(handOver({})).toBe(true);
    expect(handOver({ gender: 'female' })).toBe(true);
    expect(handOver({ gender: 'x' })).toBe(false);
  });

  it('limits visit length to 30 days inclusive, in order, real dates', () => {
    const range = (visitStart: string, visitEnd: string) =>
      ok(memberActionSchema, visit({ visitStart, visitEnd }));
    expect(range('2027-03-01', '2027-03-30')).toBe(true); // 30 days, across DST
    expect(range('2027-03-01', '2027-03-31')).toBe(false); // 31 days
    expect(range('2027-03-02', '2027-03-01')).toBe(false);
    expect(range('2027-12-20', '2028-01-18')).toBe(true);
    expect(range('2027-02-28', '2027-02-29')).toBe(false);
    expect(range('2027-3-1', '2027-03-02')).toBe(false);
  });

  it('limits party size and purpose', () => {
    for (const partySize of [1, 20])
      expect(ok(memberActionSchema, visit({ partySize }))).toBe(true);
    for (const partySize of [0, 21, 1.5, '2'])
      expect(ok(memberActionSchema, visit({ partySize }))).toBe(false);
    expect(ok(memberActionSchema, visit({ purpose: '  ' }))).toBe(false);
    expect(ok(memberActionSchema, visit({ purpose: 'x'.repeat(201) }))).toBe(false);
  });

  it('trims and bounds name, phone and note', () => {
    expect(memberActionSchema.parse(fobReq({ name: '  Sam  ' }))).toMatchObject({ name: 'Sam' });
    expect(ok(memberActionSchema, fobReq({ name: '   ' }))).toBe(false);
    expect(ok(memberActionSchema, fobReq({ name: 'x'.repeat(101) }))).toBe(false);
    for (const phone of ['555-014', 'call me now', '1'.repeat(21)])
      expect(ok(memberActionSchema, fobReq({ phone }))).toBe(false);
    expect(ok(memberActionSchema, fobReq({ note: 'x'.repeat(500) }))).toBe(true);
    expect(ok(memberActionSchema, fobReq({ note: 'x'.repeat(501) }))).toBe(false);
    expect(ok(memberActionSchema, fobReq({ reason: 'other' }))).toBe(false);
  });

  it('checks request ids', () => {
    const view = (requestId: string) => ok(memberActionSchema, { action: 'viewPin', requestId });
    expect(view('Ab_-9'.padEnd(128, 'a'))).toBe(true);
    for (const bad of ['', 'a/b', 'a b', 'a'.repeat(129)]) expect(view(bad)).toBe(false);
  });

  it('requires the delete confirmation', () => {
    expect(ok(memberActionSchema, { action: 'deleteAccount', confirm: 'delete' })).toBe(false);
  });

  it('bounds admin fields', () => {
    const reject = (message?: string) =>
      ok(adminActionSchema, { action: 'reject', ...id, message });
    expect(reject()).toBe(false);
    expect(reject('  no  ')).toBe(false);
    expect(reject('x'.repeat(500))).toBe(true);
    expect(reject('x'.repeat(501))).toBe(false);
    const note = (n: string) => ok(adminActionSchema, { action: 'addNote', ...id, note: n });
    expect(note('x'.repeat(1000))).toBe(true);
    expect(note('x'.repeat(1001))).toBe(false);
    expect(note(' ')).toBe(false);
    expect(
      adminActionSchema.parse({
        action: 'linkMember',
        ...id,
        email: ' Sam@Example.com ',
      }),
    ).toMatchObject({ email: 'sam@example.com' });
    expect(ok(adminActionSchema, { action: 'approve', ...id, expiresAt: '2027-02-30' })).toBe(
      false,
    );
    expect(ok(adminActionSchema, { action: 'changeFob', ...id, to: 'ready' })).toBe(false);
    expect(ok(adminActionSchema, { action: 'list', view: 'all' })).toBe(false);
  });
});

describe('constants', () => {
  it('has the error codes and visit limits', () => {
    expect(FOB_ERRORS).toEqual([
      'not-manager',
      'not-found',
      'already-open',
      'fob-held',
      'bad-number',
      'wrong-status',
      'blocked',
      'needs-approval',
      'no-pin-now',
      'not-today',
      'limit',
      'manager-account',
      'google-needed',
      'not-lead',
      'own-access',
      'unverified-email',
    ]);
    expect(MAX_SAME_DAY_VISITS).toBe(3);
    expect(SAME_DAY_WINDOW_DAYS).toBe(30);
  });
});

describe('FobRequestSchema status and kind', () => {
  const base = {
    id: 'r1',
    uid: null,
    name: 'Amina Example',
    email: 'amina@example.com',
    phone: '7655550101',
    reason: null,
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
    createdAt: 1,
    updatedAt: 1,
  };
  it.each([
    ['permanent', 'approved', false],
    ['visit', 'lost', false],
    ['visit', 'ready', false],
    ['permanent', 'active', true],
    ['visit', 'approved', true],
  ])('%s with %s: %s', (kind, status, ok) => {
    expect(FobRequestSchema.safeParse({ ...base, kind, status }).success).toBe(ok);
  });
});

describe('manager areas', () => {
  it('gives a lead everything, and a record without areas fobs only', () => {
    expect(MANAGER_AREAS).toEqual([
      'fobs',
      'maintenance',
      'spaces',
      'volunteers',
      'feedback',
      'ceremonies',
      'housing',
      'accounting',
      'media',
      'parking',
    ]);
    expect(managerAreas({ role: 'lead', areas: [] })).toEqual(MANAGER_AREAS);
    expect(managerAreas({ role: 'manager' })).toEqual(['fobs']);
    expect(managerAreas({ role: 'manager', areas: [] })).toEqual([]);
    expect(managerAreas({ role: 'manager', areas: ['spaces', 'fobs', 'spaces'] })).toEqual([
      'fobs',
      'spaces',
    ]);
  });

  it('takes any of the known areas with saveManager', () => {
    const save = { action: 'saveManager', email: 'sam@example.com', name: 'Sam', role: 'manager' };
    expect(ok(adminActionSchema, { ...save, areas: ['spaces'] })).toBe(true);
    expect(ok(adminActionSchema, { ...save, areas: MANAGER_AREAS })).toBe(true);
    for (const areas of [[], ['doors'], 'fobs', Array(11).fill('fobs')]) {
      expect(ok(adminActionSchema, { ...save, areas })).toBe(false);
    }
  });
});
