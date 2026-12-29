import type { Fob, FobEvent, FobRequest } from '../../../shared/fobs';
import { memoryFobStore } from './memoryStore.testutil';
import { IMPORT_AGE, importPortalFobs } from './portalImport';
import type { FobStore } from './store';

const T0 = 1_700_000_000_000;

type Row = Record<string, unknown>;

function row(id: string, over: Row = {}): Row {
  return {
    requestId: id,
    requestType: 'Key Fob',
    status: 'Completed',
    name: 'Sample Person',
    email: ' Sample.Person@Example.com ',
    phone: '+1 (765) 555-0100',
    details: 'Needs access',
    fobNumber: '0042',
    submittedAt: 1000,
    lastUpdated: 2000,
    fobIssuedAt: 1500,
    archived: false,
    ...over,
  };
}

const other = (id: string, over: Row = {}) =>
  row(id, {
    name: 'Other Person',
    email: 'other@example.com',
    phone: '765-555-0199',
    ...over,
  });

const portal = (...rows: Row[]) => Object.fromEntries(rows.map((r) => [String(r.requestId), r]));

function setup() {
  const m = memoryFobStore();
  let time = T0;
  let data: unknown = null;
  let reads: string[] = [];
  const spied: FobStore = {
    ...m.store,
    run: (fn) =>
      m.store.run((tx) =>
        fn({
          ...tx,
          request: (id) => (reads.push(`request ${id}`), tx.request(id)),
          fob: (key) => (reads.push(`fob ${key}`), tx.fob(key)),
        }),
      ),
  };
  return {
    m,
    spied,
    now: () => time,
    reads: () => reads,
    /** A later import of this portal data, outside the throttle window. */
    run(next: unknown = data, store: FobStore = spied) {
      data = next;
      time += 61_000;
      reads = [];
      return importPortalFobs({
        store,
        readPortal: async () => data,
        now: () => time,
        maxAgeMs: 60_000,
      });
    },
    req: (id: string) => m.get<FobRequest>(`fobRequests/portal-${id}`),
    fob: (key = '42') => m.get<Fob>(`fobs/${key}`),
    events: (id: string) => m.allEvents().filter((e: FobEvent) => e.requestId === `portal-${id}`),
    state: () =>
      m.get<{ startedAt: number; hashes: Record<string, string> }>('fobState/portalImport'),
  };
}

describe('throttle', () => {
  it('does not read the portal again until the last import is old enough', async () => {
    const maxAgeMs = 60_000;
    const t = setup();
    const readPortal = jest.fn(async () => null);
    let time = T0;
    const go = () => importPortalFobs({ store: t.m.store, readPortal, now: () => time, maxAgeMs });
    await expect(go()).resolves.toEqual({ status: 'done', written: 0, skipped: 0 });
    time += 59_999;
    await expect(go()).resolves.toEqual({ status: 'throttled' });
    expect(readPortal).toHaveBeenCalledTimes(1);
    time += 1;
    await expect(go()).resolves.toMatchObject({ status: 'done' });
    expect(readPortal).toHaveBeenCalledTimes(2);
  });

  it('lets only one of two simultaneous calls read', async () => {
    const t = setup();
    const readPortal = jest.fn(async () => null);
    const go = () =>
      importPortalFobs({ store: t.m.store, readPortal, now: () => T0, maxAgeMs: 60_000 });
    const results = await Promise.all([go(), go()]);
    expect(results.map((r) => r.status).sort()).toEqual(['done', 'throttled']);
    expect(readPortal).toHaveBeenCalledTimes(1);
  });

  it('propagates a portal failure, and lets a manager try again after a minute', async () => {
    const t = setup();
    const readPortal = jest.fn(async () => {
      throw new Error('portal down');
    });
    let time = T0;
    const go = (maxAgeMs: number) =>
      importPortalFobs({ store: t.m.store, readPortal, now: () => time, maxAgeMs });
    await expect(go(IMPORT_AGE.manager)).rejects.toThrow('portal down');
    await expect(go(IMPORT_AGE.manager)).resolves.toEqual({ status: 'throttled' });
    time += 60_000;
    await expect(go(IMPORT_AGE.member)).resolves.toEqual({ status: 'throttled' });
    expect(readPortal).toHaveBeenCalledTimes(1);
    await expect(go(IMPORT_AGE.manager)).rejects.toThrow('portal down');
  });
});

describe('reading records', () => {
  it('maps a record to a request and a fob', async () => {
    const t = setup();
    await expect(
      t.run(portal(row('a1', { requesterUpdate: 'Collect on Friday' }))),
    ).resolves.toEqual({ status: 'done', written: 1, skipped: 0 });
    expect(t.req('a1')).toEqual({
      id: 'portal-a1',
      uid: null,
      kind: 'permanent',
      status: 'active',
      name: 'Sample Person',
      email: 'sample.person@example.com',
      phone: '7655550100',
      reason: null,
      note: 'Needs access',
      visitStart: null,
      visitEnd: null,
      partySize: null,
      purpose: null,
      message: 'Collect on Friday',
      fobKey: '42',
      numberMissing: false,
      isTest: false,
      source: 'portal',
      portalId: 'a1',
      appManaged: false,
      createdAt: 1000,
      updatedAt: 2000,
    });
    expect(t.fob()).toEqual({
      number: '0042',
      status: 'active',
      uid: null,
      holderName: 'Sample Person',
      holderEmail: 'sample.person@example.com',
      holderPhone: '7655550100',
      requestId: 'portal-a1',
      otherRequestIds: [],
      issuedAt: 1500,
      expiresAt: null,
      doorUpdate: { state: 'none', by: null, at: null },
      updatedAt: 2000,
    });
  });

  it.each([
    ['Submitted', 'pending'],
    ['Received', 'pending'],
    [' in progress ', 'pending'],
    ['Ready for Pickup', 'ready'],
    ['Completed', 'active'],
    ['RESTORED', 'active'],
    ['Lost', 'lost'],
    ['Returned', 'returned'],
    ['Revoked', 'revoked'],
    ['Deactivated', 'revoked'],
    ['Declined', 'rejected'],
    ['Rejected', 'rejected'],
    ['Cancelled', 'cancelled'],
    ['Canceled', 'cancelled'],
  ])('maps portal status %s to %s', async (status, expected) => {
    const t = setup();
    await t.run(portal(row('a1', { status })));
    expect(t.req('a1')!.status).toBe(expected);
    const holds = ['ready', 'active', 'lost', 'returned', 'revoked'].includes(expected);
    expect(t.req('a1')!.fobKey).toBe(holds ? '42' : null);
    expect(t.req('a1')!.numberMissing).toBe(false);
    expect(t.fob()?.status ?? null).toBe(holds ? expected : null);
    if (holds) {
      const needed = expected === 'lost' || expected === 'revoked';
      expect(t.fob()!.doorUpdate.state).toBe(needed ? 'needed' : 'none');
    }
  });

  it('skips and counts unusable rows without throwing', async () => {
    const t = setup();
    const result = await t.run({
      a: null,
      b: 'text',
      c: row('c', { requestId: undefined }),
      d: row('d', { name: '  ' }),
      e: row('e', { status: 'Unheard Of' }),
      f: row('f', { status: 7 }),
      g: row('g', { status: 'constructor' }),
      __h__: row('__h__'),
      ok: row('ok'),
    });
    expect(result).toEqual({ status: 'done', written: 1, skipped: 8 });
    expect(await t.m.store.allRequests()).toHaveLength(1);
  });

  it('tolerates missing and wrongly typed fields', async () => {
    const t = setup();
    await t.run(
      portal({
        requestId: 'a1',
        name: 'Sample Person',
        status: 'Submitted',
        email: 5,
        phone: {},
        details: ['x'],
        submittedAt: 'yesterday',
        lastUpdated: -4,
      }),
    );
    expect(t.req('a1')).toMatchObject({
      email: '',
      phone: '',
      note: '',
      message: null,
      createdAt: T0 + 61_000,
      updatedAt: T0 + 61_000,
    });
  });

  it('falls back from submittedAt to lastUpdated, and cuts long details', async () => {
    const t = setup();
    await t.run(portal(row('a1', { submittedAt: 0, details: 'x'.repeat(900), fobIssuedAt: 0 })));
    expect(t.req('a1')).toMatchObject({ createdAt: 2000, updatedAt: 2000 });
    expect(t.req('a1')!.note).toHaveLength(500);
    expect(t.fob()!.issuedAt).toBeNull();
  });

  it('makes a safe document id and keeps the original portal id', async () => {
    const t = setup();
    const id = `test.ab/c ${'z'.repeat(200)}`;
    await t.run({ k: row(id) });
    const [stored] = await t.m.store.allRequests();
    expect(stored!.id).toBe(`portal-test_ab_c_${'z'.repeat(200)}`.slice(0, 128));
    expect(stored!.portalId).toBe(id);
    expect(stored!.isTest).toBe(true);
  });

  it('skips the second of two ids that would share a document', async () => {
    const t = setup();
    await expect(t.run(portal(row('a.1'), row('a_1')))).resolves.toMatchObject({
      written: 1,
      skipped: 1,
    });
    expect(t.req('a_1')!.portalId).toBe('a.1');
  });

  it.each(['', 'blue one'])('flags a held fob whose number is %p', async (fobNumber) => {
    const t = setup();
    await t.run(
      portal(
        row('r', { status: 'Ready for Pickup', fobNumber }),
        row('a', { fobNumber }),
        row('l', { status: 'Lost', fobNumber }),
        row('b', { status: 'Returned', fobNumber }),
        row('v', { status: 'Revoked', fobNumber }),
        row('p', { status: 'Submitted', fobNumber }),
      ),
    );
    for (const id of ['r', 'a', 'l']) {
      expect(t.req(id)).toMatchObject({ fobKey: null, numberMissing: true });
    }
    for (const id of ['b', 'v', 'p']) {
      expect(t.req(id)).toMatchObject({ fobKey: null, numberMissing: false });
    }
    expect(await t.m.store.allFobs()).toEqual([]);
  });

  it.each([null, undefined, 'junk'])('imports nothing from %p and deletes nothing', async (v) => {
    const t = setup();
    await t.run(portal(row('a1')));
    await expect(t.run(v ?? null)).resolves.toEqual({ status: 'done', written: 0, skipped: 0 });
    expect(t.req('a1')).not.toBeNull();
    expect(t.fob()).not.toBeNull();
  });
});

describe('only changes cost anything', () => {
  it('an unchanged second run only claims the slot', async () => {
    const t = setup();
    await t.run(portal(row('a1'), other('b1', { status: 'Submitted' })));
    const before = t.m.writes();
    const hashes = t.state()!.hashes;
    await expect(t.run()).resolves.toEqual({ status: 'done', written: 0, skipped: 0 });
    expect(t.m.writes()).toBe(before + 1);
    expect(t.reads()).toEqual([]);
    expect(t.state()!.hashes).toEqual(hashes);
    expect(Object.keys(hashes).sort()).toEqual(['a1', 'b1']);
  });

  it('reads and writes only the changed record', async () => {
    const t = setup();
    await t.run(portal(row('a1'), other('b1', { fobNumber: '7' })));
    await t.run(portal(row('a1'), other('b1', { fobNumber: '7', details: 'new words' })));
    expect(t.reads().filter((r) => r.includes('a1') || r === 'fob 42')).toEqual([]);
    expect(t.req('b1')!.note).toBe('new words');
  });

  it('tries a failed record again next time', async () => {
    const t = setup();
    const failing: FobStore = {
      ...t.m.store,
      run: (fn) =>
        t.m.store.run((tx) =>
          fn({
            ...tx,
            putRequest: (r) => {
              if (r.portalId === 'b1') throw new Error('boom');
              tx.putRequest(r);
            },
          }),
        ),
    };
    const data = portal(row('a1'), other('b1', { fobNumber: '7' }));
    await expect(t.run(data, failing)).resolves.toEqual({
      status: 'done',
      written: 1,
      skipped: 1,
    });
    expect(Object.keys(t.state()!.hashes)).toEqual(['a1']);
    expect(t.fob('7')).toBeNull();
    await expect(t.run()).resolves.toMatchObject({ written: 1, skipped: 0 });
    expect(t.req('b1')!.fobKey).toBe('7');
  });

  it('merges hashes with the state as it is at the end', async () => {
    const t = setup();
    const readPortal = async () => {
      t.m.seed('fobState/portalImport', { startedAt: 5, hashes: { elsewhere: 'h' } });
      return portal(row('a1'));
    };
    await importPortalFobs({ store: t.m.store, readPortal, now: () => T0, maxAgeMs: 60_000 });
    expect(t.state()!.startedAt).toBe(5);
    expect(Object.keys(t.state()!.hashes).sort()).toEqual(['a1', 'elsewhere']);
  });

  it('keeps each transaction to 50 records without a number', async () => {
    const t = setup();
    const sizes: number[] = [];
    const counting: FobStore = {
      ...t.m.store,
      run: (fn) => {
        let n = 0;
        return t.m.store
          .run((tx) => fn({ ...tx, putRequest: (r) => (n++, tx.putRequest(r)) }))
          .finally(() => sizes.push(n));
      },
    };
    const rows = Array.from({ length: 120 }, (_, i) => row(`p${i}`, { status: 'Submitted' }));
    await expect(t.run(portal(...rows), counting)).resolves.toMatchObject({ written: 120 });
    expect(sizes.filter((n) => n > 0)).toEqual([50, 50, 20]);
  });
});

describe('events', () => {
  it('records the first import with the admin notes, then only status changes', async () => {
    const t = setup();
    await t.run(portal(row('a1', { status: 'Submitted', adminNotes: 'Paid cash' })));
    expect(t.events('a1')).toMatchObject([
      { type: 'imported', actorUid: null, actorName: 'Portal', note: 'Paid cash', fobKey: null },
    ]);
    await t.run(portal(row('a1', { status: 'Submitted', adminNotes: 'Paid by card' })));
    expect(t.events('a1')).toHaveLength(1);
    await t.run(portal(row('a1', { status: 'Completed', adminNotes: 'Paid by card' })));
    expect(t.events('a1').map((e) => e.note)).toEqual(['Paid cash', 'Portal status: Completed']);
    await t.run();
    expect(t.events('a1')).toHaveLength(2);
  });

  it('has a null note without admin notes', async () => {
    const t = setup();
    await t.run(portal(row('a1')));
    expect(t.events('a1')[0]!.note).toBeNull();
  });
});

describe('one fob, several records', () => {
  const all = async (t: ReturnType<typeof setup>) => ({
    requests: (await t.m.store.allRequests()).map((r) => [r.id, r.fobKey, r.numberMissing]).sort(),
    fobs: await t.m.store.allFobs(),
  });

  it.each([
    ['the same email', { phone: '765-555-0111' }],
    ['the same phone when an email is empty', { email: '' }],
  ])('joins records of one person by %s', async (_, over) => {
    const t = setup();
    await t.run(portal(row('old', { status: 'Returned', lastUpdated: 9000 }), row('new', over)));
    expect(t.fob()).toMatchObject({
      requestId: 'portal-new',
      otherRequestIds: ['portal-old'],
      status: 'active',
    });
    expect(t.req('old')).toMatchObject({ fobKey: '42', numberMissing: false });
    expect(t.req('new')).toMatchObject({ fobKey: '42', numberMissing: false });
  });

  it.each([
    ['different emails despite one phone', { email: 'else@example.com' }],
    ['only a name in common', { email: '', phone: '' }],
  ])('treats records as different people: %s', async (_, over) => {
    const t = setup();
    await t.run(portal(row('a', { lastUpdated: 3000 }), row('b', over)));
    expect(t.fob()).toMatchObject({ requestId: 'portal-a', otherRequestIds: [] });
    expect(t.req('b')).toMatchObject({ fobKey: null, numberMissing: true });
  });

  it.each([
    ['Lost', 'Returned'],
    ['Ready for Pickup', 'Lost'],
    ['Completed', 'Revoked'],
  ])('%s beats %s even when older', async (winner, loser) => {
    const t = setup();
    await t.run(
      portal(row('w', { status: winner }), other('x', { status: loser, lastUpdated: 9000 })),
    );
    expect(t.fob()!.requestId).toBe('portal-w');
  });

  it('gives the same result in any order, across separate runs', async () => {
    const rows = [
      row('a', { lastUpdated: 3000 }),
      row('b', { status: 'Returned' }),
      other('c', { lastUpdated: 4000 }),
    ];
    const results = [];
    for (const order of [
      [0, 1, 2],
      [2, 1, 0],
      [1, 2, 0],
    ]) {
      const t = setup();
      const seen: Row[] = [];
      for (const i of order) {
        seen.push(rows[i]!);
        await t.run(portal(...seen));
      }
      results.push(await all(t));
    }
    const once = setup();
    await once.run(portal(...rows));
    const expected = await all(once);
    expect(expected.requests).toEqual([
      ['portal-a', null, true],
      ['portal-b', null, false], // handed back, so its number is not missed
      ['portal-c', '42', false],
    ]);
    for (const r of results) expect(r).toEqual(expected);
  });

  it('adds no event when an unchanged record only loses its fob', async () => {
    const t = setup();
    await t.run(portal(row('a')));
    await t.run(portal(row('a'), other('c', { lastUpdated: 4000 })));
    expect(t.req('a')).toMatchObject({ fobKey: null, numberMissing: true });
    expect(t.events('a')).toHaveLength(1);
  });

  it('keeps a confirmed door update while the fob stays the same', async () => {
    const t = setup();
    await t.run(portal(row('a', { status: 'Lost' })));
    const done = { state: 'done', by: 'Manager', at: 1 };
    t.m.seed('fobs/42', { ...t.fob()!, doorUpdate: done });
    await t.run(portal(row('a', { status: 'Lost', details: 'edited' })));
    expect(t.fob()!.doorUpdate).toEqual(done);
  });
});

describe('what the app owns', () => {
  it('keeps a uid already on the request', async () => {
    const t = setup();
    await t.run(portal(row('a')));
    t.m.seed('fobRequests/portal-a', { ...t.req('a')!, uid: 'u1' });
    await t.run(portal(row('a', { details: 'edited' })));
    expect(t.req('a')!.uid).toBe('u1');
    expect(t.fob()!.uid).toBe('u1');
  });

  it('never overwrites an app managed request or its fob', async () => {
    const t = setup();
    await t.run(portal(row('a')));
    const mine = { ...t.req('a')!, appManaged: true, note: 'by app' };
    t.m.seed('fobRequests/portal-a', mine);
    const fob = t.fob();
    await t.run(portal(row('a', { status: 'Revoked', fobNumber: '7' })));
    expect(t.req('a')).toEqual(mine);
    expect(t.fob()).toEqual(fob);
    expect(t.fob('7')).toBeNull();
    expect(t.events('a')).toHaveLength(1);
  });

  it.each([
    ['an app managed request', { appManaged: true }],
    ['a request from the app', { source: 'app' }],
  ])('never reassigns the fob of %s', async (_, over) => {
    const t = setup();
    await t.run(portal(row('a')));
    t.m.seed('fobRequests/portal-a', { ...t.req('a')!, ...over });
    const fob = t.fob()!;
    await t.run(
      portal(
        row('a'),
        other('c', { lastUpdated: 9000 }),
        row('same', { status: 'Returned', lastUpdated: 9000 }),
      ),
    );
    expect(t.fob()).toEqual({ ...fob, otherRequestIds: ['portal-same'] });
    expect(t.req('c')).toMatchObject({ fobKey: null, numberMissing: true });
    expect(t.req('same')).toMatchObject({ fobKey: '42', numberMissing: false });
  });

  it('drops a joined record from an app fob when its number is corrected', async () => {
    const t = setup();
    await t.run(portal(row('a')));
    t.m.seed('fobRequests/portal-a', { ...t.req('a')!, appManaged: true });
    await t.run(portal(row('a'), row('same')));
    await t.run(portal(row('a'), row('same', { fobNumber: '7' })));
    expect(t.fob()).toMatchObject({ requestId: 'portal-a', otherRequestIds: [] });
    expect(t.fob('7')!.requestId).toBe('portal-same');
  });
});

describe('a corrected number', () => {
  it('deletes the old fob', async () => {
    const t = setup();
    await t.run(portal(row('a')));
    await t.run(portal(row('a', { fobNumber: '43' })));
    expect(t.fob()).toBeNull();
    expect(t.fob('43')!.requestId).toBe('portal-a');
    expect(t.req('a')!.fobKey).toBe('43');
  });

  it('hands the old fob to the next record that has it', async () => {
    const t = setup();
    await t.run(portal(row('a', { lastUpdated: 3000 }), other('c')));
    await t.run(portal(row('a', { fobNumber: '43', lastUpdated: 5000 }), other('c')));
    expect(t.fob()).toMatchObject({ requestId: 'portal-c', holderName: 'Other Person' });
    expect(t.req('c')).toMatchObject({ fobKey: '42', numberMissing: false });
  });

  it('also releases the fob when the record goes back to pending', async () => {
    const t = setup();
    await t.run(portal(row('a')));
    await t.run(portal(row('a', { status: 'Submitted' })));
    expect(t.fob()).toBeNull();
    expect(t.req('a')!.fobKey).toBeNull();
  });

  it('keeps the fob of a record that has left the portal', async () => {
    const t = setup();
    await t.run(portal(row('a'), row('b', { status: 'Returned' })));
    await t.run(portal(row('b', { status: 'Returned', fobNumber: '7' })));
    expect(t.fob()).toMatchObject({ requestId: 'portal-a', otherRequestIds: [] });
    expect(t.fob('7')!.requestId).toBe('portal-b');
  });
});

describe('records that should not be flagged or imported', () => {
  const row = (over: object) => ({
    requestType: 'Key Fob',
    name: 'Amina Example',
    email: 'amina@example.com',
    phone: '765-555-0101',
    fobNumber: '42',
    submittedAt: 1_000,
    lastUpdated: 2_000,
    ...over,
  });
  const run = async (portal: object) => {
    const m = memoryFobStore();
    const result = await importPortalFobs({
      store: m.store,
      readPortal: async () => portal,
      now: () => 1_800_000_000_000,
      maxAgeMs: 60_000,
    });
    return { m, result };
  };

  it('does not ask for the number of a fob that was handed back and given to someone else', async () => {
    const { m } = await run({
      A: row({ requestId: 'A', status: 'Returned' }),
      B: row({
        requestId: 'B',
        status: 'Completed',
        name: 'Sam Example',
        email: 'sam@example.com',
      }),
    });
    expect(m.get('fobs/42')).toMatchObject({ requestId: 'portal-B', otherRequestIds: [] });
    expect(m.get('fobRequests/portal-A')).toMatchObject({ fobKey: null, numberMissing: false });
  });

  it('skips a record of another request type', async () => {
    const { m, result } = await run({
      A: row({ requestId: 'A', status: 'Completed', requestType: 'Room Booking' }),
    });
    expect(result).toEqual({ status: 'done', written: 0, skipped: 1 });
    expect(m.get('fobs/42')).toBeNull();
  });
});
