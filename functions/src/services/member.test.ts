import { clientAddress } from './calls';
import { network, SIGNED_IN_PER_DAY, SIGNED_OUT_PER_DAY } from './limits';
import { forgetMember } from './member';
import {
  amina,
  boss,
  friday,
  HOUR,
  jpeg,
  maintenance,
  refusal,
  setup,
  space,
  TODAY,
  token,
  yusuf,
} from './testSetup.testutil';
import { visitorUid } from '../visitors/identity';

const me = { uid: 'amina', email: 'amina@example.com', emailVerified: true };

describe('sending a request', () => {
  it('takes a maintenance report from someone signed out', async () => {
    const t = setup();
    const r = await t.submit(undefined, maintenance({ email: 'zayd@example.com' }));
    expect(r).toMatchObject({
      uid: null,
      email: 'zayd@example.com',
      emailVerified: false,
      status: 'new',
      category: null,
      hasPhoto: false,
    });
    expect(t.events()).toMatchObject([{ type: 'submitted', actorUid: null, actorName: 'Visitor' }]);
  });

  it('takes the email from the sign-in, not the form', async () => {
    const t = setup();
    const r = await t.submit(amina, maintenance({ email: 'someone@else.example' }));
    expect(r).toMatchObject({ uid: 'amina', email: 'amina@example.com', emailVerified: true });
  });

  it('stores the photo cleaned, and nothing when the photo is bad', async () => {
    const t = setup();
    const r = await t.submit(undefined, maintenance({ photo: jpeg().toString('base64') }));
    expect(r).toMatchObject({ hasPhoto: true });
    expect((await t.store.photo(r.id))!.includes('SECRET')).toBe(false);
    await expect(
      t.submit(undefined, maintenance({ photo: Buffer.from('not a photo').toString('base64') })),
    ).rejects.toMatchObject(refusal('bad-photo'));
    expect(t.requests()).toHaveLength(1);
  });

  it('keeps feedback anonymous even when signed in, unless they share their name', async () => {
    const t = setup();
    const { id } = await t.submit(amina, friday());
    expect(t.requests()[0]).toMatchObject({ uid: null, name: '', email: '', phone: '' });
    const stored = JSON.stringify([t.requests(), t.events()]);
    expect(stored.toLowerCase()).not.toContain('amina');
    await expect(t.member(amina, { action: 'mine' })).resolves.toEqual({ requests: [] });
    const shared = await t.submit(amina, friday({ share: true }));
    expect(shared).toMatchObject({ uid: 'amina', name: 'Amina Example' });
    expect(shared.id).not.toBe(id);
  });

  it('takes a space request only from a verified sign-in', async () => {
    const t = setup();
    await expect(t.submit(undefined, space())).rejects.toMatchObject(refusal('sign-in-needed'));
    await expect(t.submit(token('Amina', false), space())).rejects.toMatchObject(
      refusal('unverified-email'),
    );
    await expect(t.submit(amina, space({ date: TODAY, start: '09:00' }))).rejects.toMatchObject(
      refusal('date-passed'),
    );
    await expect(t.submit(amina, space({ date: '2028-01-01' }))).rejects.toMatchObject({
      code: 'invalid-argument',
    });
    expect(t.requests()).toEqual([]);
    expect(await t.submit(amina, space())).toMatchObject({ status: 'pending', uid: 'amina' });
  });

  it('keeps event answers only for events', async () => {
    const t = setup();
    const answers = { eventName: 'Fair', help: 'Chairs', listPublicly: true };
    expect(await t.submit(amina, space(answers))).toMatchObject({
      eventName: '',
      help: '',
      listPublicly: false,
    });
    expect(await t.submit(amina, space({ ...answers, use: 'event' }))).toMatchObject(answers);
  });

  it('needs a way to answer a volunteer', async () => {
    const t = setup();
    const form = { kind: 'volunteer', name: 'Zayd', details: 'Can help', email: '' };
    await expect(t.member(undefined, { action: 'submit', form })).rejects.toMatchObject({
      code: 'invalid-argument',
    });
    await expect(t.member(amina, { action: 'submit', form })).resolves.toEqual({ tracked: true });
  });

  it.each([{ uid: 'boss' }, { status: 'approved' }, { form: { ...maintenance(), uid: 'x' } }])(
    'refuses extra fields: %j',
    async (extra) => {
      const t = setup();
      await expect(
        t.member(undefined, { action: 'submit', form: maintenance(), ...extra }),
      ).rejects.toMatchObject({ code: 'invalid-argument' });
    },
  );
});

describe('limits', () => {
  it('stops one address after 10 an hour, and lets another through', async () => {
    const t = setup();
    for (let i = 0; i < 10; i++) await t.submit(undefined, maintenance());
    await expect(t.submit(undefined, maintenance())).rejects.toMatchObject(refusal('too-many'));
    await t.submit(undefined, maintenance(), '198.51.100.1');
    t.clock.now += HOUR;
    await t.submit(undefined, maintenance());
  });

  it('stops everyone signed out at the day total, but not someone signed in', async () => {
    const t = setup();
    for (let i = 0; i < SIGNED_OUT_PER_DAY; i++) {
      await t.submit(undefined, maintenance(), `198.51.100.${i}`);
    }
    await expect(t.submit(undefined, maintenance(), '192.0.2.1')).rejects.toMatchObject(
      refusal('too-many'),
    );
    await t.submit(amina, maintenance());
  });

  it('stops one member after their day total', async () => {
    const t = setup();
    for (let i = 0; i < SIGNED_IN_PER_DAY; i++) await t.submit(amina, maintenance());
    await expect(t.submit(amina, maintenance())).rejects.toMatchObject(refusal('too-many'));
    await t.submit(yusuf, maintenance());
  });

  it('allows five waiting space requests', async () => {
    const t = setup();
    for (let i = 0; i < 5; i++) await t.submit(amina, space());
    await expect(t.submit(amina, space())).rejects.toMatchObject(refusal('too-many'));
    await t.member(amina, { action: 'cancelSpace', requestId: t.requests()[0]!.id });
    await t.submit(amina, space());
  });

  it('never stores an address or who a counter belongs to', async () => {
    const t = setup();
    await t.submit(undefined, maintenance());
    await t.submit(amina, friday());
    expect(t.everything()).not.toContain('203.0.113.7');
    expect(t.paths('serviceLimits').join()).not.toContain('amina');
  });

  it('clears out old counters', async () => {
    const t = setup();
    await t.submit(undefined, maintenance());
    const old = t.paths('serviceLimits');
    t.clock.now += 5 * 24 * HOUR;
    await t.submit(undefined, maintenance());
    expect(t.paths('serviceLimits').filter((k) => old.includes(k))).toEqual([]);
  });

  it('treats one home network as one address', () => {
    expect(network('2001:db8:1:2:aaaa::1')).toBe(network('2001:0db8:1:2:bbbb:cccc:0:9'));
    expect(network('2001:db8:1:3::1')).not.toBe(network('2001:db8:1:2::1'));
    expect(network('::ffff:203.0.113.7')).toBe('203.0.113.7');
  });

  it('trusts only the address Google added', () => {
    expect(clientAddress('1.1.1.1, 203.0.113.7')).toBe('203.0.113.7');
    expect(clientAddress(['1.1.1.1', '203.0.113.7'])).toBe('203.0.113.7');
    expect(clientAddress(undefined, '127.0.0.1')).toBe('127.0.0.1');
    expect(clientAddress('', undefined)).toBe('unknown');
  });
});

describe('telling managers', () => {
  it('emails those of the area only, without personal details', async () => {
    const t = setup();
    t.addManager(yusuf, ['maintenance']);
    t.addManager(token('Hana'), ['spaces']);
    t.portal.managers.khalid = {
      active: true,
      role: 'Manager',
      name: 'K',
      email: 'khalid@example.com',
      maintenance: true,
    };
    // Removed here, which outranks the portal.
    t.addManager(token('Khalid'), ['maintenance'], false);
    await t.submit(undefined, maintenance({ urgency: 'safety', email: 'zayd@example.com' }));
    const sent = t.pushEmail.mock.calls.map(([e]) => e);
    expect(sent.map((e) => e.to).sort()).toEqual(['boss@example.com', 'yusuf@example.com']);
    expect(sent[0]!.subject).toContain('Safety');
    expect(JSON.stringify(sent)).not.toMatch(/zayd|tap|Kitchen/i);
  });

  it('keeps the request when no email can be sent', async () => {
    const t = setup({ pushEmail: async () => Promise.reject(new Error('zayd@example.com')) });
    await t.submit(undefined, maintenance());
    expect(t.requests()).toHaveLength(1);
    expect(t.warn.mock.calls).toEqual([['manager alert failed']]);
  });

  it('stops after 20 alerts a day', async () => {
    const t = setup();
    for (let i = 0; i < 25; i++) await t.submit(undefined, maintenance(), `198.51.100.${i}`);
    expect(t.pushEmail).toHaveBeenCalledTimes(20);
    expect(t.requests()).toHaveLength(25);
  });
});

describe('your own requests', () => {
  it('shows only yours, without what is internal', async () => {
    const t = setup();
    await t.submit(amina, space());
    await t.submit(yusuf, space());
    const { requests } = await t.member(amina, { action: 'mine' });
    expect(requests).toHaveLength(1);
    expect(requests[0]).not.toHaveProperty('uid');
    await expect(t.member(undefined, { action: 'mine' })).rejects.toMatchObject(
      refusal('sign-in-needed'),
    );
  });

  it('cancels yours only, once, and tells managers when it had been approved', async () => {
    const t = setup();
    const { id: requestId } = await t.submit(amina, space());
    const cancel = { action: 'cancelSpace', requestId };
    await expect(t.member(yusuf, cancel)).rejects.toMatchObject(refusal('not-found'));
    await t.manage(boss, { action: 'approveSpace', requestId });
    t.pushEmail.mockClear();
    await t.member(amina, cancel);
    expect(t.requests()[0]!.status).toBe('cancelled');
    expect(t.pushEmail.mock.calls[0]![0].subject).toBe('A space booking was cancelled');
    await expect(t.member(amina, cancel)).rejects.toMatchObject(refusal('wrong-status'));
  });
});

describe('deleting an account', () => {
  it('leaves nothing that names them, and ends what was open', async () => {
    const t = setup();
    const photo = jpeg().toString('base64');
    await t.submit(amina, maintenance({ photo, name: 'Amina Example' }));
    const upcoming = await t.submit(amina, space({ use: 'event', eventName: 'Amina party' }));
    await t.manage(boss, { action: 'approveSpace', requestId: upcoming.id });
    await t.submit(amina, friday({ share: true }));
    // Sent signed out, with the address they later proved is theirs.
    await t.submit(undefined, maintenance({ email: 'amina@example.com', name: 'Amina E' }));
    const others = await t.submit(yusuf, space({ space: 'lawn' }));

    await forgetMember(t.deps, me);
    const mine = t.requests().filter((r) => r.id !== others.id);
    expect(mine).toHaveLength(4);
    expect(JSON.stringify([mine, t.events()]).toLowerCase()).not.toMatch(/amina|tap|quran|loved/);
    expect(mine.map((r) => r.status).sort()).toEqual(['cancelled', 'closed', 'closed', 'closed']);
    expect(t.paths('servicePhotos')).toEqual([]);
    expect(t.requests()).toContainEqual(others);
  });

  it('leaves an unverified address alone', async () => {
    const t = setup();
    const r = await t.submit(undefined, maintenance({ email: 'amina@example.com' }));
    await forgetMember(t.deps, { ...me, emailVerified: false });
    expect(t.requests()).toEqual([r]);
  });

  it('works through 250 records in changes Firestore accepts', async () => {
    const t = setup();
    const r = await t.submit(amina, maintenance());
    for (let i = 0; i < 250; i++) t.seed(`serviceRequests/x${i}`, { ...r, id: `x${i}` });
    await forgetMember(t.deps, me);
    expect(t.requests().filter((x) => x.accountDeleted)).toHaveLength(251);
    expect(t.largest()).toBeLessThanOrEqual(300);
  });
});

it('takes a space request from someone signed in with an emailed code', async () => {
  const t = setup();
  const uid = visitorUid('musa@example.com');
  const musa = { uid, token: { visitorEmail: 'musa@example.com' } } as never;
  expect(await t.submit(musa, space())).toMatchObject({
    uid,
    email: 'musa@example.com',
    emailVerified: true,
  });
  await expect(t.manage(musa, { action: 'overview' })).rejects.toMatchObject(
    refusal('not-manager'),
  );
});
