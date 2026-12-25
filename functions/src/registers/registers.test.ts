import type { FobManagerRecord, ManagerArea } from '../../../shared/fobs';
import type { Register, RegisterRecord } from '../../../shared/registers';
import { personKey } from '../fobs/store';
import { LIST_LIMIT, registerCall, type RegisterDeps, type RegisterEvent } from './registers';

const NOW = Date.parse('2026-12-24T17:00:00Z');
const token = (name: string) => ({
  uid: name.toLowerCase(),
  token: { email: `${name.toLowerCase()}@example.com`, email_verified: true, name },
});
const boss = token('Boss');
const refusal = (reason: string) => ({ code: 'failed-precondition', reason });
const INVALID = { code: 'invalid-argument' };

const car = { plate: 'abc 123', region: 'in', name: 'Amina Example' };
const stay = { room: 'room-1', name: 'Amina Example', from: '2027-01-04', until: '2027-01-08' };
const GOOD: Record<Register, [id: string, values: Record<string, string>]> = {
  vehicles: ['IN-ABC123', car],
  violations: [
    'v-1',
    {
      plate: 'xyz9',
      region: 'IL',
      date: '2026-12-24',
      time: '09:30',
      place: 'Front row',
      reason: 'Blocking the ramp',
    },
  ],
  rooms: ['room-1', { name: '101' }],
  stays: ['stay-1', stay],
  repairs: [
    'fix-1',
    {
      date: '2026-12-01',
      place: 'Kitchen',
      category: 'plumbing',
      problem: 'A leak',
      state: 'done',
      cost: '40.00',
    },
  ],
  staffLinks: ['link-1', { title: 'Budget', url: 'https://example.com/budget' }],
};

function setup() {
  const managers = new Map<string, FobManagerRecord>();
  const docs = new Map<string, RegisterRecord>();
  const events: RegisterEvent[] = [];
  const touched: string[] = [];
  const copied: string[] = [];
  const all = (register: Register) =>
    [...docs].filter(([k]) => k.startsWith(`${register}/`)).map(([, r]) => r);
  const deps: RegisterDeps = {
    run: (fn) =>
      fn({
        manager: async (p) => managers.get(p) ?? null,
        record: async (register, id) => docs.get(`${register}/${id}`) ?? null,
        staysIn: async (room) => all('stays').filter((s) => s.values.room === room),
        put: (register, r) => void docs.set(`${register}/${r.id}`, r),
        touchRoom: (room) => void touched.push(room),
        remove: (register, id) => void docs.delete(`${register}/${id}`),
        addEvent: (e) => void events.push(e),
      }),
    list: async (register, max) => all(register).slice(0, max),
    copy: async (register) => {
      copied.push(register);
      return 0;
    },
    now: () => NOW,
    portalAccess: async (uid) =>
      uid === 'boss' ? { active: true, role: 'Super Admin', name: 'Boss' } : null,
    warn: jest.fn(),
  };
  const call = (who: ReturnType<typeof token> | undefined, action: object) =>
    registerCall(deps, who, action);
  const t = {
    docs,
    events,
    touched,
    copied,
    deps,
    call,
    save: (
      register: Register,
      {
        id = GOOD[register][0],
        version = 0,
        who = boss,
        ...over
      }: Record<string, unknown> & {
        id?: string;
        version?: number;
        who?: ReturnType<typeof token>;
        values?: object;
      } = {},
    ) =>
      call(who, {
        action: 'save',
        register,
        id,
        version,
        values: over.values ?? GOOD[register][1],
      }),
    remove: (register: Register, version = 1, who = boss) =>
      call(who, { action: 'remove', register, id: GOOD[register][0], version }),
    add: (name: string, areas: ManagerArea[]) =>
      managers.set(personKey(`${name}@example.com`), {
        email: `${name}@example.com`,
        name,
        role: 'manager',
        areas,
        active: true,
        by: 'Boss',
        at: NOW,
      }),
  };
  return t;
}

describe('who may use a list', () => {
  it.each([
    ['vehicles', 'parking'],
    ['violations', 'parking'],
    ['rooms', 'housing'],
    ['stays', 'housing'],
    ['repairs', 'maintenance'],
  ] as const)('%s belongs to %s', async (register, area) => {
    const t = setup();
    t.add('amina', [area]);
    t.add(
      'sara',
      (['fobs', 'parking', 'housing', 'maintenance'] as const).filter((a) => a !== area),
    );
    if (register === 'stays') await t.save('rooms');
    for (const who of [token('Sara'), token('Stranger')]) {
      await expect(t.call(who, { action: 'list', register })).rejects.toMatchObject(
        refusal('not-manager'),
      );
      await expect(t.save(register, { who })).rejects.toMatchObject(refusal('not-manager'));
      await expect(t.remove(register, 1, who)).rejects.toMatchObject(refusal('not-manager'));
    }
    // Nobody else can make the server read the portal.
    expect(t.copied).toEqual([]);
    await expect(t.call(undefined, { action: 'list', register })).rejects.toMatchObject({
      code: 'unauthenticated',
    });
    await t.save(register, { who: token('Amina') });
    await expect(t.call(token('Amina'), { action: 'list', register })).resolves.toMatchObject({
      records: [{ id: GOOD[register][0], version: 1, updatedBy: 'amina' }],
      full: false,
    });
  });

  it('lets every manager read staff links, and only leads change them', async () => {
    const t = setup();
    t.add('amina', ['fobs']);
    await t.save('staffLinks');
    await expect(
      t.call(token('Amina'), { action: 'list', register: 'staffLinks' }),
    ).resolves.toMatchObject({ records: [{ values: { title: 'Budget' } }] });
    await expect(t.save('staffLinks', { who: token('Amina'), id: 'link-2' })).rejects.toMatchObject(
      refusal('not-lead'),
    );
    await expect(t.remove('staffLinks', 1, token('Amina'))).rejects.toMatchObject(
      refusal('not-lead'),
    );
    await expect(
      t.call(token('Stranger'), { action: 'list', register: 'staffLinks' }),
    ).rejects.toMatchObject(refusal('not-manager'));
  });
});

describe('what may be saved', () => {
  it.each(['vehicles', 'violations', 'rooms', 'repairs', 'staffLinks'] as const)(
    'refuses a %s record with something missing, unknown or too long',
    async (register) => {
      const t = setup();
      const [, good] = GOOD[register];
      const first = Object.keys(good)[0]!;
      for (const values of [
        { ...good, [first]: '' },
        { ...good, extra: 'x' },
        { ...good, notes: 'x'.repeat(1001) },
      ]) {
        await expect(t.save(register, { values })).rejects.toMatchObject(INVALID);
      }
      expect(t.docs.size).toBe(0);
      await expect(t.save(register)).resolves.toBeDefined();
    },
  );

  it('refuses bad links, dates and amounts', async () => {
    const t = setup();
    await t.save('rooms');
    const bad = (register: Register, over: object) =>
      expect(t.save(register, { values: { ...GOOD[register][1], ...over } })).rejects.toMatchObject(
        INVALID,
      );
    await bad('staffLinks', { url: 'javascript:alert(1)' });
    await bad('staffLinks', { url: 'http://example.com' });
    await bad('violations', { date: '2026-12-25' });
    await bad('stays', { until: '2027-01-03' });
    await bad('vehicles', { from: '2027-02-01', until: '2027-01-01' });
    await bad('repairs', { cost: '-4' });
    await bad('repairs', { state: 'gone' });
  });

  it('keeps one record per vehicle, however its plate was typed', async () => {
    const t = setup();
    await t.save('vehicles');
    expect(t.docs.get('vehicles/IN-ABC123')?.values).toMatchObject({
      plate: 'ABC123',
      region: 'IN',
    });
    await expect(
      t.save('vehicles', { values: { ...car, plate: 'ABC-123', name: 'Someone Else' } }),
    ).rejects.toMatchObject(refusal('exists'));
    // An id that isn't that plate's would let one vehicle in twice.
    await expect(t.save('vehicles', { id: 'IN-OTHER1' })).rejects.toMatchObject(INVALID);
    await expect(
      t.save('vehicles', { version: 1, values: { ...car, plate: 'NEW1' } }),
    ).rejects.toMatchObject(INVALID);
  });
});

describe('two managers at once', () => {
  it('refuses a change to something that has changed, and takes the same save twice', async () => {
    const t = setup();
    await t.save('repairs');
    await t.save('repairs');
    expect(t.events).toHaveLength(1);
    const values = { ...GOOD.repairs[1], notes: 'Second visit' };
    await t.save('repairs', { version: 1, values });
    await expect(
      t.save('repairs', { version: 1, values: { ...values, notes: 'Other' } }),
    ).rejects.toMatchObject(refusal('changed'));
    await expect(t.remove('repairs', 1)).rejects.toMatchObject(refusal('changed'));
    await t.remove('repairs', 2);
    await expect(t.remove('repairs', 2)).resolves.toEqual({ removed: true });
    await expect(t.save('repairs', { version: 2, values })).rejects.toMatchObject(
      refusal('changed'),
    );
    expect(t.docs.size).toBe(0);
    expect(t.events.map((e) => e.type)).toEqual(['added', 'changed', 'removed']);
  });
});

describe('rooms and stays', () => {
  it('never puts two people in one room, but lets one arrive as another leaves', async () => {
    const t = setup();
    await t.save('rooms');
    await t.save('rooms', { id: 'room-2', values: { name: '102' } });
    await t.save('stays');
    const next = (over: object, id = 'stay-2') =>
      t.save('stays', { id, values: { ...stay, name: 'Omar Example', ...over } });
    for (const over of [
      {},
      { from: '2027-01-07', until: '2027-01-10' },
      { from: '2027-01-01', until: '2027-01-20' },
      { from: '2027-01-05', until: '2027-01-05' },
    ]) {
      await expect(next(over)).rejects.toMatchObject(refusal('room-taken'));
    }
    await next({ from: '2027-01-08', until: '2027-01-10' });
    await next({ room: 'room-2' }, 'stay-3');
    expect(t.touched).toEqual(['room-1', 'room-1', 'room-2']);
    // Its own old dates don't count against a stay.
    await t.save('stays', { version: 1, values: { ...stay, from: '2027-01-03' } });
    await expect(
      t.save('stays', { id: 'stay-3', version: 1, values: { ...stay } }),
    ).rejects.toMatchObject(refusal('room-taken'));
  });

  it('keeps a room that has stays, and lets it be renamed', async () => {
    const t = setup();
    await expect(t.save('stays')).rejects.toMatchObject(refusal('changed'));
    await t.save('rooms');
    await t.save('stays');
    await t.save('rooms', { version: 1, values: { name: '101A' } });
    await expect(t.remove('rooms', 2)).rejects.toMatchObject(refusal('in-use'));
    await t.remove('stays');
    await t.remove('rooms', 2);
    expect(t.docs.size).toBe(0);
  });
});

it('ignores stays that have ended, and still opens the list when the portal can\u2019t be read', async () => {
  const t = setup();
  await t.save('rooms');
  const old = { ...stay, from: '2026-12-01', until: '2026-12-23' };
  await t.save('stays', { id: 'old-stay', values: old });
  await t.save('stays', { values: { ...stay, from: '2026-12-20' } });
  t.deps.copy = () => Promise.reject(new Error('Amina'));
  await expect(t.call(boss, { action: 'list', register: 'stays' })).resolves.toMatchObject({
    notCopied: 0,
  });
  expect(JSON.stringify((t.deps.warn as jest.Mock).mock.calls)).not.toContain('Amina');
});

it('says who changed what, without saying what it held', async () => {
  const t = setup();
  await t.save('rooms');
  await t.save('stays');
  await t.save('vehicles');
  await t.remove('vehicles');
  expect(t.events[1]).toEqual({
    register: 'stays',
    recordId: 'stay-1',
    type: 'added',
    at: NOW,
    byUid: 'boss',
    byName: 'Boss',
  });
  expect(JSON.stringify(t.events)).not.toMatch(/Amina|ABC123/);
});

it('says when there is more than it sent', async () => {
  const t = setup();
  for (let i = 0; i <= LIST_LIMIT; i++) {
    t.docs.set(`rooms/r${i}`, {
      id: `r${i}`,
      version: 1,
      values: { name: `${i}` },
      updatedAt: 1,
      updatedBy: '',
    });
  }
  const reply = await t.call(boss, { action: 'list', register: 'rooms' });
  expect(reply).toMatchObject({ full: true });
  expect((reply as { records: unknown[] }).records).toHaveLength(LIST_LIMIT);
});
