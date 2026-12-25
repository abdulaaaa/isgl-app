import type { ManagerArea } from '../../../shared/fobs';
import { KIND_AREA, type CaseRequest, type ServiceForm } from '../../../shared/services';
import type { ServiceDetailReply } from '../../../shared/serviceReplies';
import { forgetMember } from './member';
import { amina, boss, jpeg, refusal, setup, yusuf } from './testSetup.testutil';

const nikah = (over: object = {}) =>
  ({
    kind: 'nikah',
    name: 'Amina Example',
    email: 'amina@example.com',
    phone: '765-555-0101',
    details: 'SECRET words',
    answers: {
      relation: 'bride',
      groom: 'SECRET Groom',
      bride: 'SECRET Bride',
      date: '2026-10-20',
      start: '14:00',
      end: '15:00',
      wali: 'guidance',
      basement: 'no',
    },
    ...over,
  }) as ServiceForm;
const expense = (over: object = {}) =>
  ({
    kind: 'reimbursement',
    name: 'Amina Example',
    email: '',
    phone: '',
    details: 'SECRET dates and water',
    answers: { committee: 'Events', date: '2026-09-30', amount: '42.10', category: 'food' },
    ...over,
  }) as ServiceForm;
const set = (requestId: string, status: string, message?: string) => ({
  action: 'setStatus',
  requestId,
  status,
  message,
  emailThem: true,
});

describe('sending', () => {
  it('needs a sign-in for expenses and announcements only', async () => {
    const t = setup();
    await expect(t.submit(undefined, expense())).rejects.toMatchObject(refusal('sign-in-needed'));
    const { id } = await t.submit(undefined, nikah());
    expect(t.requests().find((r) => r.id === id)).toMatchObject({ uid: null, status: 'new' });
  });

  it('needs a way to answer, and a date on the right side of today', async () => {
    const t = setup();
    const bad = { code: 'invalid-argument' };
    await expect(t.submit(undefined, nikah({ email: '' }))).rejects.toMatchObject(bad);
    const past = nikah({ answers: { ...(nikah() as CaseRequest).answers, date: '2026-09-30' } });
    await expect(t.submit(amina, past)).rejects.toMatchObject(bad);
    const janazah = {
      kind: 'janazah',
      name: 'Zayd Example',
      phone: '765-555-0102',
      answers: { relation: 'Son', deceased: 'Example', kafan: 'yes', imam: 'yes' },
    } as unknown as ServiceForm;
    await expect(t.submit(undefined, janazah)).resolves.toBeTruthy();
    expect(t.requests()).toHaveLength(1);
  });

  it('keeps a receipt without its hidden data, for the accounting team', async () => {
    const t = setup();
    const { id } = await t.submit(amina, expense({ photo: jpeg().toString('base64') }));
    const reply = await t.manage<{ photo: string }>(boss, { action: 'photo', requestId: id });
    expect(Buffer.from(reply.photo, 'base64').toString('latin1')).not.toContain('SECRET');
  });
});

it('is seen only by managers of its own area', async () => {
  const t = setup();
  const sent = {
    nikah: (await t.submit(amina, nikah())).id,
    reimbursement: (await t.submit(amina, expense())).id,
  };
  const areas: ManagerArea[] = ['ceremonies', 'accounting', 'feedback', 'spaces', 'media'];
  for (const area of areas) {
    t.addManager(yusuf, [area]);
    for (const [kind, requestId] of Object.entries(sent)) {
      const tries = [
        { action: 'detail', requestId },
        { action: 'addNote', requestId, note: 'x' },
      ];
      for (const action of tries) {
        const call = t.manage(yusuf, action);
        if (KIND_AREA[kind as 'nikah'] === area) await expect(call).resolves.toBeTruthy();
        else await expect(call).rejects.toMatchObject(refusal('not-found'));
      }
    }
  }
});

it('is approved, declined or closed, and the emails quote nothing', async () => {
  const t = setup();
  const { id } = await t.submit(amina, nikah());
  await expect(t.manage(boss, set(id, 'declined'))).rejects.toMatchObject({
    code: 'invalid-argument',
  });
  await t.manage(boss, set(id, 'approved', 'See you then'));
  await t.manage(boss, set(id, 'closed'));
  const { id: other } = await t.submit(amina, expense());
  await t.manage(boss, set(other, 'declined', 'Please ask first'));
  const sent = t.pushEmail.mock.calls.map(([e]) => e as { subject: string; body: string });
  const lines = sent.map((e) => e.body).join('\n');
  expect(lines).toContain('Your Nikah request is approved.');
  expect(lines).toContain('Your Nikah request is now closed.');
  expect(lines).toContain('Your reimbursement request was not approved.');
  expect(JSON.stringify(sent)).not.toMatch(/SECRET|42\.10/);
});

describe('removing personal details', () => {
  it('leaves nothing when an account is deleted', async () => {
    const t = setup();
    const { id } = await t.submit(amina, nikah());
    await t.manage(boss, { action: 'addNote', requestId: id, note: 'Called Amina, SECRET' });
    await t.submit(undefined, nikah());
    await t.submit(amina, expense({ photo: jpeg().toString('base64') }));
    const { uid, token } = amina;
    await forgetMember(t.deps, { uid, email: token.email, emailVerified: true });
    expect(t.everything()).not.toMatch(/SECRET|amina|765-555/i);
    expect(t.paths('servicePhotos')).toEqual([]);
  });

  it('can be done by a manager once a request is finished', async () => {
    const t = setup();
    const { id } = await t.submit(undefined, nikah());
    const erase = () => t.manage<ServiceDetailReply>(boss, { action: 'erase', requestId: id });
    await expect(erase()).rejects.toMatchObject(refusal('wrong-status'));
    await t.manage(boss, { action: 'addNote', requestId: id, note: 'SECRET plans' });
    await t.manage(boss, { ...set(id, 'approved', 'SECRET message'), emailThem: false });
    await expect(erase()).rejects.toMatchObject(refusal('wrong-status'));
    await t.manage(boss, { ...set(id, 'closed'), emailThem: false });
    const reply = await erase();
    expect(reply.request).toMatchObject({ status: 'closed', name: '', phone: '', answers: {} });
    expect(reply.events.find((e) => e.type === 'erased')).toMatchObject({ actorName: 'Boss' });
    expect(t.everything()).not.toMatch(/SECRET|amina@|765-555/);
    await expect(erase()).rejects.toMatchObject(refusal('wrong-status'));
  });
});
