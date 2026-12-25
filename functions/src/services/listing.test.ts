import type { ServiceBookingsReply, ServiceDetailReply } from '../../../shared/serviceReplies';
import { forgetMember } from './member';
import { amina, boss, DATE, refusal, setup, space, TODAY, yusuf } from './testSetup.testutil';

const iftar = { use: 'event', eventName: 'Community iftar', listPublicly: true } as const;
const own = (over: object = {}) => ({
  action: 'addEvent',
  event: {
    eventName: 'Quran night',
    details: 'Ask Yusuf for the keys',
    space: 'mainHall',
    date: DATE,
    start: '19:00',
    end: '20:30',
    listPublicly: true,
    ...over,
  },
});

describe('the public list', () => {
  it('shows an approved event with nothing about who asked', async () => {
    const t = setup();
    const { id } = await t.submit(amina, space({ ...iftar, organization: 'Example Club' }));
    expect(t.listed()).toEqual([]);
    await t.manage(boss, { action: 'approveSpace', requestId: id, message: 'Welcome' });
    expect(t.listed()).toEqual([
      {
        id,
        title: 'Community iftar',
        organization: 'Example Club',
        place: 'Basement room / classroom',
        date: DATE,
        start: '18:00',
        end: '20:00',
      },
    ]);
  });

  it('leaves out what is private, personal or declined', async () => {
    const t = setup();
    const forms = [
      { ...iftar, listPublicly: false },
      { use: 'personal' as const, listPublicly: true, space: 'kitchen' as const },
    ];
    for (const form of forms) {
      const { id } = await t.submit(amina, space(form));
      await t.manage(boss, { action: 'approveSpace', requestId: id });
    }
    const { id } = await t.submit(amina, space({ ...iftar, space: 'lawn' }));
    await t.manage(boss, { action: 'declineSpace', requestId: id, message: 'Sorry, no' });
    expect(t.listed()).toEqual([]);
  });

  it.each(['the person', 'a manager', 'deleting the account'])(
    'loses an event cancelled by %s',
    async (who) => {
      const t = setup();
      const { id } = await t.submit(amina, space(iftar));
      await t.manage(boss, { action: 'approveSpace', requestId: id });
      await t.manage(boss, own());
      expect(t.listed()).toHaveLength(2);
      if (who === 'the person') await t.member(amina, { action: 'cancelSpace', requestId: id });
      else if (who === 'a manager') {
        await t.manage(boss, { action: 'cancelSpaceFor', requestId: id, message: 'Sorry, no' });
      } else {
        const { uid, token } = amina;
        await forgetMember(t.deps, { uid, email: token.email, emailVerified: true });
      }
      expect(t.listed().map((e) => e.title)).toEqual(['Quran night']);
    },
  );

  it('takes a deleted person\u2019s past event down too', async () => {
    const t = setup();
    const { id } = await t.submit(amina, space(iftar));
    await t.manage(boss, { action: 'approveSpace', requestId: id });
    t.clock.now = Date.parse('2026-10-20T14:00:00Z');
    const { uid, token } = amina;
    await forgetMember(t.deps, { uid, email: token.email, emailVerified: true });
    expect(t.listed()).toEqual([]);
  });

  it('starts with events approved before there was a list', async () => {
    const t = setup();
    const { id } = await t.submit(amina, space(iftar));
    await t.manage(boss, { action: 'approveSpace', requestId: id });
    t.forget('meta/events');
    await t.manage(boss, own());
    expect(t.listed().map((e) => e.title)).toEqual(['Community iftar', 'Quran night']);
  });

  it('is in order and forgets what is long over', async () => {
    const t = setup();
    await t.manage(boss, own({ date: '2026-10-12' }));
    await t.manage(boss, own({ eventName: 'First' }));
    expect(t.listed().map((e) => e.title)).toEqual(['First', 'Quran night']);
    t.clock.now = Date.parse('2026-11-11T17:00:00Z');
    await t.manage(boss, own({ eventName: 'Later', date: '2026-11-20' }));
    expect(t.listed().map((e) => e.title)).toEqual(['Quran night', 'Later']);
  });
});

describe('an event ISGL adds', () => {
  it('books the space at once and emails nobody', async () => {
    const t = setup();
    const reply = await t.manage<ServiceDetailReply>(boss, own());
    expect(reply.request).toMatchObject({ status: 'approved', name: 'ISGL', email: '' });
    expect(reply.events).toMatchObject([{ type: 'submitted', actorName: 'Boss' }]);
    expect(t.pushEmail).not.toHaveBeenCalled();
    expect(JSON.stringify(t.listed())).not.toContain('keys');
    await expect(t.manage(boss, own({ start: '20:00', end: '21:00' }))).rejects.toMatchObject(
      refusal('space-taken'),
    );
    const { id } = await t.submit(
      amina,
      space({ space: 'mainHall', start: '20:00', end: '21:00' }),
    );
    await expect(t.manage(boss, { action: 'approveSpace', requestId: id })).rejects.toMatchObject(
      refusal('space-taken'),
    );
    expect(t.listed()).toHaveLength(1);
  });

  it('gives one space to one of two added at once', async () => {
    const t = setup();
    const both = await Promise.allSettled([t.manage(boss, own()), t.manage(boss, own())]);
    expect(both.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(t.listed()).toHaveLength(1);
  });

  it('is only for managers of spaces, and never in the past', async () => {
    const t = setup();
    t.addManager(yusuf, ['maintenance']);
    for (const who of [amina, yusuf]) {
      await expect(t.manage(who, own())).rejects.toMatchObject(refusal('not-manager'));
    }
    await expect(
      t.manage(boss, own({ date: TODAY, start: '08:00', end: '09:00' })),
    ).rejects.toMatchObject(refusal('date-passed'));
    await expect(t.manage(boss, own({ end: '18:00' }))).rejects.toMatchObject({
      code: 'invalid-argument',
    });
    expect(t.requests()).toEqual([]);
  });

  it('waits for a check by hand when the portal can\u2019t be read', async () => {
    const t = setup({ readPortalBookings: () => Promise.reject(new Error('down')) });
    await expect(t.manage(boss, own())).rejects.toMatchObject(refusal('portal-unreadable'));
    await t.manage(boss, { ...own(), checkedByHand: true });
    expect(t.events().map((e) => e.type)).toEqual(['submitted', 'checkedByHand']);
  });
});

describe('the month of bookings', () => {
  const reservation = (over: object) => ({
    status: 'reserved',
    date: DATE,
    startTime: '9:00 AM',
    endTime: '10:00 AM',
    space: 'Kitchen',
    title: 'Class',
    ...over,
  });
  const month = DATE.slice(0, 7);
  const ask = { action: 'bookings', month };

  it('has the app\u2019s and the portal\u2019s, in order, and nothing that ended', async () => {
    const t = setup({
      readPortalBookings: async () => ({
        reservations: { a: reservation({}), b: reservation({ date: '2026-01-01' }) },
        requests: [],
      }),
    });
    await t.submit(amina, space(iftar));
    const { id } = await t.submit(amina, space({ space: 'lawn' }));
    await t.manage(boss, { action: 'declineSpace', requestId: id, message: 'Sorry, no' });
    await t.manage(boss, own({ start: '20:30', end: '21:30' }));
    const reply = await t.manage<ServiceBookingsReply>(boss, ask);
    expect(reply.portalChecked).toBe(true);
    expect(reply.bookings.map((b) => [b.source, b.title, b.waiting])).toEqual([
      ['portal', 'Class', false],
      ['app', 'Community iftar', true],
      ['app', 'Quran night', false],
    ]);
    const other = await t.manage<ServiceBookingsReply>(boss, { ...ask, month: '2026-02' });
    expect(other.bookings).toEqual([]);
  });

  it('says when the portal is missing, and is only for managers of spaces', async () => {
    const t = setup({ readPortalBookings: () => Promise.reject(new Error('down')) });
    await expect(t.manage(boss, ask)).resolves.toEqual({ bookings: [], portalChecked: false });
    t.addManager(yusuf, ['maintenance']);
    await expect(t.manage(yusuf, ask)).rejects.toMatchObject(refusal('not-manager'));
  });
});
