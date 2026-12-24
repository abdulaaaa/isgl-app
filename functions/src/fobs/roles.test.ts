import { portalManager } from './roles';

const base = {
  active: true,
  keyFob: true,
  role: 'Manager',
  name: 'Amina Example',
  email: 'amina@example.com',
};
const who = (patch: object) => portalManager({ ...base, ...patch });
const allowed = { name: 'Amina Example', email: 'amina@example.com', role: 'manager' };

describe('portalManager', () => {
  it('allows an active manager with keyFob', () => {
    expect(who({})).toEqual(allowed);
  });

  it('allows a Super Admin without keyFob, as a lead', () => {
    expect(who({ role: 'Super Admin', keyFob: false })).toEqual({ ...allowed, role: 'lead' });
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
