import { adminCall, memberCall, type CallDeps, type CallerToken } from './calls';
import { memoryFobStore } from './memoryStore.testutil';
import { visitorUid } from '../visitors/identity';

function setup(over: Partial<CallDeps> = {}) {
  const { store, writes } = memoryFobStore();
  const now = () => 1_800_000_000_000;
  const importPortal = jest.fn(async (): Promise<{ status: string; skipped?: number }> => ({
    status: 'done',
  }));
  const warn = jest.fn();
  const portalAccess = async (uid: string) =>
    uid === 'boss' ? { active: true, keyFob: true, name: 'Bilal Example' } : null;
  const deps: CallDeps = {
    member: {
      store,
      now,
      readPinDirectory: async () => null,
      portalAccess,
      forgetServices: async () => {},
      deleteAuthUser: async () => {},
    },
    admin: {
      store,
      now,
      portalAccess,
      allPortalAccess: async () => null,
      uidForEmail: async () => null,
      notify: async () => true,
    },
    importPortal,
    warn,
    ...over,
  };
  return { deps, importPortal, warn, writes };
}
const amina: CallerToken = {
  uid: 'u1',
  token: { email: 'amina@example.com', email_verified: true, name: 'Amina Example' },
};

it.each([memberCall, adminCall])('refuses a caller who is not signed in', async (call) => {
  const t = setup();
  await expect(call(t.deps, undefined, { action: 'home' })).rejects.toMatchObject({
    code: 'unauthenticated',
  });
  expect(t.importPortal).not.toHaveBeenCalled();
});

it.each([null, 'home', { action: 'nope' }, { action: 'home', uid: 'u2' }])(
  'refuses a malformed request: %j',
  async (data) => {
    await expect(memberCall(setup().deps, amina, data)).rejects.toMatchObject({
      code: 'invalid-argument',
    });
  },
);

it.each([undefined, false, 'true'])('refuses an email that is not verified (%p)', async (v) => {
  const t = setup();
  const auth = { ...amina, token: { ...amina.token, email_verified: v as boolean } };
  await expect(memberCall(t.deps, auth, { action: 'home' })).rejects.toMatchObject({
    reason: 'unverified-email',
  });
  expect(t.importPortal).not.toHaveBeenCalled();
});

it('turns a non-manager away before importing or writing anything', async () => {
  const t = setup();
  await expect(adminCall(t.deps, amina, { action: 'overview' })).rejects.toMatchObject({
    code: 'failed-precondition',
    reason: 'not-manager',
  });
  expect(t.importPortal).not.toHaveBeenCalled();
  expect(t.writes()).toBe(0);
});

it('says how many portal records it could not read, without naming anyone', async () => {
  const importPortal = jest.fn(async () => ({ status: 'done', skipped: 2 }));
  const t = setup({ importPortal });
  await memberCall(t.deps, amina, { action: 'home' });
  expect(t.warn).toHaveBeenCalledWith('portal import skipped 2 records');
});

it('still answers when the portal cannot be read', async () => {
  const importPortal = jest.fn().mockRejectedValue(new Error('amina@example.com is unreadable'));
  const t = setup({ importPortal });
  await expect(memberCall(t.deps, amina, { action: 'home' })).resolves.toMatchObject({
    requests: [],
  });
  expect(t.warn).toHaveBeenCalledWith('portal import failed: Error');
});

it('hides the cause of an unexpected failure, and keeps personal details out of the log', async () => {
  const t = setup();
  t.deps.member.portalAccess = async () => {
    throw new Error('amina@example.com 765-555-0101');
  };
  const failure = memberCall(t.deps, amina, { action: 'home' });
  await expect(failure).rejects.toMatchObject({ code: 'internal', message: 'internal' });
  expect(JSON.stringify(t.warn.mock.calls)).not.toMatch(/amina|765/);
});

it('turns away a manager of another area before importing anything', async () => {
  const t = setup();
  t.deps.admin.portalAccess = async () => ({ active: true, maintenance: true });
  await expect(adminCall(t.deps, amina, { action: 'overview' })).rejects.toMatchObject({
    reason: 'not-manager',
  });
  expect(t.importPortal).not.toHaveBeenCalled();
  expect(t.writes()).toBe(0);
});

it('knows a visitor by the address in their own token, and never lets them manage', async () => {
  const t = setup();
  const uid = visitorUid('musa@example.com');
  const musa = { uid, token: { visitorEmail: 'musa@example.com' } };
  expect(await memberCall(t.deps, musa, { action: 'home' })).toMatchObject({
    visitorEmail: 'musa@example.com',
  });
  expect(t.importPortal).not.toHaveBeenCalled();
  await expect(adminCall(t.deps, musa, { action: 'overview' })).rejects.toMatchObject({
    reason: 'not-manager',
  });
  const fake = { uid: 'u9', token: { visitorEmail: 'musa@example.com' } };
  await expect(memberCall(t.deps, fake, { action: 'home' })).rejects.toMatchObject({
    reason: 'unverified-email',
  });
});
