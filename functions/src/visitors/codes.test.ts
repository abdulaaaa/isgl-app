import {
  ALL_CODES_PER_DAY,
  CODE_GAP,
  CODES_PER_DAY,
  CODES_PER_HOUR,
  CODES_PER_NETWORK,
} from '../services/limits';
import type { Limit } from '../services/store';
import { CODE_LASTS, MAX_TRIES, visitorCodeCall, type CodeDeps, type StoredCode } from './codes';
import { isVisitor, visitorEmail, visitorUid } from './identity';

const NOW = Date.parse('2026-10-01T14:00:00Z');
const HOUR = 3_600_000;
const EMAIL = 'musa@example.com';

function setup(over: Partial<CodeDeps> = {}) {
  const docs = new Map<string, unknown>();
  const clock = { now: NOW };
  let ids = 0;
  let last: Promise<unknown> = Promise.resolve();
  const pushEmail = jest.fn(async (_: { to: string; body: string }) => {});
  const warn = jest.fn();
  const signInToken = jest.fn(async (uid: string, claims: object) => JSON.stringify([uid, claims]));
  const deps: CodeDeps = {
    // One at a time and all or nothing, as Firestore's transactions work out.
    run: (fn) => {
      const next = last.then(async () => {
        const writes: (() => void)[] = [];
        const result = await fn({
          code: async (id) => (docs.get(`code/${id}`) as StoredCode) ?? null,
          putCode: (id, c) => void writes.push(() => docs.set(`code/${id}`, c)),
          deleteCode: (id) => void writes.push(() => docs.delete(`code/${id}`)),
          limit: async (key) => (docs.get(`limit/${key}`) as Limit) ?? null,
          putLimit: (key, l) => void writes.push(() => docs.set(`limit/${key}`, l)),
        });
        writes.forEach((w) => w());
        return result;
      });
      last = next.catch(() => undefined);
      return next;
    },
    sweep: jest.fn(async () => {}),
    now: () => clock.now,
    newId: () => String(++ids).padStart(32, '0'),
    newCode: () => String(ids).padStart(6, '4'),
    newSalt: () => 'salt',
    pushEmail,
    signInToken,
    warn,
    ...over,
  };
  const call = (data: object, address = '203.0.113.7') =>
    visitorCodeCall(deps, data, address) as Promise<{ id: string; token: string }>;
  const send = (email = EMAIL, address?: string) => call({ action: 'send', email }, address);
  const check = (id: string, code: string, email = EMAIL) =>
    call({ action: 'check', id, email, code });
  const codeSent = () => /\b\d{6}\b/.exec(pushEmail.mock.calls.at(-1)![0].body)![0];
  return { deps, docs, clock, pushEmail, warn, signInToken, call, send, check, codeSent };
}
const refusal = (reason: string) => ({ code: 'failed-precondition', reason });

it('signs in with the emailed code, once', async () => {
  const t = setup();
  const { id } = await t.send('  Musa@Example.com ');
  expect(t.pushEmail.mock.calls[0]![0].to).toBe(EMAIL);
  const { token } = await t.check(id, t.codeSent());
  expect(JSON.parse(token)).toEqual([visitorUid(EMAIL), { visitorEmail: EMAIL }]);
  await expect(t.check(id, t.codeSent())).rejects.toMatchObject(refusal('bad-code'));
});

it('lets only one of two checks at once through', async () => {
  const t = setup();
  const { id } = await t.send();
  const both = await Promise.allSettled([t.check(id, t.codeSent()), t.check(id, t.codeSent())]);
  expect(both.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
  expect(t.signInToken).toHaveBeenCalledTimes(1);
});

it('ends a code after five wrong tries, also when they come at once', async () => {
  const t = setup();
  const { id } = await t.send();
  const wrong = await Promise.allSettled(
    Array.from({ length: MAX_TRIES }, () => t.check(id, '000000')),
  );
  expect(wrong.every((r) => r.status === 'rejected')).toBe(true);
  await expect(t.check(id, t.codeSent())).rejects.toMatchObject(refusal('bad-code'));
  expect(t.signInToken).not.toHaveBeenCalled();
});

it('ends a code after ten minutes', async () => {
  const t = setup();
  const { id } = await t.send();
  t.clock.now += CODE_LASTS;
  await expect(t.check(id, t.codeSent())).rejects.toMatchObject(refusal('bad-code'));
});

it('takes a code only for the address and the request it was sent for', async () => {
  const t = setup();
  const { id } = await t.send();
  const code = t.codeSent();
  const other = await t.send('other@example.com');
  await expect(t.check(id, code, 'other@example.com')).rejects.toMatchObject(refusal('bad-code'));
  await expect(t.check(other.id, code)).rejects.toMatchObject(refusal('bad-code'));
  await expect(t.check('f'.repeat(32), code)).rejects.toMatchObject(refusal('bad-code'));
  await expect(t.check(id, code)).resolves.toBeDefined();
});

it('stores and logs neither the code nor the address', async () => {
  const t = setup();
  const { id } = await t.send();
  await t.check(id, '000000').catch(() => undefined);
  const stored = JSON.stringify([...t.docs]);
  expect(stored).not.toContain(t.codeSent());
  expect(stored).not.toContain('musa');
  expect(t.warn).not.toHaveBeenCalled();
});

it('says so when the email cannot be sent, and drops the code', async () => {
  const t = setup({
    pushEmail: async () => {
      throw new Error(`no such mailbox ${EMAIL}`);
    },
  });
  await expect(t.send()).rejects.toMatchObject(refusal('not-sent'));
  expect([...t.docs.keys()].filter((k) => k.startsWith('code/'))).toEqual([]);
  expect(t.warn.mock.calls).toEqual([['email failed: Error']]);
});

describe('limits', () => {
  it('waits a minute between codes, then stops at the hour and the day', async () => {
    const t = setup();
    await t.send();
    t.clock.now += CODE_GAP - 1;
    await expect(t.send()).rejects.toMatchObject(refusal('too-many'));
    for (let i = 1; i < CODES_PER_HOUR; i++) {
      t.clock.now += CODE_GAP;
      await t.send();
    }
    t.clock.now += CODE_GAP;
    await expect(t.send()).rejects.toMatchObject(refusal('too-many'));
    t.clock.now += HOUR;
    for (let i = CODES_PER_HOUR; i < CODES_PER_DAY; i++) {
      t.clock.now += CODE_GAP;
      await t.send();
    }
    t.clock.now += HOUR;
    await expect(t.send()).rejects.toMatchObject(refusal('too-many'));
    await expect(t.send('someone@example.com')).resolves.toBeDefined();
    expect(t.pushEmail).toHaveBeenCalledTimes(CODES_PER_DAY + 1);
  });

  it('stops one network, then everyone', async () => {
    const t = setup();
    const from = (i: number) => `198.51.100.${Math.floor(i / CODES_PER_NETWORK)}`;
    for (let i = 0; i < ALL_CODES_PER_DAY; i++) await t.send(`p${i}@example.com`, from(i));
    await expect(t.send('x@example.com', from(0))).rejects.toMatchObject(refusal('too-many'));
    await expect(t.send('x@example.com', '192.0.2.1')).rejects.toMatchObject(refusal('too-many'));
  });
});

it.each([
  null,
  { action: 'send' },
  { action: 'send', email: 'a@example.com, b@example.com' },
  { action: 'send', email: 'Name <a@example.com>' },
  { action: 'send', email: 'a@example.com\nBcc: b@example.com' },
  { action: 'send', email: 'nobody' },
  { action: 'check', id: '../x', email: EMAIL, code: '123456' },
  { action: 'check', id: 'f'.repeat(32), email: EMAIL, code: '12345' },
])('refuses a malformed request: %j', async (data) => {
  const t = setup();
  await expect(t.call(data as object)).rejects.toMatchObject({ code: 'invalid-argument' });
  expect(t.pushEmail).not.toHaveBeenCalled();
});

describe('identity', () => {
  const uid = visitorUid(EMAIL);
  it('believes the address only on the account made for it', () => {
    expect(visitorEmail({ uid, token: { visitorEmail: EMAIL } })).toBe(EMAIL);
    expect(visitorEmail({ uid: 'u1', token: { visitorEmail: EMAIL } })).toBeNull();
    expect(visitorEmail({ uid, token: { visitorEmail: 'boss@example.com' } })).toBeNull();
    expect(visitorEmail({ uid, token: { email: EMAIL } as object })).toBeNull();
  });
  it('tells visitors from Google accounts', () => {
    expect(isVisitor(uid)).toBe(true);
    expect(isVisitor('kX3')).toBe(false);
  });
});
