import { appStorage } from '../state/storage';
import { getDefaults } from '../state/settings';
import { PERSIST_BUSTER, PERSIST_KEY } from '../data/persist';
import { monthKey } from '../data/useMonthSchedule';
import { coldStartDeps } from './coldStart';
import { makeMonth } from '../data/testUtils';

const DEC = makeMonth(
  '2026-12',
  Array.from({ length: 31 }, (_, i) => i + 1),
);

function persistCache(months: unknown[], buster = PERSIST_BUSTER) {
  appStorage.set(
    PERSIST_KEY,
    JSON.stringify({
      timestamp: Date.now(),
      buster,
      clientState: {
        mutations: [],
        queries: months.map((m) => ({
          queryKey: monthKey((m as { month: string }).month),
          queryHash: 'x',
          state: { status: 'success', data: m, dataUpdatedAt: Date.now() },
        })),
      },
    }),
  );
}

function persistSettings(enabled: boolean) {
  const s = getDefaults();
  s.notifications.enabled = enabled;
  appStorage.set('settings', JSON.stringify({ state: s, version: 1 }));
}

beforeEach(() => appStorage.clearAll());

describe('coldStartDeps (background task in a fresh JS runtime)', () => {
  const now = new Date('2026-12-23T15:00:00Z');

  it('reads cached days and persisted settings straight from storage', async () => {
    persistCache([DEC]);
    persistSettings(true);
    const deps = coldStartDeps(() => now);
    const { days, extras } = await deps.getDays();
    expect(days.length).toBeGreaterThan(0);
    expect(days[0]!.date >= '2026-12-22').toBe(true);
    expect(days.every((d) => d.date.startsWith('2026-12'))).toBe(true);
    expect(Object.keys(extras)).toContain('2026-12-23');
    expect((await deps.getSettings()).enabled).toBe(true);
  });

  it('with nothing persisted: no days, notifications off (never invents reminders)', async () => {
    const deps = coldStartDeps(() => now);
    expect((await deps.getDays()).days).toEqual([]);
    expect((await deps.getSettings()).enabled).toBe(false);
  });

  it('ignores a corrupt cache, a wrong buster and an invalid month', async () => {
    appStorage.set(PERSIST_KEY, '{not json');
    expect((await coldStartDeps(() => now).getDays()).days).toEqual([]);
    persistCache([DEC], 'old-buster');
    expect((await coldStartDeps(() => now).getDays()).days).toEqual([]);
    persistCache([{ ...DEC, days: [{ date: 'nope' }] }]);
    expect((await coldStartDeps(() => now).getDays()).days).toEqual([]);
  });
});
