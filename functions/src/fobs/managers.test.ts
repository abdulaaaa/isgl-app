import { adminActionSchema, type AdminAction, type FobManagerRecord } from '../../../shared/fobs';
import type { ManagersReply, OverviewReply } from '../../../shared/fobReplies';
import { handleAdmin, type AdminDeps } from './admin';
import { memoryFobStore } from './memoryStore.testutil';
import type { ManagerCaller } from './roles';
import { personKey } from './store';

const NOW = 1_800_000_000_000;
const who = (name: string, emailVerified = true): ManagerCaller => ({
  uid: name,
  email: `${name}@example.com`,
  emailVerified,
});
const lead = who('lead');
const sam = who('sam');
const listed = (name: string, patch: Partial<FobManagerRecord> = {}): FobManagerRecord => ({
  email: `${name}@example.com`,
  name: `${name} Example`,
  role: 'manager',
  active: true,
  by: 'Earlier Lead',
  at: 1,
  ...patch,
});

function setup(portal: Record<string, unknown> = {}) {
  const mem = memoryFobStore();
  const access: Record<string, unknown> = {
    lead: { active: true, role: 'Super Admin', name: 'Lead Example', email: lead.email },
    ...portal,
  };
  const portalAccess = jest.fn(async (uid: string) => access[uid] ?? null);
  const deps: AdminDeps = {
    store: mem.store,
    now: () => NOW,
    portalAccess,
    allPortalAccess: async () => access,
    uidForEmail: async () => null,
    notify: async () => true,
  };
  const as =
    (caller: ManagerCaller) =>
    <T = ManagersReply>(action: AdminAction) =>
      handleAdmin(deps, caller, adminActionSchema.parse(action)) as Promise<T>;
  const put = (name: string, patch: Partial<FobManagerRecord> = {}) =>
    mem.seed(`fobManagers/${personKey(`${name}@example.com`)}`, listed(name, patch));
  const get = (name: string) =>
    mem.get<FobManagerRecord>(`fobManagers/${personKey(`${name}@example.com`)}`);
  return { mem, as, put, get, portalAccess };
}
const overview = { action: 'overview' } as const;
const add = (name: string, role: 'lead' | 'manager' = 'manager') =>
  ({ action: 'saveManager', email: `${name}@example.com`, name: `${name} Example`, role }) as const;
const remove = (name: string) =>
  ({ action: 'removeManager', email: `${name}@example.com` }) as const;
const refused = (code: string) => ({ code });

it('lets in someone added by email who has never used the portal', async () => {
  const t = setup();
  await expect(t.as(sam)(overview)).rejects.toMatchObject(refused('not-manager'));
  await t.as(lead)({ ...add('sam'), email: ' Sam@Example.com ' });
  expect(await t.as(sam)<OverviewReply>(overview)).toMatchObject({
    manager: { name: 'sam Example', role: 'manager' },
  });
  // Only the refused first try asked the portal; after that the list alone decides.
  expect(t.portalAccess.mock.calls.filter(([uid]) => uid === 'sam')).toHaveLength(1);
});

it('refuses a listed email the caller has not proved they own', async () => {
  const t = setup();
  t.put('sam');
  await expect(t.as(who('sam', false))(overview)).rejects.toMatchObject(refused('not-manager'));
});

it('removes at once, even someone the portal still allows', async () => {
  const t = setup({
    sam: { active: true, keyFob: true, name: 'Sam', email: 'Sam@example.com' },
  });
  await expect(t.as(sam)(overview)).resolves.toBeDefined();
  const { managers } = await t.as(lead)(remove('sam'));
  expect(managers.map((m) => m.email)).toEqual([lead.email]);
  await expect(t.as(sam)(overview)).rejects.toMatchObject(refused('not-manager'));
  // The same portal account under another spelling of its email, or with none.
  for (const email of ['s.a.m@example.com', '']) {
    await expect(t.as({ ...sam, email })(overview)).rejects.toMatchObject(refused('not-manager'));
  }
});

it('can add a removed person again', async () => {
  const t = setup();
  t.put('sam', { active: false });
  await t.as(lead)(add('sam'));
  await expect(t.as(sam)(overview)).resolves.toBeDefined();
  expect(t.mem.allEvents().map((e) => e.type)).toEqual(['managerAdded']);
});

it.each([
  ['a plain manager', sam, 'not-lead'],
  ['a member', who('member'), 'not-manager'],
])('lets %s change nothing', async (_who, caller, code) => {
  const t = setup();
  t.put('sam');
  t.put('kim');
  for (const action of [add('friend'), add('kim', 'lead'), remove('kim'), add('sam', 'lead')]) {
    await expect(t.as(caller)(action)).rejects.toMatchObject(refused(code));
  }
  expect(t.mem.writes()).toBe(0);
});

it('shows the list to managers, without the right to edit, and to nobody else', async () => {
  const t = setup({
    other: { active: true, keyFob: false, name: 'Other', email: 'other@example.com' },
  });
  t.put('sam');
  t.put('gone', { active: false });
  const reply = await t.as(sam)({ action: 'managers' });
  expect(reply).toEqual({
    canEdit: false,
    managers: [
      { email: lead.email, name: 'Lead Example', role: 'lead', by: null, at: null, isYou: false },
      {
        email: sam.email,
        name: 'sam Example',
        role: 'manager',
        by: 'Earlier Lead',
        at: 1,
        isYou: true,
      },
    ],
  });
  expect((await t.as(lead)({ action: 'managers' })).canEdit).toBe(true);
  await expect(t.as(who('gone'))({ action: 'managers' })).rejects.toMatchObject(
    refused('not-manager'),
  );
});

it('never lets a lead change or remove themselves', async () => {
  const t = setup();
  for (const action of [remove('lead'), add('lead', 'manager')]) {
    await expect(t.as(lead)(action)).rejects.toMatchObject(refused('own-access'));
  }
  // Nor by the email the portal has for them.
  const alias = { ...lead, email: 'l.ead@example.com' };
  await expect(t.as(alias)(remove('lead'))).rejects.toMatchObject(refused('own-access'));
  expect(t.mem.writes()).toBe(0);
});

it('leaves one lead when two remove each other at the same moment', async () => {
  const t = setup();
  t.put('ann', { role: 'lead' });
  t.put('ben', { role: 'lead' });
  const results = await Promise.allSettled([
    t.as(who('ann'))(remove('ben')),
    t.as(who('ben'))(remove('ann')),
  ]);
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  expect([t.get('ann')!.active, t.get('ben')!.active].filter(Boolean)).toHaveLength(1);
});

it('records each change once, without an email address', async () => {
  const t = setup();
  await t.as(lead)(add('sam'));
  await t.as(lead)(add('sam')); // nothing changed
  await t.as(lead)(add('sam', 'lead'));
  await t.as(lead)(remove('sam'));
  await expect(t.as(lead)(remove('sam'))).rejects.toMatchObject(refused('not-found'));
  const events = t.mem.allEvents();
  expect(events.map((e) => [e.type, e.actorName, e.note])).toEqual([
    ['managerAdded', 'Lead Example', 'sam Example (manager)'],
    ['managerRoleChanged', 'Lead Example', 'sam Example (lead)'],
    ['managerRemoved', 'Lead Example', 'sam Example'],
  ]);
  expect(JSON.stringify(events)).not.toContain('@');
});

it('does not block a listed manager from visits', async () => {
  const t = setup();
  t.put('sam');
  t.mem.seed('fobRequests/r1', {
    id: 'r1',
    uid: null,
    kind: 'permanent',
    status: 'pending',
    name: 'Sam',
    email: sam.email,
    phone: '',
    reason: 'new',
    note: '',
    visitStart: null,
    visitEnd: null,
    partySize: null,
    purpose: null,
    message: null,
    fobKey: null,
    numberMissing: false,
    isTest: false,
    source: 'app',
    portalId: null,
    appManaged: true,
    createdAt: 1,
    updatedAt: 1,
  });
  await expect(
    t.as(lead)({ action: 'setBlocked', requestId: 'r1', blocked: true }),
  ).rejects.toMatchObject(refused('manager-account'));
});
