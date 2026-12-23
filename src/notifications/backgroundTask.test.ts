import { planNotifications } from './planner';
import { allOn, at, decDays, decExtras } from './fixtures.testutil';
import { TOPUP_TASK_NAME, runTopUp } from './backgroundTask';
import type { NotificationsApi, ScheduledRequest } from './scheduler';

function fakeApi() {
  const store = new Map<string, ScheduledRequest>();
  const api: NotificationsApi = {
    getAllScheduled: async () => [...store.values()],
    cancel: async (id) => {
      store.delete(id);
    },
    schedule: async (r) => {
      store.set(r.identifier, r);
    },
    ensureChannels: async () => {},
  };
  return { api, store };
}

describe('top-up', () => {
  it('uses the agreed task name', () => {
    expect(TOPUP_TASK_NAME).toBe('isgl-notification-topup');
  });

  it('extends a half-used window to later days and stays within the cap', async () => {
    const { api, store } = fakeApi();
    const deps = {
      getDays: async () => ({ days: decDays, extras: decExtras }),
      getSettings: async () => allOn(),
    };
    const start = at('2026-12-01', '00:00');
    await runTopUp(deps, start, api);
    const first = [...store.values()].map((r) => r.trigger.date.getTime());
    const firstEnd = Math.max(...first);
    const firstStart = Math.min(...first);

    // Half the window has elapsed.
    const half = new Date((firstStart + firstEnd) / 2);
    await runTopUp(deps, half, api);
    const after = [...store.values()].map((r) => r.trigger.date.getTime());
    expect(store.size).toBeLessThanOrEqual(60);
    expect(Math.max(...after)).toBeGreaterThan(firstEnd);
    expect(Math.min(...after)).toBeGreaterThan(half.getTime());
    // Matches a fresh plan at that time.
    const expected = planNotifications({
      now: half,
      days: decDays,
      extras: decExtras,
      settings: allOn(),
    });
    expect([...store.keys()].sort()).toEqual(expected.map((x) => x.id).sort());
  });

  it('cancels everything when notifications are disabled', async () => {
    const { api, store } = fakeApi();
    const on = { days: decDays, extras: decExtras };
    await runTopUp(
      { getDays: async () => on, getSettings: async () => allOn() },
      at('2026-12-01', '00:00'),
      api,
    );
    expect(store.size).toBeGreaterThan(0);
    await runTopUp(
      { getDays: async () => on, getSettings: async () => ({ ...allOn(), enabled: false }) },
      at('2026-12-01', '01:00'),
      api,
    );
    expect(store.size).toBe(0);
  });
});
