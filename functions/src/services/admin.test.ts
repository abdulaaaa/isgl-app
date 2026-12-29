import type { ManagerArea } from '../../../shared/fobs';
import type { ServiceDetailReply, ServiceOverviewReply } from '../../../shared/serviceReplies';
import {
  amina,
  boss,
  DATE,
  friday,
  HOUR,
  jpeg,
  maintenance,
  refusal,
  setup,
  space,
  TODAY,
  yusuf,
} from './testSetup.testutil';

const actions = (requestId: string) => [
  { action: 'detail', requestId },
  { action: 'photo', requestId },
  { action: 'removePhoto', requestId },
  { action: 'setStatus', requestId, status: 'closed', emailThem: false },
  { action: 'approveSpace', requestId },
  { action: 'declineSpace', requestId, message: 'Sorry, no' },
  { action: 'cancelSpaceFor', requestId, message: 'Sorry, no' },
  { action: 'addNote', requestId, note: 'Hello' },
];

describe('who may do what', () => {
  it('refuses everyone who is not a manager, and changes nothing', async () => {
    const t = setup();
    const { id } = await t.submit(amina, space());
    const before = t.everything();
    const all = [{ action: 'overview' }, { action: 'list', kind: 'space' }, ...actions(id)];
    for (const action of all) {
      await expect(t.manage(undefined, action)).rejects.toMatchObject({ code: 'unauthenticated' });
      await expect(t.manage(amina, action)).rejects.toMatchObject(refusal('not-manager'));
    }
    expect(t.everything()).toBe(before);
  });

  it.each<[ManagerArea[], string]>([
    [['maintenance', 'volunteers', 'feedback', 'fobs'], 'not-found'],
    [['fobs'], 'not-manager'],
  ])('refuses a manager of %j for a space request', async (areas, reason) => {
    const t = setup();
    t.addManager(yusuf, areas);
    const { id } = await t.submit(amina, space());
    const before = t.everything();
    for (const action of actions(id)) {
      await expect(t.manage(yusuf, action)).rejects.toMatchObject(refusal(reason));
    }
    await expect(t.manage(yusuf, { action: 'list', kind: 'space' })).rejects.toMatchObject(
      refusal('not-manager'),
    );
    expect(t.everything()).toBe(before);
  });

  it('shows a photo to maintenance managers only', async () => {
    const t = setup();
    t.addManager(yusuf, ['spaces', 'feedback', 'volunteers', 'fobs']);
    const photo = jpeg().toString('base64');
    const { id: requestId } = await t.submit(undefined, maintenance({ photo }));
    await expect(t.manage(yusuf, { action: 'photo', requestId })).rejects.toMatchObject(
      refusal('not-found'),
    );
    t.addManager(yusuf, ['maintenance']);
    await expect(t.manage(yusuf, { action: 'photo', requestId })).resolves.toHaveProperty('photo');
    await t.manage(yusuf, { action: 'removePhoto', requestId });
    expect(t.paths('servicePhotos')).toEqual([]);
    await expect(t.manage(yusuf, { action: 'photo', requestId })).rejects.toMatchObject(
      refusal('not-found'),
    );
  });

  it('counts only the kinds this manager handles', async () => {
    const t = setup();
    t.addManager(yusuf, ['feedback']);
    await t.submit(undefined, friday());
    await t.submit(undefined, maintenance());
    const { kinds } = await t.manage<ServiceOverviewReply>(yusuf, { action: 'overview' });
    expect(kinds).toEqual([
      { kind: 'friday', open: 1 },
      { kind: 'general', open: 0 },
    ]);
  });
});

describe('approving a space', () => {
  const approve = (requestId: string, more = {}) => ({
    action: 'approveSpace',
    requestId,
    ...more,
  });

  it('gives a time to one of two requests, even at the same moment', async () => {
    const t = setup();
    const a = await t.submit(amina, space());
    const b = await t.submit(yusuf, space({ start: '19:30', end: '21:00' }));
    const done = await Promise.allSettled([
      t.manage(boss, approve(a.id)),
      t.manage(boss, approve(b.id)),
    ]);
    expect(done.map((d) => d.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(done.find((d) => d.status === 'rejected')).toMatchObject({
      reason: refusal('space-taken'),
    });
    expect(t.requests().filter((r) => r.status === 'approved')).toHaveLength(1);
  });

  it('allows back to back, another space, and the time again once cancelled', async () => {
    const t = setup();
    const a = await t.submit(amina, space());
    await t.manage(boss, approve(a.id));
    for (const over of [{ start: '20:00', end: '21:00' }, { space: 'kitchen' as const }]) {
      await t.manage(boss, approve((await t.submit(yusuf, space(over))).id));
    }
    const again = await t.submit(yusuf, space());
    await expect(t.manage(boss, approve(again.id))).rejects.toMatchObject(refusal('space-taken'));
    await t.member(amina, { action: 'cancelSpace', requestId: a.id });
    await t.manage(boss, approve(again.id));
  });

  it("checks the portal's bookings too, and shows them", async () => {
    const t = setup();
    t.portal.reservations = {
      a: {
        status: 'Reserved',
        date: DATE,
        startTime: '7:00 PM',
        endTime: '9:00 PM',
        space: 'Basement room / classroom',
        title: 'Dinner',
      },
    };
    const { id } = await t.submit(amina, space());
    const d = await t.manage<ServiceDetailReply>(boss, { action: 'detail', requestId: id });
    expect(d.sameDay).toMatchObject([{ source: 'portal', title: 'Dinner', clashes: true }]);
    await expect(t.manage(boss, approve(id, { checkedByHand: true }))).rejects.toMatchObject(
      refusal('space-taken'),
    );
  });

  it('asks for a check by hand when the portal cannot be read, and records it', async () => {
    const t = setup({ readPortalBookings: async () => Promise.reject(new Error('down')) });
    const { id } = await t.submit(amina, space());
    await expect(t.manage(boss, approve(id))).rejects.toMatchObject(refusal('portal-unreadable'));
    const d = await t.manage<ServiceDetailReply>(boss, approve(id, { checkedByHand: true }));
    expect(d).toMatchObject({ portalChecked: false, request: { status: 'approved' } });
    expect(d.events.map((e) => e.type)).toContain('checkedByHand');
  });

  it('never approves a time that has passed, but can still decline it', async () => {
    const t = setup();
    const { id } = await t.submit(amina, space({ date: TODAY }));
    t.clock.now += 24 * 3_600_000;
    await expect(t.manage(boss, approve(id))).rejects.toMatchObject(refusal('date-passed'));
    await t.manage(boss, { action: 'declineSpace', requestId: id, message: 'Seen too late' });
    expect(t.requests()[0]).toMatchObject({ status: 'declined', message: 'Seen too late' });
  });

  it('emails the person, and keeps the change when that fails', async () => {
    const t = setup();
    const { id } = await t.submit(amina, space());
    t.pushEmail.mockClear();
    t.pushEmail.mockRejectedValueOnce(new Error('amina@example.com'));
    const d = await t.manage<ServiceDetailReply>(boss, approve(id));
    expect(t.pushEmail.mock.calls[0]![0]).toMatchObject({
      to: 'amina@example.com',
      subject: 'Your ISGL space request is approved',
      body: expect.stringContaining(
        'Basement room / classroom on Oct 10, 2026, 6:00 PM to 8:00 PM',
      ),
    });
    expect(d.request.status).toBe('approved');
    expect(d.events.map((e) => e.type)).toContain('emailFailed');
    expect(JSON.stringify(t.warn.mock.calls)).not.toContain('amina');
  });
});

describe('other requests', () => {
  it('moves through its steps and emails only when asked', async () => {
    const t = setup();
    const { id: requestId } = await t.submit(undefined, maintenance({ email: 'zayd@example.com' }));
    t.pushEmail.mockClear();
    const set = (status: string, emailThem = false, message?: string) =>
      t.manage<ServiceDetailReply>(boss, {
        action: 'setStatus',
        requestId,
        status,
        emailThem,
        message,
      });
    await set('inProgress');
    expect(t.pushEmail).not.toHaveBeenCalled();
    await set('fixed', true, 'New washer fitted');
    const [email] = t.pushEmail.mock.calls[0]!;
    expect(email).toMatchObject({ to: 'zayd@example.com' });
    expect(email.body).toContain('New washer fitted');
    // Whoever owns a typed address learns nothing the sender wrote.
    expect(email.body).not.toMatch(/zayd|tap|kitchen/i);
    await expect(set('fixed')).rejects.toMatchObject(refusal('wrong-status'));
    const d = await set('inProgress');
    expect(d.events).toHaveLength(4);
    expect(d.request).not.toHaveProperty('uid');
  });

  it("deletes a repair's photo 90 days after it is finished, unless it was opened again", async () => {
    const t = setup();
    const photo = jpeg().toString('base64');
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) ids.push((await t.submit(amina, maintenance({ photo }))).id);
    const [done, reopened, open] = ids as [string, string, string];
    const set = (requestId: string, status: string) =>
      t.manage(boss, { action: 'setStatus', requestId, status, emailThem: false });
    await set(done, 'fixed');
    await set(reopened, 'fixed');
    await set(reopened, 'inProgress');
    t.clock.now += 89 * 24 * HOUR;
    await t.submit(amina, maintenance());
    expect(await t.store.photo(done)).not.toBeNull();
    t.clock.now += 2 * 24 * HOUR;
    await t.submit(amina, maintenance());
    expect(await t.store.photo(done)).toBeNull();
    expect(t.requests().find((r) => r.id === done)).toMatchObject({ hasPhoto: false });
    for (const kept of [reopened, open]) expect(await t.store.photo(kept)).not.toBeNull();
    const { events } = await t.manage<ServiceDetailReply>(boss, {
      action: 'detail',
      requestId: done,
    });
    expect(events[0]).toMatchObject({ type: 'photoRemoved', actorUid: null });
  });

  it('has no "fixed" for feedback, and no steps at all for spaces', async () => {
    const t = setup();
    const f = await t.submit(undefined, friday());
    const s = await t.submit(amina, space());
    for (const [requestId, status] of [
      [f.id, 'fixed'],
      [s.id, 'closed'],
    ]) {
      await expect(
        t.manage(boss, { action: 'setStatus', requestId, status, emailThem: false }),
      ).rejects.toMatchObject(refusal('wrong-status'));
    }
  });
});
