import { PLANNER_OWNER, type NotificationsApi, type ScheduledRequest } from './scheduler';
import { allOn, at, decDayDocs, decDays, decExtras, notif } from './fixtures.testutil';
import { noticeRevisions, replan, type SnapshotStore } from './replan';
import { MASJID } from '../config/masjid';
import { resolveDay } from '../domain/time';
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
    present: jest.fn(async () => {}),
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
  snapshots: memoryStore(),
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

function memoryStore(): SnapshotStore & { value: ReturnType<SnapshotStore['read']> } {
  const box = {
    value: null as ReturnType<SnapshotStore['read']>,
    read: () => box.value,
    write: (v: NonNullable<ReturnType<SnapshotStore['read']>>) => {
      box.value = v;
    },
  };
  return box;
}

describe('noticeRevisions', () => {
  const now = at('2026-12-10', '09:00');
  const revised = decDayDocs.map((d) =>
    resolveDay(
      d.date === '2026-12-18' ? { ...d, iqamah: { ...d.iqamah, fajr: '07:30' } } : d,
      MASJID.timeZone,
    ),
  );

  it('records on the first run without alerting, then alerts once for a revised time', async () => {
    const { api } = fakeApi();
    const store = memoryStore();
    const settings = notif();
    expect(await noticeRevisions({ now, days: decDays, settings, api, store })).toBe(0);
    expect(api.present).not.toHaveBeenCalled();

    expect(await noticeRevisions({ now, days: revised, settings, api, store })).toBe(1);
    expect(api.present).toHaveBeenCalledWith({
      title: 'ISGL updated a prayer time',
      body: 'Fri, Dec 18: Fajr Iqamah 7:15 AM → 7:30 AM',
      sound: true,
    });

    // Already announced: the next read with the same times is quiet.
    expect(await noticeRevisions({ now, days: revised, settings, api, store })).toBe(0);
    expect(api.present).toHaveBeenCalledTimes(1);
  });

  it('stays quiet when time-change alerts are off, but keeps what it saw up to date', async () => {
    const { api } = fakeApi();
    const store = memoryStore();
    const settings = notif({ timeChanges: false });
    await noticeRevisions({ now, days: decDays, settings, api, store });
    await noticeRevisions({ now, days: revised, settings, api, store });
    expect(api.present).not.toHaveBeenCalled();
    expect(store.value!['2026-12-18']!.fajr).toBe('07:30');
  });

  it('keeps the last snapshot when there is no data', async () => {
    const { api } = fakeApi();
    const store = memoryStore();
    await noticeRevisions({ now, days: decDays, settings: notif(), api, store });
    const kept = store.value;
    await noticeRevisions({ now, days: [], settings: notif(), api, store });
    expect(store.value).toBe(kept);
  });
});
