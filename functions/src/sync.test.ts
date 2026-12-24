import { computeRange, MemoryStore, syncSchedules } from './sync';
import { fetchTimings, MasjidalError, type RawTimingsResponse } from './masjidal';
import { fixtureForRange, loadFixture } from '../test/fixtures';

const log = { info: jest.fn(), warn: jest.fn() };
const NOW = new Date('2026-12-23T15:00:00Z');

describe('computeRange', () => {
  const r = (iso: string) => computeRange(new Date(iso));
  it('today to month end outside the last 7 days', () => {
    expect(r('2026-12-23T15:00:00Z')).toEqual({ start: '2026-12-23', end: '2026-12-31' });
    expect(r('2027-01-01T15:00:00Z')).toEqual({ start: '2027-01-01', end: '2027-01-31' });
  });
  it('extends to next month in the last 7 days', () => {
    expect(r('2026-12-25T15:00:00Z')).toEqual({ start: '2026-12-25', end: '2027-01-31' });
    expect(r('2027-02-22T15:00:00Z')).toEqual({ start: '2027-02-22', end: '2027-03-31' });
  });
  it('uses the masjid-local date', () => {
    expect(r('2026-12-24T03:00:00Z')).toEqual({ start: '2026-12-23', end: '2026-12-31' });
  });
});

function setup() {
  const store = new MemoryStore();
  const fetchFn = jest.fn(async (range: { start: string; end: string }) => fixtureForRange(range));
  const run = (now: Date, f: (...a: never[]) => Promise<RawTimingsResponse> = fetchFn as never) =>
    syncSchedules({ now, fetchTimings: f as never, store, log });
  return { store, fetchFn, run };
}

describe('syncSchedules', () => {
  it('later runs fetch only today to month end and keep earlier days', async () => {
    const { store, fetchFn, run } = setup();
    await run(NOW);
    await run(new Date('2026-12-24T15:00:00Z'));
    expect(fetchFn).toHaveBeenLastCalledWith({ start: '2026-12-24', end: '2026-12-31' });
    expect(store.months.get('2026-12')!.days).toHaveLength(31);
  });

  it('first run backfills the whole current month in one fetch', async () => {
    const { store, fetchFn, run } = setup();
    await run(NOW);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn).toHaveBeenCalledWith({ start: '2026-12-01', end: '2026-12-31' });
    expect(store.months.get('2026-12')!.days).toHaveLength(31);
    expect(store.meta!.months['2026-12']!.hash).toBe(store.months.get('2026-12')!.hash);
    expect(store.commits).toBe(1);
  });
  it('second identical run writes only meta', async () => {
    const { store, run } = setup();
    await run(NOW);
    const first = store.months.get('2026-12')!;
    const later = new Date('2026-12-24T15:00:00Z');
    const res = await run(later);
    expect(res.changedMonths).toEqual([]);
    expect(store.months.get('2026-12')).toBe(first);
    expect(store.months.get('2026-12')!.fetchedAt).toBe(NOW.toISOString());
    expect(store.meta!.lastSyncedAt).toBe(later.toISOString());
    expect(store.commits).toBe(2);
  });
  it('rewrites the month when an iqamah changes', async () => {
    const { store, run } = setup();
    await run(NOW);
    const before = store.months.get('2026-12')!.hash;
    const raw = loadFixture();
    raw.data.timings[22]!.iqamah.isha = '8:00 PM';
    const later = new Date('2026-12-24T15:00:00Z');
    await run(later, async () => raw);
    const m = store.months.get('2026-12')!;
    expect(m.hash).not.toBe(before);
    expect(m.days[22]!.iqamah.isha).toBe('20:00');
    expect(m.fetchedAt).toBe(later.toISOString());
  });
  it('partial fetch keeps earlier stored days', async () => {
    const { store, run } = setup();
    await run(NOW);
    await run(new Date('2026-12-23T16:00:00Z'), async () =>
      loadFixture('masjidal-2026-12-23.json'),
    );
    expect(store.months.get('2026-12')!.days).toHaveLength(31);
  });
  it('commit failure leaves the store unchanged', async () => {
    const { store, run } = setup();
    store.failNextCommit = true;
    await expect(run(NOW)).rejects.toThrow('injected commit failure');
    expect(store.months.size).toBe(0);
    expect(store.meta).toBeNull();
  });
  it('malformed response throws and writes nothing', async () => {
    const { store } = setup();
    const f = async (range: { start: string; end: string }) =>
      fetchTimings(range, {
        apiKey: 'msj_sk_SECRET',
        fetch: (async () =>
          new Response(JSON.stringify({ data: {} }), { status: 200 })) as typeof fetch,
      });
    await expect(syncSchedules({ now: NOW, fetchTimings: f, store, log })).rejects.toBeInstanceOf(
      MasjidalError,
    );
    expect(store.months.size).toBe(0);
    expect(store.meta).toBeNull();
  });
});

describe('syncSchedules khateebs', () => {
  const FRIDAY = '2026-12-25';
  const kmap = () => new Map([[FRIDAY, { first: 'Sh. Test One', second: 'Sh. Test Two' }]]);
  const run = (
    store: MemoryStore,
    fetchKhateebs?: () => Promise<Map<string, { first: string | null; second: string | null }>>,
    now = NOW,
  ) =>
    syncSchedules({
      now,
      fetchTimings: (async (r: { start: string; end: string }) => fixtureForRange(r)) as never,
      store,
      log,
      fetchKhateebs,
    });
  const day = (s: MemoryStore, d: string) =>
    s.months.get('2026-12')!.days.find((x) => x.date === d)!;

  it('sets khateeb by congregation order, null when missing', async () => {
    const store = new MemoryStore();
    const f = jest.fn(async () => kmap());
    await run(store, f);
    expect(f).toHaveBeenCalledTimes(1);
    const j = day(store, FRIDAY).jumuah;
    expect(j.length).toBeGreaterThan(0);
    expect(j[0]!.khateeb).toBe('Sh. Test One');
    if (j.length > 1) expect(j[1]!.khateeb).toBe('Sh. Test Two');
    for (const c of j.slice(2)) expect(c.khateeb).toBeNull();
    // Friday with no entry
    for (const c of day(store, '2026-12-11').jumuah) expect(c.khateeb).toBeNull();
    // Non-Friday has no jumuah khateeb to set
    for (const c of day(store, '2026-12-23').jumuah) expect(c.khateeb).toBeUndefined();
  });
  it('a changed name rewrites the month', async () => {
    const store = new MemoryStore();
    await run(store, async () => kmap());
    const h = store.months.get('2026-12')!.hash;
    await run(
      store,
      async () => new Map([[FRIDAY, { first: 'Sh. New', second: null }]]),
      new Date('2026-12-24T15:00:00Z'),
    );
    expect(store.months.get('2026-12')!.hash).not.toBe(h);
    expect(day(store, FRIDAY).jumuah[0]!.khateeb).toBe('Sh. New');
  });
  it('on failure carries over stored names, warns, and still syncs', async () => {
    const store = new MemoryStore();
    await run(store, async () => kmap());
    log.warn.mockClear();
    await run(
      store,
      async () => {
        throw new Error('sheet down');
      },
      new Date('2026-12-24T15:00:00Z'),
    );
    expect(log.warn).toHaveBeenCalled();
    expect(day(store, FRIDAY).jumuah[0]!.khateeb).toBe('Sh. Test One');
  });
  it('on failure with nothing stored leaves the field absent but syncs', async () => {
    const store = new MemoryStore();
    await run(store, async () => {
      throw new Error('sheet down');
    });
    expect(store.months.get('2026-12')!.days).toHaveLength(31);
    expect(day(store, FRIDAY).jumuah[0]).not.toHaveProperty('khateeb');
  });
  it('without fetchKhateebs no khateeb field is added', async () => {
    const store = new MemoryStore();
    await run(store);
    for (const d of store.months.get('2026-12')!.days)
      for (const c of d.jumuah) expect(c).not.toHaveProperty('khateeb');
  });
});

describe('fetchTimings', () => {
  it('sends headers, and errors never contain the key', async () => {
    const key = 'msj_sk_SECRET';
    const ok = jest.fn(async () => new Response(JSON.stringify(loadFixture()), { status: 200 }));
    await fetchTimings(
      { start: '2026-12-23', end: '2026-12-31' },
      { apiKey: key, fetch: ok as never },
    );
    const [url, init] = ok.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.masjidal.com/timings?start_date=2026-12-23&end_date=2026-12-31');
    expect(init.headers).toEqual({
      Accept: 'application/vnd.masjidal.com.v1+json',
      'x-api-key': key,
    });
    for (const f of [
      async () => new Response('nope', { status: 429 }),
      async () => new Response('not json', { status: 200 }),
      async () => {
        throw new Error(`boom ${key}`);
      },
    ]) {
      const err = await fetchTimings(
        { start: 'a', end: 'b' },
        { apiKey: key, fetch: f as never },
      ).catch((e) => e);
      expect(err).toBeInstanceOf(MasjidalError);
      expect(String(err.message)).not.toContain(key);
    }
  });
});
