import type { DayScheduleDoc, MonthScheduleDoc } from '../../shared/schema';
import { createKhateebRefresh, refreshReply } from './khateebRefresh';
import { MemoryStore } from './scheduleStore.testutil';
import { hashMonth, syncSchedules } from './sync';
import { fixtureForRange } from '../test/fixtures';

const SHEET_URL = 'https://sheet.test/secret.csv';
const NOW = new Date('2026-12-23T15:00:00.000Z');
const later = (ms: number) => new Date(NOW.getTime() + ms);
const TZ = 'America/Indiana/Indianapolis';

const sheet = (...rows: string[]) =>
  new Response(['Date,First Khutbah,Second Khutbah,Topic', ...rows].join('\n'), {
    headers: { 'content-type': 'text/csv' },
  });
const OLD = [
  '12/11/2026,Sh. Past,',
  '12/25/2026,Sh. Old,Sh. Two',
  '1/1/2027,Sh. Jan,',
  '2/5/2027,Sh. Feb,',
];
const NEW = [
  '12/11/2026,Sh. Past,',
  '12/25/2026,Sh. New,Sh. Two',
  '1/1/2027,Sh. Jan,',
  '2/5/2027,Sh. Changed,',
];

/** December from the real sync, January and February copied from a December Friday. */
async function seeded() {
  const store = new MemoryStore();
  await syncSchedules({
    now: NOW,
    clock: () => later(-3_600_000),
    fetchTimings: async (r) => fixtureForRange(r),
    fetchKhateebs: async () =>
      new Map([
        ['2026-12-11', { first: 'Sh. Past', second: null }],
        ['2026-12-25', { first: 'Sh. Old', second: 'Sh. Two' }],
      ]),
    store,
    log: { info: jest.fn(), warn: jest.fn() },
  });
  const friday = store.months.get('2026-12')!.days.find((d) => d.date === '2026-12-25')!;
  for (const [month, date, name] of [
    ['2027-01', '2027-01-01', 'Sh. Jan'],
    ['2027-02', '2027-02-05', 'Sh. Feb'],
  ] as const) {
    const days: DayScheduleDoc[] = [
      {
        ...friday,
        date,
        jumuah: friday.jumuah.map((c, i) => ({ ...c, khateeb: i === 0 ? name : null })),
      },
    ];
    const doc: MonthScheduleDoc = {
      ...store.months.get('2026-12')!,
      month,
      days,
      hash: hashMonth(TZ, days),
    };
    store.months.set(month, doc);
    store.meta!.months[month] = { hash: doc.hash };
  }
  return store;
}

function setup(store: MemoryStore, rows: () => string[] = () => NEW) {
  let now = NOW;
  const log = { info: jest.fn(), warn: jest.fn() };
  const fetch = jest.fn(async (_url: unknown, _init?: unknown) => sheet(...rows()));
  const make = () =>
    createKhateebRefresh({
      store,
      sheetUrl: () => SHEET_URL,
      fetch: fetch as unknown as typeof globalThis.fetch,
      clock: () => now,
      log,
    });
  return {
    fetch,
    log,
    make,
    run: make(),
    at: (d: Date) => {
      now = d;
    },
  };
}

const names = (s: MemoryStore, month: string, date: string) =>
  s.months
    .get(month)!
    .days.find((d) => d.date === date)!
    .jumuah.map((c) => c.khateeb);
const times = (m: MonthScheduleDoc) =>
  m.days.map((d) => ({ ...d, jumuah: d.jumuah.map(({ label, time }) => ({ label, time })) }));
const snapshot = (s: MemoryStore) => structuredClone({ months: s.months, meta: s.meta });

describe('khateeb refresh', () => {
  it('a changed name updates only that month khateebs and hash', async () => {
    const store = await seeded();
    const dec = store.months.get('2026-12')!;
    const jan = store.months.get('2027-01')!;
    const meta = store.meta!;
    const { run } = setup(store);
    expect(await run()).toEqual({ ok: true, changedMonths: ['2026-12'] });
    const next = store.months.get('2026-12')!;
    expect(names(store, '2026-12', '2026-12-25')[0]).toBe('Sh. New');
    expect(times(next)).toEqual(times(dec));
    expect(next.hash).not.toBe(dec.hash);
    expect(next.hash).toBe(hashMonth(TZ, next.days));
    expect(next.fetchedAt).toBe(dec.fetchedAt);
    expect(store.months.get('2027-01')).toBe(jan);
    expect(store.meta).toEqual({
      ...meta,
      months: { ...meta.months, '2026-12': { hash: next.hash } },
    });
  });

  it('puts a new topic on every congregation, and takes it off again', async () => {
    const store = await seeded();
    const topics = () =>
      store.months
        .get('2026-12')!
        .days.find((d) => d.date === '2026-12-25')!
        .jumuah.map((c) => c.topic);
    const bare = store.months.get('2026-12')!.hash;
    let topic = 'Example topic';
    const { run, at } = setup(store, () => [
      `12/25/2026,Sh. Old,Sh. Two,${topic}`,
      '1/1/2027,Sh. Jan,,',
    ]);
    expect(await run()).toEqual({ ok: true, changedMonths: ['2026-12'] });
    expect(topics()).toEqual(['Example topic', 'Example topic']);
    topic = '';
    at(later(120_000));
    expect(await run()).toEqual({ ok: true, changedMonths: ['2026-12'] });
    expect(topics()).toEqual([undefined, undefined]);
    expect(store.months.get('2026-12')!.hash).toBe(bare);
  });

  it('applies to the current and next month only, by masjid date', async () => {
    const store = await seeded();
    const feb = store.months.get('2027-02')!;
    const { run, at } = setup(store, () => [...NEW.slice(0, 2), '1/1/2027,Sh. Jan New,', NEW[3]!]);
    // Already January in UTC, still December at the masjid.
    at(new Date('2027-01-01T03:00:00.000Z'));
    expect(await run()).toEqual({ ok: true, changedMonths: ['2026-12', '2027-01'] });
    expect(names(store, '2027-01', '2027-01-01')[0]).toBe('Sh. Jan New');
    expect(store.months.get('2027-02')).toBe(feb);
  });

  it('writes no schedule docs when names did not change', async () => {
    const store = await seeded();
    const before = { ...snapshot(store), dec: store.months.get('2026-12'), meta0: store.meta };
    const { run } = setup(store, () => OLD);
    expect(await run()).toEqual({ ok: true, changedMonths: [] });
    expect(store.months.get('2026-12')).toBe(before.dec);
    expect(store.meta).toBe(before.meta0);
    expect(store.khateebState).toEqual({
      slotAt: NOW.toISOString(),
      readAt: NOW.toISOString(),
    });
  });

  it('keeps a past Friday missing from the sheet, clears a coming one', async () => {
    const store = await seeded();
    const { run } = setup(store, () => ['1/1/2027,Sh. Jan,']);
    await run();
    expect(names(store, '2026-12', '2026-12-11')[0]).toBe('Sh. Past');
    expect(names(store, '2026-12', '2026-12-25')[0]).toBeNull();
  });

  it('inside the slot does not fetch the sheet or do Firestore work', async () => {
    const store = await seeded();
    const tx = jest.spyOn(store, 'transaction');
    const get = jest.spyOn(store, 'getMonth');
    const { run, fetch, at } = setup(store);
    await run();
    const transactions = tx.mock.calls.length;
    at(later(59_999));
    for (let i = 0; i < 3; i++) expect(await run()).toEqual({ ok: true, changedMonths: [] });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(tx).toHaveBeenCalledTimes(transactions);
    expect(get).not.toHaveBeenCalled();
    at(later(60_000));
    await run();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('shares the slot between instances and concurrent calls', async () => {
    const store = await seeded();
    const { run, make, fetch, at } = setup(store);
    await Promise.all([run(), run(), make()()]);
    expect(fetch).toHaveBeenCalledTimes(1);
    // A second instance learns the slot once, then answers from memory until it ends.
    at(later(30_000));
    const other = make();
    const tx = jest.spyOn(store, 'transaction');
    await other();
    at(later(59_000));
    await other();
    expect(tx).toHaveBeenCalledTimes(1);
    at(later(60_000));
    await other();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it.each([
    [
      'a network failure',
      async () => {
        throw new Error(`fetch failed for ${SHEET_URL}`);
      },
    ],
    ['an error status', async () => new Response('no', { status: 500 })],
    ['a sheet with no Friday rows', async () => sheet()],
    ['a web page instead of CSV', async () => new Response('<html></html>')],
  ])('keeps stored names on %s, without leaking the URL', async (_n, reply) => {
    const store = await seeded();
    const before = snapshot(store);
    const state = store.khateebState;
    const { run, fetch, log, at } = setup(store);
    fetch.mockImplementation(reply);
    expect(await run()).toEqual({ ok: false });
    expect(snapshot(store)).toEqual(before);
    expect(store.khateebState!.readAt).toBe(state!.readAt);
    expect(log.warn).toHaveBeenCalled();
    expect(JSON.stringify([log.warn.mock.calls, log.info.mock.calls])).not.toContain('sheet.test');
    // The failed attempt still used the slot.
    at(later(1000));
    expect(await run()).toEqual({ ok: true, changedMonths: [] });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('reports a Firestore failure without details', async () => {
    const store = await seeded();
    jest.spyOn(store, 'transaction').mockRejectedValue(new Error('internal detail'));
    const { run, fetch, log } = setup(store);
    expect(await run()).toEqual({ ok: false });
    expect(fetch).not.toHaveBeenCalled();
    expect(JSON.stringify(log.warn.mock.calls)).not.toContain('internal detail');
  });

  it('does nothing when no sheet is configured', async () => {
    const store = await seeded();
    const tx = jest.spyOn(store, 'transaction');
    const fetch = jest.fn();
    const run = createKhateebRefresh({
      store,
      sheetUrl: () => '',
      fetch,
      clock: () => NOW,
      log: { info: jest.fn(), warn: jest.fn() },
    });
    expect(await run()).toEqual({ ok: true, changedMonths: [] });
    expect(fetch).not.toHaveBeenCalled();
    expect(tx).not.toHaveBeenCalled();
  });

  it('never calls Masjidal', async () => {
    const store = await seeded();
    const global = jest.spyOn(globalThis, 'fetch');
    const { run, fetch } = setup(store);
    await run();
    expect(fetch.mock.calls.map((c) => c[0])).toEqual([SHEET_URL]);
    expect(global).not.toHaveBeenCalled();
    global.mockRestore();
  });

  it('gives the sheet request a time limit', async () => {
    const store = await seeded();
    const { run, fetch } = setup(store);
    await run();
    expect(fetch.mock.calls[0]![1]).toEqual({ signal: expect.any(AbortSignal) });
  });

  it('does not overwrite names from a newer sheet read', async () => {
    const store = await seeded();
    store.khateebState = { readAt: later(5000).toISOString() };
    const before = snapshot(store);
    const { run } = setup(store);
    expect(await run()).toEqual({ ok: true, changedMonths: [] });
    expect(snapshot(store)).toEqual(before);
    expect(store.khateebState!.readAt).toBe(later(5000).toISOString());
  });
});

describe('refreshReply', () => {
  const ok = async () => ({ ok: true as const, changedMonths: ['2026-12'] });
  it('caches success for a minute at the CDN', async () => {
    expect(await refreshReply('GET', ok)).toEqual({
      status: 200,
      cacheControl: 'public, max-age=0, s-maxage=60',
      body: { ok: true, changedMonths: ['2026-12'] },
    });
  });
  it('caches a failure for 30 seconds', async () => {
    expect(await refreshReply('GET', async () => ({ ok: false }))).toEqual({
      status: 502,
      cacheControl: 'public, max-age=0, s-maxage=30',
      body: { ok: false },
    });
  });
  it.each(['POST', 'HEAD', 'DELETE'])('answers 405 to %s without refreshing', async (method) => {
    const run = jest.fn(ok);
    expect(await refreshReply(method, run)).toMatchObject({ status: 405, body: { ok: false } });
    expect(run).not.toHaveBeenCalled();
  });
});
