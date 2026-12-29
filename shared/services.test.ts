import type { z } from 'zod';

import {
  canMove,
  clashes,
  dateProblem,
  hasStarted,
  isRealTime,
  MAX_PHOTO_BYTES,
  overlaps,
  serviceAdminActionSchema,
  ServiceFormSchema,
  serviceMemberActionSchema,
  type Space,
} from './services';

const ok = (schema: z.ZodType, value: unknown) => schema.safeParse(value).success;

const issue = {
  kind: 'maintenance',
  name: 'Sam Rivera',
  location: 'Wudu area',
  details: 'A tap is leaking',
  urgency: 'normal',
};
const space = {
  kind: 'space',
  name: 'Sam Rivera',
  details: 'Study circle',
  space: 'basement',
  date: '2027-03-01',
  start: '18:00',
  end: '20:00',
  use: 'event',
  listPublicly: false,
};
const volunteer = { kind: 'volunteer', name: 'Sam Rivera', details: 'Weekends' };
const friday = {
  kind: 'friday',
  share: false,
  session: 'first',
  ratings: { overall: 'good' },
  details: 'Clear and short',
};
const general = { kind: 'general', share: false, details: 'Thank you' };

describe('forms', () => {
  it.each([issue, space, volunteer, friday, general])('$kind parses, strictly', (form) => {
    expect(ok(ServiceFormSchema, form)).toBe(true);
    for (const extra of [{ uid: 'x' }, { status: 'approved' }, { emailVerified: true }]) {
      expect(ok(ServiceFormSchema, { ...form, ...extra })).toBe(false);
    }
    expect(ok(ServiceFormSchema, { ...form, details: '  ' })).toBe(false);
    expect(ok(ServiceFormSchema, { ...form, details: '\u200B\u3164' })).toBe(false);
    expect(ok(ServiceFormSchema, { ...form, details: 'x'.repeat(2001) })).toBe(false);
  });

  it('checks contact details only when given', () => {
    expect(ServiceFormSchema.parse(issue)).toMatchObject({ email: '' });
    expect(ok(ServiceFormSchema, { ...issue, email: 'sam' })).toBe(false);
    expect(ServiceFormSchema.parse({ ...issue, email: ' Sam@Example.com ' })).toMatchObject({
      email: 'sam@example.com',
    });
    expect(ok(ServiceFormSchema, { ...volunteer, phone: '12' })).toBe(false);
    expect(ok(ServiceFormSchema, { ...volunteer, phone: '' })).toBe(true);
  });

  it('refuses a booking that ends before it starts, or at an hour that does not exist', () => {
    expect(ok(ServiceFormSchema, { ...space, end: '18:00' })).toBe(false);
    expect(ok(ServiceFormSchema, { ...space, start: '18:00', end: '18:14' })).toBe(false);
    expect(ok(ServiceFormSchema, { ...space, start: '18:00', end: '18:15' })).toBe(true);
    expect(ok(ServiceFormSchema, { ...space, end: '24:00' })).toBe(false);
    expect(ok(ServiceFormSchema, { ...space, date: '2027-02-29' })).toBe(false);
    // The clocks go from 02:00 to 03:00 on 14 March 2027.
    expect(ok(ServiceFormSchema, { ...space, date: '2027-03-14', start: '02:30' })).toBe(false);
    expect(ok(ServiceFormSchema, { ...space, date: '2027-03-14', start: '03:00' })).toBe(true);
  });

  it('limits the photo and refuses anything but base64', () => {
    const photo = (length: number) => 'A'.repeat(length);
    const max = Math.ceil(MAX_PHOTO_BYTES / 3) * 4;
    expect(ok(ServiceFormSchema, { ...issue, photo: photo(max) })).toBe(true);
    expect(ok(ServiceFormSchema, { ...issue, photo: photo(max + 1) })).toBe(false);
    expect(ok(ServiceFormSchema, { ...issue, photo: 'data:image/jpeg;base64,AAAA' })).toBe(false);
    expect(ok(ServiceFormSchema, { ...space, photo: 'AAAA' })).toBe(false);
  });
});

describe('times', () => {
  const slot = (start: string, end: string, date = '2027-03-01') => ({ date, start, end });

  it('knows which times exist', () => {
    expect(isRealTime('2027-03-14', '02:00')).toBe(false);
    expect(isRealTime('2027-11-07', '01:30')).toBe(true); // happens twice
    expect(isRealTime('2027-07-01', '23:59')).toBe(true);
    expect(isRealTime('2027-01-01', '00:00')).toBe(true);
    expect(isRealTime('', '10:00')).toBe(false);
    expect(isRealTime('2027-01-01', '')).toBe(false);
  });

  it('finds overlaps, but not between back-to-back bookings', () => {
    expect(overlaps(slot('10:00', '12:00'), slot('12:00', '13:00'))).toBe(false);
    expect(overlaps(slot('10:00', '12:00'), slot('11:59', '13:00'))).toBe(true);
    expect(overlaps(slot('10:00', '12:00'), slot('09:00', '13:00'))).toBe(true);
    expect(overlaps(slot('10:00', '12:00'), slot('10:00', '12:00', '2027-03-02'))).toBe(false);
  });

  it('clashes only in the same named space', () => {
    const at = (name: Space) => ({ ...slot('10:00', '12:00'), space: name });
    expect(clashes(at('kitchen'), at('kitchen'))).toBe(true);
    expect(clashes(at('kitchen'), at('lawn'))).toBe(false);
    expect(clashes(at('other'), at('other'))).toBe(false);
  });

  it('judges dates by the clock at the masjid', () => {
    const now = new Date('2027-03-02T03:30:00Z'); // 22:30 on 1 March there
    expect(hasStarted({ date: '2027-03-01', start: '22:30' }, now)).toBe(true);
    expect(hasStarted({ date: '2027-03-01', start: '22:31' }, now)).toBe(false);
    expect(dateProblem({ date: '2027-02-28', start: '23:00' }, now)).toBe('date-passed');
    expect(dateProblem({ date: '2028-02-29', start: '10:00' }, now)).toBeNull(); // 365 days
    expect(dateProblem({ date: '2028-03-01', start: '10:00' }, now)).toBe('too-far');
  });
});

describe('statuses', () => {
  it('moves tasks and bookings along their own steps', () => {
    expect(canMove('maintenance', 'new', 'fixed')).toBe(true);
    expect(canMove('volunteer', 'new', 'fixed')).toBe(false);
    expect(canMove('general', 'closed', 'inProgress')).toBe(true);
    expect(canMove('general', 'new', 'new')).toBe(false);
    expect(canMove('space', 'pending', 'approved')).toBe(true);
    expect(canMove('space', 'approved', 'declined')).toBe(false);
    expect(canMove('space', 'approved', 'cancelled')).toBe(true);
    expect(canMove('space', 'cancelled', 'approved')).toBe(false);
    expect(canMove('maintenance', 'new', 'approved')).toBe(false);
  });
});

const id = { requestId: 'req_1' };
describe.each([
  [
    'member',
    serviceMemberActionSchema,
    [{ action: 'submit', form: issue }, { action: 'mine' }, { action: 'cancelSpace', ...id }],
  ],
  [
    'admin',
    serviceAdminActionSchema,
    [
      { action: 'overview' },
      { action: 'list', kind: 'space' },
      { action: 'bookings', month: '2026-10' },
      { action: 'detail', ...id },
      { action: 'photo', ...id },
      { action: 'removePhoto', ...id },
      { action: 'setStatus', ...id, status: 'fixed', emailThem: false },
      { action: 'approveSpace', ...id },
      {
        action: 'addEvent',
        event: {
          eventName: 'Quran night',
          space: 'mainHall',
          date: '2026-10-09',
          start: '19:00',
          end: '20:30',
          listPublicly: true,
        },
      },
      { action: 'declineSpace', ...id, message: 'Already in use' },
      { action: 'cancelSpaceFor', ...id, message: 'Building closed' },
      { action: 'addNote', ...id, note: 'Called' },
      { action: 'erase', ...id },
    ],
  ],
] as const)('%s actions', (_name, schema, actions) => {
  it.each(actions.map((a) => [a.action, a] as const))('%s parses, strictly', (_action, input) => {
    expect(ok(schema, input)).toBe(true);
    expect(ok(schema, { ...input, uid: 'someone' })).toBe(false);
  });

  it('lists every action once', () => {
    const names: string[] = schema.options.map((o) => o.shape.action.value);
    expect(names.sort()).toEqual(actions.map((a) => a.action as string).sort());
  });
});

it('cannot move something back to new', () => {
  const move = { action: 'setStatus', ...id, status: 'new', emailThem: false };
  expect(ok(serviceAdminActionSchema, move)).toBe(false);
});
