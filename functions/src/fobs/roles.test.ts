import { MANAGER_AREAS, type FobManagerRecord } from '../../../shared/fobs';
import { findManager, portalManager, requireManager } from './roles';
import { personKey } from './store';
import { visitorUid } from '../visitors/identity';

const base = {
  active: true,
  keyFob: true,
  role: 'Manager',
  name: 'Amina Example',
  email: 'amina@example.com',
};
const who = (patch: object) => portalManager({ ...base, ...patch });
const allowed = {
  name: 'Amina Example',
  email: 'amina@example.com',
  role: 'manager',
  areas: ['fobs'],
};
const lead = { ...allowed, role: 'lead', areas: [...MANAGER_AREAS] };

describe('portalManager', () => {
  it('allows an active manager with keyFob', () => {
    expect(who({})).toEqual(allowed);
  });

  it('allows a Super Admin without keyFob, as a lead', () => {
    expect(who({ role: 'Super Admin', keyFob: false })).toEqual(lead);
  });

  it.each([undefined, null, 'yes', 1, true, [], {}])('refuses the record %p', (access) => {
    expect(portalManager(access)).toBeNull();
  });

  it.each([
    { active: false },
    { active: 'true' },
    { active: 1 },
    { active: undefined },
    { keyFob: false },
    { keyFob: 'true' },
    { keyFob: 1 },
    { keyFob: undefined },
    { role: 'System Account' },
    { role: 'System Account', keyFob: true },
    { role: 'super admin', keyFob: false },
  ])('refuses %p', (patch) => {
    expect(who(patch)).toBeNull();
  });

  // The service dates are only displayed by the portal; `active` decides access.
  it.each([{ serviceEnd: '2020-01-01' }, { serviceStart: '2999-01-01' }])(
    'ignores the service dates %p',
    (patch) => {
      expect(who(patch)).toEqual(allowed);
    },
  );

  it.each([undefined, '', '   ', 42])('falls back to "Manager" for the name %p', (name) => {
    expect(who({ name })).toEqual({ ...allowed, name: 'Manager' });
  });
});

describe('portal areas', () => {
  it.each([
    ['keyFob', 'fobs'],
    ['maintenance', 'maintenance'],
    ['roomBooking', 'spaces'],
    ['events', 'spaces'],
    ['volunteer', 'volunteers'],
    ['fridayFeedback', 'feedback'],
    ['generalRequests', 'feedback'],
  ])('maps %s to %s, for a real true only', (flag, area) => {
    expect(who({ keyFob: false, [flag]: true })?.areas).toEqual([area]);
    for (const value of ['true', 1, {}]) {
      expect(who({ keyFob: false, [flag]: value })).toBeNull();
    }
  });

  it('gives every flagged area once, and never the private ones', () => {
    const all = { generalRequests: true, fridayFeedback: true, volunteer: true, events: true };
    expect(who({ ...all, roomBooking: true, maintenance: true })?.areas).toEqual([
      'fobs',
      'maintenance',
      'spaces',
      'volunteers',
      'feedback',
    ]);
    expect(who({ nikah: true, housing: true, accounting: true, media: true })?.areas).toEqual([
      'fobs',
    ]);
    expect(who({ ...all, role: 'Super Admin' })?.areas).toEqual(MANAGER_AREAS);
  });
});

describe('findManager', () => {
  const caller = { uid: 'uAmina', email: 'amina@example.com', emailVerified: true };
  const everything = {
    ...base,
    maintenance: true,
    roomBooking: true,
    volunteer: true,
    fridayFeedback: true,
  };
  const record: FobManagerRecord = {
    email: 'amina@example.com',
    name: 'Amina Example',
    role: 'manager',
    active: true,
    by: 'Lead Example',
    at: 1,
  };
  const listing = (...rs: FobManagerRecord[]) => ({
    manager: async (person: string) => rs.find((r) => personKey(r.email) === person) ?? null,
  });
  const portal = (access: unknown) => async () => access;

  it('takes a record without areas as fobs only, whatever the portal adds', async () => {
    const found = await findManager(listing(record), portal(everything), caller);
    expect(found?.areas).toEqual(['fobs']);
  });

  it('takes a listed lead as having every area', async () => {
    const lead = listing({ ...record, role: 'lead', areas: ['spaces'] });
    expect((await findManager(lead, portal(null), caller))?.areas).toEqual(MANAGER_AREAS);
  });

  it.each(['amina@example.com', 'a.mina@example.com'])(
    'gives someone removed nothing in any area (portal email %s)',
    async (email) => {
      const removed = listing({ ...record, email, active: false, areas: [...MANAGER_AREAS] });
      const access = portal({ ...everything, email });
      expect(await findManager(removed, access, caller)).toBeNull();
      for (const area of MANAGER_AREAS) {
        await expect(requireManager(removed, access, caller, area)).rejects.toMatchObject({
          code: 'not-manager',
        });
      }
    },
  );

  it('keeps the listed areas when the portal spells the email differently', async () => {
    const tx = listing({ ...record, email: 'a.mina@example.com', areas: ['spaces'] });
    const access = portal({ ...everything, email: 'a.mina@example.com' });
    expect((await findManager(tx, access, caller))?.areas).toEqual(['spaces']);
  });

  it('requires the named area', async () => {
    const tx = listing({ ...record, areas: ['maintenance'] });
    await expect(requireManager(tx, portal(null), caller, 'maintenance')).resolves.toMatchObject({
      areas: ['maintenance'],
    });
    await expect(requireManager(tx, portal(null), caller, 'fobs')).rejects.toMatchObject({
      code: 'not-manager',
    });
  });
});

it('never takes someone with an emailed code for a manager, even if the portal lists that uid', async () => {
  const portal = jest.fn(async () => ({ active: true, role: 'Super Admin', name: 'X' }));
  const own = jest.fn();
  const caller = { uid: visitorUid('boss@example.com'), email: 'boss@example.com' };
  expect(
    await findManager({ manager: own }, portal, { ...caller, emailVerified: true }),
  ).toBeNull();
  expect(portal).not.toHaveBeenCalled();
  expect(own).not.toHaveBeenCalled();
});
