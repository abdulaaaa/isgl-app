import { PLANNER_OWNER, type NotificationsApi, type ScheduledRequest } from './scheduler';
import { allOn, at, decDays, decExtras } from './fixtures.testutil';
import { replan } from './replan';
import { planNotifications } from './planner';
import type { PermissionsApi } from './permissions';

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

const perms = (status: string): PermissionsApi => ({
  getPermissions: jest.fn(async () => ({
    status,
    granted: status === 'granted',
    canAskAgain: true,
  })),
  requestPermissions: jest.fn(async () => ({ status, granted: false, canAskAgain: true })),
});

const req = (id: string, owner?: string): ScheduledRequest => ({
  identifier: id,
  content: { title: 't', body: 'b', sound: true, data: { owner, plannedId: id, sig: 's' } },
  trigger: { date: new Date(0), channelId: 'prayer' },
});

const now = at('2026-12-01', '00:00');
const input = (enabled: boolean) => ({
  now,
  days: decDays,
  extras: decExtras,
  settings: { ...allOn(), enabled },
});

describe('replan', () => {
  it('disabled: cancels only our own requests and never touches permissions', async () => {
    const { api, store } = fakeApi([req('a', PLANNER_OWNER), req('foreign', 'someone-else')]);
    const p = perms('granted');
    const r = await replan({ ...input(false), api, permissions: p });
    expect(r).toEqual({ status: 'disabled' });
    expect([...store.keys()]).toEqual(['foreign']);
    expect(p.getPermissions).not.toHaveBeenCalled();
    expect(p.requestPermissions).not.toHaveBeenCalled();
  });

  it('enabled + granted: schedules the planned count', async () => {
    const { api } = fakeApi();
    const expected = planNotifications(input(true)).length;
    expect(expected).toBeGreaterThan(0);
    const r = await replan({ ...input(true), api, permissions: perms('granted') });
    expect(r).toEqual({ status: 'scheduled', count: expected });
    expect(api.schedule).toHaveBeenCalledTimes(expected);
  });

  it.each(['denied', 'undetermined'])(
    'enabled + %s: schedules nothing, never prompts',
    async (s) => {
      const { api } = fakeApi();
      const p = perms(s);
      const r = await replan({ ...input(true), api, permissions: p });
      expect(r).toEqual({ status: 'no-permission' });
      expect(api.schedule).not.toHaveBeenCalled();
      expect(p.requestPermissions).not.toHaveBeenCalled();
    },
  );
});
