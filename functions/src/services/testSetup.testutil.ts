import type { ManagerArea } from '../../../shared/fobs';
import type { FormOf, ServiceForm } from '../../../shared/services';
import { personKey } from '../fobs/store';
import { serviceAdminCall, serviceMemberCall, type ServiceCallDeps } from './calls';
import { memoryServiceStore } from './memoryStore.testutil';

/** Thursday 1 October 2026, 10:00 in West Lafayette. */
export const NOW = Date.parse('2026-10-01T14:00:00Z');
export const TODAY = '2026-10-01';
export const DATE = '2026-10-10';
export const HOUR = 3_600_000;

export const token = (name: string, verified = true) => ({
  uid: name.toLowerCase(),
  token: { email: `${name.toLowerCase()}@example.com`, email_verified: verified, name },
});
export const amina = token('Amina');
export const yusuf = token('Yusuf');
export const boss = token('Boss');

/** The smallest file with a JPEG's structure, with a place name hidden in its metadata. */
export function jpeg(extra: Buffer[] = []): Buffer {
  const part = (marker: number, body: Buffer | string) => {
    const data = Buffer.from(body as string);
    const head = Buffer.from([0xff, marker, 0, 0]);
    head.writeUInt16BE(data.length + 2, 2);
    return Buffer.concat([head, data]);
  };
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    part(0xe1, 'Exif GPS-SECRET'),
    part(0xfe, 'comment-SECRET'),
    part(0xdb, 'table'),
    ...extra,
    part(0xc0, Buffer.concat([Buffer.from([8, 0, 120, 0, 160]), Buffer.from('frame')])),
    part(0xda, 'scan'),
    Buffer.from([1, 2, 0xff, 0, 3, 0xff, 0xd0, 4]),
    Buffer.from([0xff, 0xd9]),
  ]);
}

export const maintenance = (over: Partial<FormOf<'maintenance'>> = {}): ServiceForm => ({
  kind: 'maintenance',
  name: 'Zayd Example',
  email: '',
  details: 'The tap drips',
  location: 'Kitchen',
  urgency: 'normal',
  ...over,
});
export const space = (over: Partial<FormOf<'space'>> = {}): ServiceForm => ({
  kind: 'space',
  name: 'Amina Example',
  phone: '765-555-0101',
  details: 'Quran circle',
  space: 'basement',
  date: DATE,
  start: '18:00',
  end: '20:00',
  use: 'personal',
  eventName: '',
  organization: '',
  help: '',
  listPublicly: false,
  ...over,
});
export const friday = (over: Partial<FormOf<'friday'>> = {}): ServiceForm => ({
  kind: 'friday',
  details: 'Loved it',
  session: 'first',
  ratings: {},
  share: false,
  name: 'Amina Example',
  email: 'amina@example.com',
  ...over,
});

export const janazah = (): ServiceForm => ({
  kind: 'janazah',
  name: 'Zayd Example',
  email: '',
  phone: '765-555-0102',
  details: '',
  answers: { relation: 'Son', deceased: 'Example', kafan: 'yes', imam: 'yes' },
});

export function setup(over: Partial<ServiceCallDeps> = {}) {
  const memory = memoryServiceStore();
  const clock = { now: NOW };
  let salts = 0;
  const portal: { managers: Record<string, unknown>; reservations: unknown; requests: unknown[] } =
    {
      managers: {
        boss: { active: true, role: 'Super Admin', name: 'Boss', email: 'boss@example.com' },
      },
      reservations: null,
      requests: [],
    };
  const pushEmail = jest.fn(async (_email: { to: string; subject: string; body: string }) => {});
  const warn = jest.fn();
  const deps: ServiceCallDeps = {
    store: memory.store,
    now: () => clock.now,
    newSalt: () => `salt${++salts}`,
    portalAccess: async (uid) => portal.managers[uid] ?? null,
    allPortalAccess: async () => portal.managers,
    readPortalBookings: async () => portal,
    pushEmail,
    warn,
    ...over,
  };
  type Auth = ReturnType<typeof token> | undefined;
  return {
    ...memory,
    deps,
    clock,
    portal,
    pushEmail,
    warn,
    member: (auth: Auth, action: object, address = '203.0.113.7') =>
      serviceMemberCall(deps, auth, action, address) as Promise<never>,
    submit: async (auth: Auth, form: ServiceForm, address = '203.0.113.7') => {
      const before = new Set(memory.requests().map((r) => r.id));
      await serviceMemberCall(deps, auth, { action: 'submit', form }, address);
      return memory.requests().find((r) => !before.has(r.id))!;
    },
    manage: <T = never>(auth: Auth, action: object) =>
      serviceAdminCall(deps, auth, action) as Promise<unknown> as Promise<T>,
    addManager: (who: ReturnType<typeof token>, areas: ManagerArea[], active = true) =>
      memory.seed(`fobManagers/${personKey(who.token.email)}`, {
        email: who.token.email,
        name: who.token.name,
        role: 'manager',
        areas,
        active,
        by: 'Boss',
        at: NOW,
      }),
  };
}
export const refusal = (reason: string) => ({ code: 'failed-precondition', reason });
