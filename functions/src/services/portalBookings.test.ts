import { portalDay, portalTime } from './portalBookings';

const DATE = '2026-10-10';
const reservation = (over = {}) => ({
  status: 'Reserved',
  date: DATE,
  startTime: '6:00 PM',
  endTime: '08:30 PM',
  space: 'Basement room / classroom',
  title: 'Dinner',
  requestId: 'r1',
  ...over,
});
const request = (over = {}) => ({
  status: 'Approved',
  requestedDate: DATE,
  startTime: '1:00 PM',
  endTime: '2:00 PM',
  location: 'Kitchen',
  eventName: 'Class',
  requestId: 'r2',
  ...over,
});
const day = (reservations: unknown, ...requests: unknown[]) =>
  portalDay({ reservations, requests }, DATE);

it.each([
  ['6:30 PM', '18:30'],
  ['06:30 pm', '18:30'],
  ['12:00 AM', '00:00'],
  ['12:15 PM', '12:15'],
  ['18:30', '18:30'],
  ['13:00 PM', null],
  ['0:10 AM', null],
  ['9:75 AM', null],
  ['soon', null],
  [undefined, null],
])('reads the time %p as %p', (raw, time) => expect(portalTime(raw)).toBe(time));

it('finds reservations and approved requests, in order', () => {
  expect(day({ a: reservation() }, { b: request() })).toEqual({
    readable: true,
    bookings: [
      { space: 'kitchen', place: 'Kitchen', title: 'Class', start: '13:00', end: '14:00' },
      {
        space: 'basement',
        place: 'Basement room / classroom',
        title: 'Dinner',
        start: '18:00',
        end: '20:30',
      },
    ],
  });
});

it('keeps a place it does not list, without a space', () => {
  expect(day({ a: reservation({ space: 'ISGL' }) }).bookings[0]).toMatchObject({
    space: null,
    place: 'ISGL',
  });
});

it('ignores other days, and what was never booked or was cancelled', () => {
  expect(
    day(
      { a: reservation({ date: '2026-10-11' }), b: reservation({ status: 'Cancelled' }) },
      // Its reservation was cancelled, so the approval no longer counts.
      { a: request({ requestId: 'r1' }), b: request({ status: 'Pending' }) },
      { c: request({ status: 'Declined' }) },
    ),
  ).toEqual({ readable: true, bookings: [] });
});

it('counts a request without an id even beside a reservation without one', () => {
  const r = day({ a: reservation({ requestId: '' }) }, { b: request({ requestId: '' }) });
  expect(r.bookings).toHaveLength(2);
});

it.each([{ startTime: 'evening' }, { endTime: '' }, { endTime: '5:00 PM' }, { date: 'Oct 10' }])(
  'says so when a booking cannot be understood: %j',
  (over) => expect(day({ a: reservation(over) })).toEqual({ readable: false, bookings: [] }),
);

it('treats an empty portal as no bookings', () => {
  expect(day(null, null, undefined)).toEqual({ readable: true, bookings: [] });
});
