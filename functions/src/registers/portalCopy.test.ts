import { REGISTERS, wrongValues, type Register } from '../../../shared/registers';
import { copyFromPortal, PORTAL_PATHS, readRows, type CopyState, type CopyTx } from './portalCopy';

const NOW = Date.parse('2026-12-25T17:00:00Z');
const AT = Date.parse('2026-12-10T17:00:00Z');

const ROWS: Record<Register, Record<string, unknown>> = {
  vehicles: {
    plate: 'ABC123',
    region: 'IN',
    name: 'Amina Example',
    unit: '101',
    validFrom: '2026-08-01',
    validUntil: '2027-05-01',
    active: true,
    notes: '',
    updatedAt: AT,
  },
  violations: {
    plate: 'XYZ9',
    region: 'IL',
    observedLocal: '2026-12-01 09:30',
    location: 'Front row',
    violation: 'Blocking',
    notes: '',
  },
  rooms: { room: '101', gender: 'Any / Set by admin', active: true, notes: '' },
  stays: {
    id: 'H1',
    room: '101',
    name: 'Amina Example',
    gender: '',
    stayType: 'Signed lease',
    startDate: '2026-08-01',
    endDate: '2027-05-01',
    contact: '765-555-0101',
    email: '',
    status: 'Active / Scheduled',
    notes: 'Quiet',
  },
  repairs: {
    issueDate: '2026-11-01',
    category: 'Plumbing / Wudu',
    location: 'Wudu area',
    problem: 'A leak',
    resolution: 'New washer',
    fixedBy: 'Example Plumbing',
    cost: 85,
    repairStatus: 'Resolved',
    contact: '',
    notes: '',
  },
  staffLinks: {
    label: 'Prayer tool',
    url: 'https://example.com/tool',
    category: 'Prayer Tool',
    active: true,
  },
};
const one = (register: Register, over: object = {}) => {
  const { rows, unusable } = readRows(register, { a: { ...ROWS[register], ...over } }, NOW);
  return { record: rows[0]?.record, values: rows[0]?.record.values, unusable };
};

describe('reading rows', () => {
  it.each(REGISTERS)('turns %s into a record the app would accept', (register) => {
    const { record, unusable } = one(register);
    expect(unusable).toBe(0);
    expect(wrongValues(register, record!.values, '2026-12-25')).toEqual([]);
    expect(record!.id).toMatch(/^[A-Za-z0-9-]{3,50}$/);
  });

  it('puts a stay in its room, and keeps what has no field of its own', () => {
    const { values } = one('stays', { contact: 'amina@example.com', gender: 'Female' });
    expect(values!.room).toBe(one('rooms').record!.id);
    expect(values).toMatchObject({ notes: 'Signed lease\nFemale\namina@example.com\nQuiet' });
    expect(one('stays').values).toMatchObject({ phone: '765-555-0101' });
    expect(one('repairs', { category: 'Roof / Building Envelope', cost: 0 }).values).toEqual({
      date: '2026-11-01',
      place: 'Wudu area',
      category: 'other',
      problem: 'A leak',
      work: 'New washer',
      by: 'Example Plumbing',
      state: 'done',
      notes: 'Roof / Building Envelope',
    });
  });

  it('never makes a vehicle that was switched off look allowed', () => {
    expect(one('vehicles', { active: false }).values).toMatchObject({ until: '2026-12-09' });
    expect(one('vehicles', { active: false, updatedAt: undefined }).values).toMatchObject({
      until: '2026-12-24',
    });
    expect(
      one('vehicles', { active: false, validFrom: '2027-01-01', validUntil: '' }).values,
    ).not.toHaveProperty('from');
  });

  it('counts rows it can\u2019t use, and leaves out ones that say nothing', () => {
    expect(one('stays', { endDate: '2026-01-01' })).toMatchObject({
      unusable: 1,
      values: undefined,
    });
    expect(one('stays', { status: 'Cancelled' })).toMatchObject({ unusable: 0, values: undefined });
    expect(one('staffLinks', { url: 'javascript:alert(1)' })).toMatchObject({ unusable: 1 });
    expect(one('staffLinks', { active: false })).toMatchObject({ unusable: 0, values: undefined });
    const twice = { a: ROWS.vehicles, b: { ...ROWS.vehicles, plate: 'abc-123' } };
    expect(readRows('vehicles', twice, NOW)).toMatchObject({ rows: [{}], unusable: 1 });
    for (const data of [null, undefined, 'x', [null]]) {
      expect(readRows('rooms', data, NOW)).toEqual({ rows: [], unusable: 0 });
    }
    expect(readRows('rooms', { a: 'x' }, NOW).unusable).toBe(1);
  });
});

function setup(register: Register = 'vehicles') {
  const docs = new Map<string, object>();
  const t = {
    now: NOW,
    docs,
    portal: { a: ROWS[register] } as unknown,
    read: jest.fn(async (_path: string): Promise<unknown> => t.portal),
    copy: (): Promise<number> =>
      copyFromPortal(
        {
          run: (fn) =>
            fn({
              state: async () => (docs.get('state') as CopyState | undefined) ?? null,
              putState: (_, s) => void docs.set('state', s),
              stored: async (_, id) =>
                (docs.get(id) as Awaited<ReturnType<CopyTx['stored']>>) ?? null,
              put: (_, r) => void docs.set(r.id, r),
            }),
          readPortal: t.read,
          now: () => t.now,
        },
        register,
      ),
    later: (): Promise<number> => {
      t.now += 61_000;
      return t.copy();
    },
  };
  return t;
}
const ID = 'IN-ABC123';

describe('copying', () => {
  it('copies once, then only what changed, at most once a minute', async () => {
    const t = setup();
    await t.copy();
    await t.copy();
    expect(t.read.mock.calls).toEqual([[PORTAL_PATHS.vehicles]]);
    expect(t.docs.get(ID)).toMatchObject({ version: 1, source: 'portal', updatedAt: AT });
    const before = t.docs.get(ID);
    await t.later();
    expect(t.docs.get(ID)).toBe(before);
    t.portal = { a: { ...ROWS.vehicles, unit: '102' } };
    await t.later();
    expect(t.docs.get(ID)).toMatchObject({ version: 2, values: { unit: '102' } });
  });

  it('leaves alone what was changed, added or removed in the app', async () => {
    const t = setup();
    await t.copy();
    t.docs.set(ID, { id: ID, version: 2, values: { unit: 'mine' } });
    t.portal = { a: { ...ROWS.vehicles, unit: '102' } };
    await t.later();
    expect(t.docs.get(ID)).toMatchObject({ values: { unit: 'mine' } });
    t.docs.delete(ID);
    t.portal = { a: { ...ROWS.vehicles, unit: '103' } };
    await t.later();
    expect(t.docs.has(ID)).toBe(false);

    const first = setup();
    first.docs.set(ID, { id: ID, version: 1, values: { unit: 'mine' } });
    await first.copy();
    expect(first.docs.get(ID)).toMatchObject({ values: { unit: 'mine' } });
  });

  it('keeps what it has when the portal loses a row or can\u2019t be read, and tries again', async () => {
    const t = setup();
    await t.copy();
    t.portal = null;
    await t.later();
    expect(t.docs.has(ID)).toBe(true);
    t.read.mockRejectedValueOnce(new Error('down'));
    await expect(t.later()).rejects.toThrow('down');
    t.portal = { a: { ...ROWS.vehicles, unit: '102' } };
    await t.later();
    expect(t.docs.get(ID)).toMatchObject({ values: { unit: '102' } });
  });

  it('remembers how many rows it couldn\u2019t use, and nothing of what rows said', async () => {
    const t = setup();
    t.portal = { a: ROWS.vehicles, b: { plate: '?' } };
    expect(await t.copy()).toBe(1);
    expect(await t.copy()).toBe(1);
    expect(JSON.stringify(t.docs.get('state'))).not.toMatch(/ABC123|Amina/);
    t.portal = { a: ROWS.vehicles };
    expect(await t.later()).toBe(0);
    expect(await t.copy()).toBe(0);
  });

  it('copies more than fits in one go', async () => {
    const t = setup('rooms');
    t.portal = Object.fromEntries(
      Array.from({ length: 250 }, (_, i) => [`r${i}`, { room: `${i}` }]),
    );
    await t.copy();
    expect(t.docs.size).toBe(251);
  });
});
