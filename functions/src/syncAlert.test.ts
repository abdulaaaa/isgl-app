import type { FobManagerRecord } from '../../shared/fobs';
import type { QueuedEmail } from './fobs/email';
import { memoryServiceStore } from './services/memoryStore.testutil';
import { alertLeads, upcoming, worthAlerting } from './syncAlert';

const DAY = 86_400_000;

function setup() {
  const { store } = memoryServiceStore();
  const clock = { now: Date.parse('2026-12-10T07:00:00Z') };
  const sent: QueuedEmail[] = [];
  const person = (email: string, role: 'lead' | 'manager', active = true) =>
    ({ email, role, active, name: 'Example', areas: ['fobs'] }) as unknown as FobManagerRecord;
  const deps = {
    store: {
      ...store,
      allManagers: async () => [
        person('lead@example.com', 'lead'),
        person('helper@example.com', 'manager'),
        person('gone@example.com', 'lead', false),
      ],
    },
    now: () => clock.now,
    allPortalAccess: async () => ({
      a: { active: true, role: 'Super Admin', name: 'A', email: 'admin@example.com' },
      b: { active: true, role: 'Super Admin', name: 'B', email: 'gone@example.com' },
      c: { active: true, role: 'Manager', name: 'C', email: 'other@example.com' },
    }),
    pushEmail: async (email: QueuedEmail) => sent.push(email),
    warn: jest.fn(),
  };
  return { deps, clock, sent };
}

it('emails the leads only, once every few days for each kind of trouble', async () => {
  const t = setup();
  await alertLeads(t.deps, 'days', ['Friday, Dec 11, 2026: no times']);
  expect(t.sent.map((e) => e.to).sort()).toEqual(['admin@example.com', 'lead@example.com']);
  expect(t.sent[0]!.body).toContain('Dec 11, 2026: no times');
  t.clock.now += DAY;
  await alertLeads(t.deps, 'days', ['Friday, Dec 11, 2026: no times']);
  expect(t.sent).toHaveLength(2);
  await alertLeads(t.deps, 'failed');
  expect(t.sent).toHaveLength(4);
  t.clock.now += 2 * DAY;
  await alertLeads(t.deps, 'days', ['Friday, Dec 11, 2026: no times']);
  expect(t.sent).toHaveLength(6);
});

it('never fails the sync itself', async () => {
  const t = setup();
  const pushEmail = async () => Promise.reject(new Error('lead@example.com'));
  await alertLeads({ ...t.deps, pushEmail }, 'failed');
  expect(t.deps.warn.mock.calls).toEqual([['sync alert failed']]);
});

it('stays quiet about one bad night, unless a month is about to start', () => {
  const at = (iso: string) => new Date(`${iso}T07:00:00Z`);
  expect(worthAlerting(at('2026-12-10'), at('2026-12-09').toISOString())).toBe(false);
  expect(worthAlerting(at('2026-12-10'), at('2026-12-08').toISOString())).toBe(true);
  // Times were last updated at 8 PM: the first bad night is 7 hours later, the second 31.
  expect(worthAlerting(at('2026-12-10'), '2026-12-10T01:00:00Z')).toBe(false);
  expect(worthAlerting(at('2026-12-11'), '2026-12-10T01:00:00Z')).toBe(true);
  expect(worthAlerting(at('2026-12-10'), null)).toBe(true);
  expect(worthAlerting(at('2026-12-27'), at('2026-12-26').toISOString())).toBe(false);
  expect(worthAlerting(at('2026-12-29'), at('2026-12-28').toISOString())).toBe(true);
});

it('lists only rows that are coming up', () => {
  const now = new Date('2026-12-10T07:00:00Z');
  expect(upcoming(['2026-12-09', '2027-01-09', '2027-01-09', '2027-03-01'], now)).toEqual([
    'Saturday, January 9, 2027',
  ]);
});
