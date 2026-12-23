import { planNotifications, type PlannedNotification } from './planner';
import { allOn, at, decDays, decExtras } from './fixtures.testutil';
import { applyPlan, type NotificationsApi, type ScheduledRequest } from './scheduler';

function fakeApi(initial: ScheduledRequest[] = []) {
  const store = new Map<string, ScheduledRequest>(initial.map((r) => [r.identifier, r]));
  const api: NotificationsApi = {
    getAllScheduled: jest.fn(async () => [...store.values()]),
    cancel: jest.fn(async (id: string) => {
      store.delete(id);
    }),
    schedule: jest.fn(async (req: ScheduledRequest) => {
      store.set(req.identifier, req);
    }),
    ensureChannels: jest.fn(async () => {}),
  };
  return { api, store };
}

const plan = (now: Date, days = decDays): PlannedNotification[] =>
  planNotifications({ now, days, extras: decExtras, settings: allOn() });

describe('applyPlan', () => {
  it('schedules everything on a clean slate with DATE triggers and our ids', async () => {
    const { api, store } = fakeApi();
    const p = plan(at('2026-12-01', '00:00'));
    await applyPlan(p, api);
    expect(api.schedule).toHaveBeenCalledTimes(p.length);
    const first = store.get(p[0]!.id)!;
    expect(first.content.data).toMatchObject({ plannedId: p[0]!.id });
    expect(first.trigger.date).toEqual(p[0]!.fireAt);
    expect(first.trigger.channelId).toBe('prayer');
    expect(api.ensureChannels).toHaveBeenCalled();
  });

  it('does not reschedule unchanged notifications', async () => {
    const { api } = fakeApi();
    const p = plan(at('2026-12-01', '00:00'));
    await applyPlan(p, api);
    (api.schedule as jest.Mock).mockClear();
    (api.cancel as jest.Mock).mockClear();
    await applyPlan(p, api);
    expect(api.schedule).not.toHaveBeenCalled();
    expect(api.cancel).not.toHaveBeenCalled();
  });

  it('cancels old ids and schedules new ones after a schedule change', async () => {
    const { api, store } = fakeApi();
    const now = at('2026-12-01', '00:00');
    const p1 = plan(now);
    await applyPlan(p1, api);
    // Masjid moves Asr athan on Dec 1 by 10 minutes.
    const days = decDays.map((d) =>
      d.date === '2026-12-01'
        ? { ...d, athan: { ...d.athan, asr: new Date(d.athan.asr!.getTime() + 600_000) } }
        : d,
    );
    const p2 = plan(now, days);
    (api.schedule as jest.Mock).mockClear();
    await applyPlan(p2, api);
    const changed = '2026-12-01:athan:asr:0';
    expect(api.schedule).toHaveBeenCalledTimes(1);
    expect((api.schedule as jest.Mock).mock.calls[0][0].identifier).toBe(changed);
    expect(store.get(changed)!.trigger.date).toEqual(
      new Date(decDays[0]!.athan.asr!.getTime() + 600_000),
    );
  });

  it('cancels ids that dropped out of the plan', async () => {
    const { api, store } = fakeApi();
    await applyPlan(plan(at('2026-12-01', '00:00')), api);
    const later = plan(at('2026-12-01', '12:00'));
    await applyPlan(later, api);
    expect([...store.keys()].sort()).toEqual(later.map((x) => x.id).sort());
  });

  it('cancels foreign notifications scheduled by an older plan only by our id set', async () => {
    const { api, store } = fakeApi();
    await applyPlan(plan(at('2026-12-01', '00:00')), api);
    await applyPlan([], api);
    expect(store.size).toBe(0);
  });

  it('never cancels notifications it did not create', async () => {
    const foreign: ScheduledRequest = {
      identifier: 'some-other-feature',
      content: { title: 'Event', body: 'x', sound: true, data: { sig: '' } },
      trigger: { date: at('2026-12-30', '10:00'), channelId: 'default' },
    };
    const { api, store } = fakeApi([foreign]);
    await applyPlan(plan(at('2026-12-01', '00:00')), api);
    await applyPlan([], api);
    expect([...store.keys()]).toEqual(['some-other-feature']);
    expect(api.cancel).not.toHaveBeenCalledWith('some-other-feature');
  });

  it('uses the silent channel when the plan is silent', async () => {
    const { api, store } = fakeApi();
    const p = plan(at('2026-12-01', '00:00')).map((x) => ({ ...x, sound: false }));
    await applyPlan(p, api);
    expect(store.get(p[0]!.id)!.trigger.channelId).toBe('prayer-silent');
    expect(store.get(p[0]!.id)!.content.sound).toBe(false);
  });
});
