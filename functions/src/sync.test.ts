import { DEFAULT_CONTENT } from '../../shared/content';
import { MemoryStore } from './scheduleStore.testutil';
import { computeRange, firestoreStore, syncSchedules } from './sync';
import { isNightRun, runSync } from './syncRun';
import { fetchTimings, MasjidalError, type RawTimingsResponse } from './masjidal';
import { createKhateebRefresh } from './khateebRefresh';
import { fixtureForRange, loadFixture } from '../test/fixtures';

const log = { info: jest.fn(), warn: jest.fn() };
const NOW = new Date('2026-12-23T15:00:00Z');
const SHEET_URL = 'https://sheet.test/secret.csv';
const csv = (row: string) =>
  new Response(`Date,First Khutbah,Second Khutbah\n${row}\n`, {
    headers: { 'content-type': 'text/csv' },
  });

describe('computeRange', () => {
  const r = (iso: string) => computeRange(new Date(iso));
  it('today to month end outside the last 7 days', () => {
    expect(r('2026-12-23T15:00:00Z')).toEqual({ start: '2026-12-23', end: '2026-12-31' });
    expect(r('2027-01-01T15:00:00Z')).toEqual({ start: '2027-01-01', end: '2027-01-31' });
  });
  it('stays inside the month in the last 7 days', () => {
    expect(r('2026-12-25T15:00:00Z')).toEqual({ start: '2026-12-25', end: '2026-12-31' });
  });
  it('asks for the whole next month, and only that, when told to', () => {
    const next = (iso: string) => computeRange(new Date(iso), { nextMonth: true });
    expect(next('2026-12-25T15:00:00Z')).toEqual({ start: '2027-01-01', end: '2027-01-31' });
    expect(next('2027-01-30T15:00:00Z')).toEqual({ start: '2027-02-01', end: '2027-02-28' });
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
  it('keeps the stored times of a day Masjidal gets wrong, and says so', async () => {
    const { store, run } = setup();
    await run(NOW);
    const before = store.months.get('2026-12')!.days;
    const raw = loadFixture();
    raw.data.timings[23]!.salah.fajr = '6:31 PM';
    raw.data.timings[25]!.iqamah.isha = '9:00 PM';
    const blank = raw.data.timings[24]!.iqamah;
    for (const k of Object.keys(blank) as (keyof typeof blank)[]) blank[k] = '';
    const { problems } = await run(new Date('2026-12-24T15:00:00Z'), async () => raw);
    const after = store.months.get('2026-12')!.days;
    expect(problems).toEqual([expect.stringContaining('Dec 24, 2026')]);
    expect(after).toHaveLength(31);
    expect(after[23]).toEqual(before[23]);
    expect(after[24]).toEqual(before[24]);
    expect(after[25]!.iqamah.isha).toBe('21:00');
  });
  it('an empty answer is a failure, not a successful sync', async () => {
    const { store, run } = setup();
    await run(NOW);
    const raw = loadFixture();
    raw.data.timings = [];
    await expect(run(new Date('2026-12-24T15:00:00Z'), async () => raw)).rejects.toThrow();
    expect(store.meta!.lastSyncedAt).toBe(NOW.toISOString());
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

describe('daytime runs', () => {
  const at = (iso: string) => new Date(iso);
  /** One scheduled run, with the pause kept in memory. */
  function scheduled() {
    const { store } = setup();
    const pause = { on: false };
    const fetchFn = jest.fn(async (range: { start: string; end: string }) =>
      fixtureForRange(range),
    );
    const run = (iso: string) =>
      runSync({
        now: at(iso),
        fetchTimings: fetchFn,
        store,
        log,
        pause: {
          get: async () => pause.on,
          set: async (on) => void (pause.on = on),
        },
      });
    return { store, pause, fetchFn, run };
  }
  const NIGHT = '2026-12-10T08:00:00Z';
  const DAY = '2026-12-10T16:00:00Z';

  it('tells the 3 AM run from the others, in summer too', () => {
    expect(isNightRun(at(NIGHT))).toBe(true);
    expect(isNightRun(at('2027-07-10T07:00:00Z'))).toBe(true);
    expect(isNightRun(at('2026-12-10T12:00:00Z'))).toBe(false); // 7 AM
    expect(isNightRun(at('2026-12-11T01:00:00Z'))).toBe(false); // 8 PM
  });

  it('asks for today and tomorrow only, and stores a change made that day', async () => {
    const { store, fetchFn, run } = scheduled();
    await run(NIGHT);
    fetchFn.mockImplementationOnce(async (range) => {
      const raw = fixtureForRange(range);
      raw.data.timings[0]!.iqamah.isha = '9:30 PM';
      return raw;
    });
    const result = await run(DAY);
    expect(fetchFn).toHaveBeenLastCalledWith({ start: '2026-12-10', end: '2026-12-11' });
    expect(result?.changedMonths).toEqual(['2026-12']);
    const { days } = store.months.get('2026-12')!;
    expect(days).toHaveLength(31);
    expect(days[9]!.iqamah.isha).toBe('21:30');
  });

  it('stays inside the month on its last day, and never asks for a later month', async () => {
    const { fetchFn, run } = scheduled();
    await run(NIGHT);
    await run('2026-12-31T16:00:00Z');
    expect(fetchFn).toHaveBeenLastCalledWith({ start: '2026-12-31', end: '2026-12-31' });
    await run('2026-12-14T16:00:00Z');
    expect(fetchFn).toHaveBeenLastCalledWith({ start: '2026-12-14', end: '2026-12-15' });
  });

  it('stops asking after a refusal until a night run works', async () => {
    const { pause, fetchFn, run } = scheduled();
    await run(NIGHT);
    fetchFn.mockRejectedValueOnce(new MasjidalError('no', 429));
    await expect(run(DAY)).rejects.toBeInstanceOf(MasjidalError);
    fetchFn.mockClear();
    expect(await run('2026-12-10T19:00:00Z')).toBeNull();
    expect(fetchFn).not.toHaveBeenCalled();
    fetchFn.mockRejectedValueOnce(new MasjidalError('no', 429));
    await expect(run('2026-12-11T08:00:00Z')).rejects.toBeInstanceOf(MasjidalError);
    expect(await run('2026-12-11T16:00:00Z')).toBeNull();
    await run('2026-12-12T08:00:00Z');
    expect(pause.on).toBe(false);
    expect(await run('2026-12-12T16:00:00Z')).not.toBeNull();
  });

  it('a later month that is not out yet does not stop the daytime runs', async () => {
    const { pause, fetchFn, run } = scheduled();
    await run(NIGHT);
    fetchFn.mockRejectedValueOnce(new MasjidalError('no', 400));
    await expect(run('2026-12-14T08:00:00Z')).rejects.toBeInstanceOf(MasjidalError);
    expect(fetchFn).toHaveBeenLastCalledWith({ start: '2027-01-01', end: '2027-01-31' });
    expect(pause.on).toBe(false);
    fetchFn.mockRejectedValueOnce(new MasjidalError('no', 403));
    await expect(run('2026-12-21T08:00:00Z')).rejects.toBeInstanceOf(MasjidalError);
    expect(pause.on).toBe(true);
  });

  it('a lost connection or a failed save does not stop them', async () => {
    const { store, pause, fetchFn, run } = scheduled();
    await run(NIGHT);
    fetchFn.mockRejectedValueOnce(new MasjidalError('network'));
    await expect(run(DAY)).rejects.toThrow();
    store.failNextCommit = true;
    await expect(run(DAY)).rejects.toThrow('injected commit failure');
    expect(pause.on).toBe(false);
  });
});

describe('syncSchedules near the end of the month', () => {
  const night = (d: number) => new Date(`2026-12-${d}T07:00:00Z`);
  /** January 2027, made from the December fixture. */
  const january = (): RawTimingsResponse => {
    const raw = loadFixture();
    raw.data.timings.forEach((t, i) => (t.date = `Someday, Jan ${i + 1}, 2027`));
    return raw;
  };
  /** Like Masjidal on 2026-12-25: refuses a range that runs into the next month. */
  const masjidal = (januaryReady: () => boolean) =>
    jest.fn(async (range: { start: string; end: string }) => {
      if (range.start.slice(0, 7) !== range.end.slice(0, 7)) throw new MasjidalError('no', 400);
      if (range.start.startsWith('2026-12')) return fixtureForRange(range);
      if (!januaryReady()) throw new MasjidalError('no', 400);
      return january();
    });

  it('stores the next month first, then goes back to the current one', async () => {
    const { store, run } = setup();
    await run(NOW);
    const f = masjidal(() => true);
    for (const d of [25, 26, 27, 28, 29, 30, 31]) await run(night(d), f as never);
    expect(store.months.get('2027-01')!.days).toHaveLength(31);
    expect(store.months.get('2026-12')!.days).toHaveLength(31);
    expect(f.mock.calls.map(([range]) => range.start)).toEqual([
      '2027-01-01',
      ...[26, 27, 28, 29, 30, 31].map((d) => `2026-12-${d}`),
    ]);
  });

  it('a refused next month never holds up the current one, and is tried again', async () => {
    const { store, run } = setup();
    await run(NOW);
    let ready = false;
    const f = masjidal(() => ready);
    await expect(run(night(25), f as never)).rejects.toBeInstanceOf(MasjidalError);
    await run(night(26), f as never);
    expect(store.meta!.lastSyncedAt).toBe(night(26).toISOString());
    expect(store.months.has('2027-01')).toBe(false);
    ready = true;
    await run(night(27), f as never);
    expect(store.months.get('2027-01')!.days).toHaveLength(31);
    expect(f).toHaveBeenCalledTimes(3); // One request a night.
  });

  it('fetches the current month first when nothing is stored', async () => {
    const { run } = setup();
    const f = masjidal(() => true);
    await run(night(25), f as never);
    expect(f).toHaveBeenCalledWith({ start: '2026-12-01', end: '2026-12-31' });
  });
});

describe('syncSchedules for later months', () => {
  const at = (date: string) => new Date(`${date}T07:00:00Z`);
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  /** Any whole or part month, with the December fixture's times. */
  const answer = ({ start, end }: { start: string; end: string }) => {
    const raw = loadFixture();
    const [y, m] = start.split('-').map(Number) as [number, number];
    const [from, to] = [start, end].map((d) => Number(d.slice(8))) as [number, number];
    raw.data.timings = raw.data.timings.slice(from - 1, to);
    raw.data.timings.forEach((t, i) => (t.date = `Someday, ${MON[m - 1]} ${from + i}, ${y}`));
    return raw;
  };
  const started = async (f = jest.fn(async (r: { start: string; end: string }) => answer(r))) => {
    const { store, run } = setup();
    await run(at('2027-01-02'), f as never);
    f.mockClear();
    return { store, f, night: (date: string) => run(at(date), f as never) };
  };

  it('fetches one a week, without Iqamah or Jumuah, up to three months ahead', async () => {
    const { store, f, night } = await started();
    for (const d of ['06', '07', '08', '14', '21']) await night(`2027-01-${d}`);
    expect(f.mock.calls.map(([r]) => `${r.start} ${r.end}`)).toEqual([
      '2027-01-06 2027-01-31',
      '2027-02-01 2027-02-28',
      '2027-01-08 2027-01-31',
      '2027-03-01 2027-03-31',
      '2027-04-01 2027-04-30',
    ]);
    const february = store.months.get('2027-02')!;
    expect(february.athanOnly).toBe(true);
    expect(february.days).toHaveLength(28);
    for (const day of february.days) {
      expect(day.athan.fajr).not.toBeNull();
      expect(Object.values(day.iqamah).every((t) => t === null)).toBe(true);
      expect(day.jumuah).toEqual([]);
    }
    expect(store.meta!.months['2027-02']!.hash).toBe(february.hash);
    expect(store.months.get('2027-01')!.athanOnly).toBeUndefined();
  });

  it('leaves the current month alone once all three are stored', async () => {
    const { f, night } = await started();
    for (const d of ['07', '14', '21']) await night(`2027-01-${d}`);
    f.mockClear();
    await night('2027-02-02'); // February was Athan only, so it is fetched whole first.
    await night('2027-02-07');
    await night('2027-02-14');
    expect(f.mock.calls.map(([r]) => r.start)).toEqual(['2027-02-01', '2027-05-01', '2027-02-14']);
  });

  it('gets the Iqamah times in the last week, and then the month is complete', async () => {
    const { store, f, night } = await started();
    await night('2027-01-07');
    const before = store.months.get('2027-02')!.hash;
    f.mockClear();
    for (const d of ['25', '26', '27']) await night(`2027-01-${d}`);
    expect(f.mock.calls.map(([r]) => r.start)).toEqual(['2027-02-01', '2027-01-26', '2027-01-27']);
    const february = store.months.get('2027-02')!;
    expect(february.athanOnly).toBeUndefined();
    expect(february.days[0]!.iqamah.fajr).not.toBeNull();
    expect(february.hash).not.toBe(before);
  });

  it('a refused later month costs one night, and never one near the end of the month', async () => {
    const { store, night } = await started(
      jest.fn(async (r: { start: string; end: string }) => {
        if (!r.start.startsWith('2027-01')) throw new MasjidalError('no', 400);
        return answer(r);
      }),
    );
    await expect(night('2027-01-07')).rejects.toBeInstanceOf(MasjidalError);
    await night('2027-01-08');
    expect(store.meta!.lastSyncedAt).toBe(at('2027-01-08').toISOString());
    await night('2027-01-28');
    expect(store.months.has('2027-02')).toBe(false);
  });

  it('does not tell leads about bad days that far ahead', async () => {
    const { store, night } = await started(
      jest.fn(async (r: { start: string; end: string }) => {
        const raw = answer(r);
        raw.data.timings[3]!.salah.fajr = '6:31 PM';
        return raw;
      }),
    );
    expect((await night('2027-01-07')).problems).toEqual([]);
    expect(store.months.get('2027-02')!.days).toHaveLength(27);
  });

  it('stays Athan only when the khutbah sheet is read', async () => {
    const { store, night } = await started();
    await night('2027-01-07');
    const refresh = createKhateebRefresh({
      store,
      sheetUrl: () => SHEET_URL,
      fetch: (async () => csv('2/5/2027,Sh. Test,Sh. Two')) as typeof fetch,
      clock: () => at('2027-01-08'),
      log,
    });
    const before = store.months.get('2027-02');
    expect(await refresh()).toMatchObject({ ok: true });
    expect(store.months.get('2027-02')).toEqual(before);
  });
});

describe('syncSchedules khateebs', () => {
  const FRIDAY = '2026-12-25';
  const kmap = () =>
    new Map([[FRIDAY, { first: 'Sh. Test One', second: 'Sh. Test Two', topic: 'Example topic' }]]);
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
    for (const c of day(store, FRIDAY).jumuah) expect(c.topic).toBe('Example topic');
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

describe('syncSchedules and a concurrent khateeb refresh', () => {
  const FRIDAY = '2026-12-25';
  const T0 = new Date('2026-12-23T15:00:00.000Z');
  const T1 = new Date('2026-12-23T15:00:05.000Z');
  const names = (first: string) => new Map([[FRIDAY, { first, second: null }]]);
  const firstName = (s: MemoryStore) =>
    s.months.get('2026-12')!.days.find((d) => d.date === FRIDAY)!.jumuah[0]!.khateeb;
  const masjidal = () => jest.fn(async (r: { start: string; end: string }) => fixtureForRange(r));

  async function seeded() {
    const store = new MemoryStore();
    await syncSchedules({
      now: T0,
      clock: () => T0,
      fetchTimings: masjidal(),
      fetchKhateebs: async () => names('Sh. Old'),
      store,
      log,
    });
    return store;
  }
  const refresh = (store: MemoryStore, at: Date, name: string) =>
    createKhateebRefresh({
      store,
      sheetUrl: () => SHEET_URL,
      fetch: (async () => csv(`12/25/2026,${name},`)) as typeof fetch,
      clock: () => at,
      log,
    })();

  it('records the nightly sheet read', async () => {
    const store = await seeded();
    expect(store.khateebState).toEqual({ readAt: T0.toISOString() });
  });

  it('does not record a failed sheet read', async () => {
    const store = new MemoryStore();
    await syncSchedules({
      now: T0,
      fetchTimings: masjidal(),
      fetchKhateebs: async () => {
        throw new Error('down');
      },
      store,
      log,
    });
    expect(store.khateebState).toBeNull();
  });

  it('keeps stored names when the sheet has no Friday rows', async () => {
    const store = await seeded();
    await syncSchedules({
      now: T1,
      clock: () => T1,
      fetchTimings: masjidal(),
      fetchKhateebs: async () => new Map(),
      store,
      log,
    });
    expect(firstName(store)).toBe('Sh. Old');
    expect(store.khateebState!.readAt).toBe(T0.toISOString());
  });

  it('an older sheet read committed after a refresh does not undo the newer name', async () => {
    const store = await seeded();
    let now = T0;
    const fetchTimingsFn = masjidal();
    await syncSchedules({
      now: T0,
      clock: () => now,
      fetchTimings: fetchTimingsFn,
      fetchKhateebs: async () => {
        now = T1;
        await refresh(store, T1, 'Sh. New');
        return names('Sh. Old');
      },
      store,
      log,
    });
    expect(firstName(store)).toBe('Sh. New');
    expect(store.khateebState!.readAt).toBe(T1.toISOString());
    expect(store.meta!.months['2026-12']!.hash).toBe(store.months.get('2026-12')!.hash);
    expect(fetchTimingsFn).toHaveBeenCalledTimes(1);
  });

  it('a transaction retry re-reads the months and never refetches Masjidal or the sheet', async () => {
    const store = await seeded();
    const fetchTimingsFn = masjidal();
    const sheet = jest.fn(async () => names('Sh. Old'));
    store.beforeCommit = async () => {
      await refresh(store, T1, 'Sh. New');
    };
    await syncSchedules({
      now: T0,
      clock: () => T0,
      fetchTimings: fetchTimingsFn,
      fetchKhateebs: sheet,
      store,
      log,
    });
    expect(firstName(store)).toBe('Sh. New');
    expect(fetchTimingsFn).toHaveBeenCalledTimes(1);
    expect(sheet).toHaveBeenCalledTimes(1);
  });

  it('keeps the stored names when a refresh read the sheet in the same millisecond', async () => {
    const store = await seeded();
    await refresh(store, T1, 'Sh. New');
    await syncSchedules({
      now: T1,
      clock: () => T1,
      fetchTimings: masjidal(),
      fetchKhateebs: async () => names('Sh. Old'),
      store,
      log,
    });
    expect(firstName(store)).toBe('Sh. New');
  });

  it('a newer nightly read replaces names from an earlier refresh', async () => {
    const store = await seeded();
    await refresh(store, T0, 'Sh. Refresh');
    await syncSchedules({
      now: T1,
      clock: () => T1,
      fetchTimings: masjidal(),
      fetchKhateebs: async () => names('Sh. Nightly'),
      store,
      log,
    });
    expect(firstName(store)).toBe('Sh. Nightly');
  });
});

describe('firestoreStore', () => {
  it('reads and writes through one transaction, at the expected paths', async () => {
    const docs = new Map<string, unknown>([['meta/khateebs', { slotAt: NOW.toISOString() }]]);
    const ref = (path: string) => ({ path });
    const get = async (r: { path: string }) => ({
      exists: docs.has(r.path),
      data: () => docs.get(r.path),
    });
    const store = firestoreStore({
      collection: (c: string) => ({ doc: (id: string) => ({ ...ref(`${c}/${id}`), get }) }),
      doc: ref,
      runTransaction: async (fn: (t: never) => Promise<unknown>) =>
        fn({ get, set: (r: { path: string }, d: unknown) => docs.set(r.path, d) } as never),
    } as never);
    const state = await store.transaction(async (tx) => {
      const s = await tx.getKhateebState();
      expect(await tx.getMeta()).toBeNull();
      expect(await tx.getMonth('2026-12')).toBeNull();
      tx.setKhateebState({ ...s, readAt: NOW.toISOString() });
      return s;
    });
    expect(state).toEqual({ slotAt: NOW.toISOString() });
    expect(docs.get('meta/khateebs')).toEqual({
      slotAt: NOW.toISOString(),
      readAt: NOW.toISOString(),
    });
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

  it('gives the reason Masjidal refused, without the key', async () => {
    const refuse = (body: string) =>
      fetchTimings(
        { start: '2026-12-25', end: '2027-01-31' },
        {
          apiKey: 'msj_sk_SECRET',
          fetch: (async () => new Response(body, { status: 400 })) as typeof fetch,
        },
      );
    await expect(
      refuse(JSON.stringify({ message: 'Range too long\nfor msj_sk_SECRET' })),
    ).rejects.toThrow('Masjidal responded with HTTP 400: Range too long for [key]');
    await expect(refuse('<html>')).rejects.toThrow(/^Masjidal responded with HTTP 400$/);
  });
});

describe('syncSchedules and Sunday School', () => {
  const { school } = DEFAULT_CONTENT;
  const run = (
    store: MemoryStore,
    readSchool: () => Promise<typeof school | null>,
    raw?: RawTimingsResponse,
  ) =>
    syncSchedules({
      now: NOW,
      fetchTimings: async (range) => raw ?? fixtureForRange(range),
      store,
      log,
      readSchool,
    });
  const dhuhr = (store: MemoryStore, d: number) => {
    const day = store.months.get('2026-12')!.days[d - 1]!;
    return [day.iqamah.dhuhr, day.dhuhrForSchool];
  };

  it('stores 2:10 PM, and why, on the Sundays with school only', async () => {
    const store = new MemoryStore();
    await run(store, async () => school);
    expect(dhuhr(store, 6)).toEqual(['14:10', true]);
    expect(dhuhr(store, 13)).toEqual(['14:10', true]);
    expect(dhuhr(store, 14)).toEqual(['13:30', undefined]);
    expect(dhuhr(store, 20)).toEqual(['13:30', undefined]); // winter break
  });

  it('goes back to the usual time when a lead changes the dates', async () => {
    const store = new MemoryStore();
    const fall = { ...school.fall, ends: '2026-12-31' };
    await run(store, async () => ({ ...school, fall }));
    expect(dhuhr(store, 27)).toEqual(['14:10', true]);
    const res = await run(store, async () => school);
    expect(res.changedMonths).toEqual(['2026-12']);
    expect(dhuhr(store, 27)).toEqual(['13:30', undefined]);
  });

  it('keeps what is stored, and still updates the rest, when the dates cannot be read', async () => {
    const store = new MemoryStore();
    const fall = { ...school.fall, ends: '2026-12-31' };
    await run(store, async () => ({ ...school, fall }));
    const raw = loadFixture();
    raw.data.timings[26]!.iqamah.isha = '8:00 PM';
    await run(
      store,
      async () => {
        throw new Error('offline');
      },
      raw,
    );
    expect(dhuhr(store, 27)).toEqual(['14:10', true]);
    expect(store.months.get('2026-12')!.days[26]!.iqamah.isha).toBe('20:00');
  });

  it('keeps the reason with a stored time when that day arrives blank', async () => {
    const store = new MemoryStore();
    const fall = { ...school.fall, ends: '2026-12-31' };
    await run(store, async () => ({ ...school, fall }));
    const raw = loadFixture();
    const { iqamah } = raw.data.timings[26]!;
    for (const k of Object.keys(iqamah) as (keyof typeof iqamah)[]) iqamah[k] = 'N/A' as never;
    await run(store, async () => ({ ...school, fall }), raw);
    expect(dhuhr(store, 27)).toEqual(['14:10', true]);
  });
});
