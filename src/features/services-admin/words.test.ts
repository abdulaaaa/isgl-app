import { event, friday, general, maintenance, NOW, space, volunteer } from './fixtures.testutil';
import {
  answers,
  byline,
  eventSentence,
  matches,
  rowTitle,
  slotText,
  split,
  statusPill,
  datePassed,
} from './words';

const labels = (r: Parameters<typeof answers>[0]) => Object.fromEntries(answers(r, NOW));

it('titles a row by what matters for its kind', () => {
  expect(rowTitle(maintenance(), NOW)).toBe('Kitchen sink');
  expect(rowTitle(space(), NOW)).toBe('Kitchen \u00b7 Dec 30 \u00b7 6:00 PM to 8:00 PM');
  expect(rowTitle(volunteer(), NOW)).toBe('Amina Example');
  expect(rowTitle(general(), NOW)).toBe('The tap keeps dripping all night long and\u2026');
  expect(rowTitle(general({ details: 'Thank you' }), NOW)).toBe('Thank you');
  expect(rowTitle(volunteer({ name: '', accountDeleted: true }), NOW)).toBe('Deleted account');
  expect(rowTitle(general({ details: '', accountDeleted: true }), NOW)).toBe('Deleted account');
});

it('says who and when', () => {
  expect(byline(maintenance(), NOW)).toBe('Amina Example \u00b7 Dec 22, 12:00 PM');
  expect(byline(volunteer(), NOW)).toBe('Dec 22, 12:00 PM');
  expect(byline(general({ name: '' }), NOW)).toBe('Anonymous \u00b7 Dec 22, 12:00 PM');
});

it('puts safety first, then the newest, and keeps finished ones apart', () => {
  const { open, earlier } = split(
    [
      maintenance({ id: 'old', createdAt: 1 }),
      maintenance({ id: 'done', status: 'fixed', createdAt: 9 }),
      maintenance({ id: 'safety', urgency: 'safety', createdAt: 2 }),
      maintenance({ id: 'new', createdAt: 3 }),
    ],
    NOW,
  );
  expect(open.map((r) => r.id)).toEqual(['safety', 'new', 'old']);
  expect(earlier.map((r) => r.id)).toEqual(['done']);
});

it('puts pending spaces in date order, and bookings to come apart from past ones', () => {
  const { open, upcoming, earlier } = split(
    [
      space({ id: 'later', date: '2027-01-02' }),
      space({ id: 'evening', date: '2026-12-30', start: '19:00' }),
      space({ id: 'morning', date: '2026-12-30', start: '09:00' }),
      space({ id: 'coming', status: 'approved', date: '2027-01-05' }),
      space({ id: 'approved', status: 'approved', date: '2026-12-01' }),
    ],
    NOW,
  );
  expect(upcoming.map((r) => r.id)).toEqual(['coming']);
  expect(open.map((r) => r.id)).toEqual(['morning', 'evening', 'later']);
  expect(earlier.map((r) => r.id)).toEqual(['approved']);
});

it('marks only pending spaces whose time has started', () => {
  expect(datePassed(space({ date: '2026-12-24', start: '11:00' }), NOW)).toBe(true);
  expect(datePassed(space({ date: '2026-12-24', start: '13:00' }), NOW)).toBe(false);
  expect(datePassed(space({ date: '2026-12-01', status: 'approved' }), NOW)).toBe(false);
  expect(datePassed(maintenance(), NOW)).toBe(false);
});

it('searches names, details and titles', () => {
  expect(matches(maintenance(), ' amina ', NOW)).toBe(true);
  expect(matches(maintenance(), 'DRIPPING', NOW)).toBe(true);
  expect(matches(maintenance(), 'sink', NOW)).toBe(true);
  expect(matches(space(), 'family dinner', NOW)).toBe(true);
  expect(matches(maintenance(), 'roof', NOW)).toBe(false);
});

it('labels every answer and skips the empty ones', () => {
  expect(labels(maintenance({ urgency: 'safety', category: null }))).toEqual({
    Name: 'Amina Example',
    Location: 'Kitchen sink',
    Urgency: 'Safety concern',
    Details: maintenance().details,
    Sent: 'Dec 22, 12:00 PM',
  });
  expect(labels(space())).toMatchObject({
    Space: 'Kitchen',
    Date: 'Dec 30',
    Time: '6:00 PM to 8:00 PM',
    Use: 'Event',
    'Event name': 'Family dinner',
    People: '25',
    'List as an upcoming event': 'No',
  });
  expect(Object.keys(labels(space()))).not.toContain('Organization');
  expect(labels(volunteer())).toMatchObject({ 'Wants to help with': 'Ramadan' });
  expect(labels(friday({ name: '' }))).toMatchObject({
    Name: 'Anonymous',
    'Jumu\u2019ah': 'First Jumu\u2019ah',
    'Overall experience': 'Good',
    'Hearing the speaker': 'Needs improvement',
    'Khutbah length': 'About right',
    Topic: 'Audio / sound',
  });
  expect(labels(general({ name: '', details: '', accountDeleted: true }))).toEqual({
    Name: 'This person deleted their account',
    Sent: 'Dec 22, 12:00 PM',
  });
});

it('words the statuses', () => {
  expect(statusPill('pending')).toEqual({ label: 'Waiting', tone: 'waiting' });
  expect(statusPill('inProgress').label).toBe('In progress');
  expect(slotText('09:30', '12:00')).toBe('9:30 AM to 12:00 PM');
});

it('tells the history in plain words', () => {
  const by = { actorUid: 'm1', actorName: 'Bilal Example' };
  expect(eventSentence(event())).toBe('Sent');
  expect(eventSentence(event({ type: 'moved', status: 'inProgress', ...by }))).toBe(
    'Bilal Example marked it in progress',
  );
  expect(eventSentence(event({ type: 'moved', status: 'cancelled' }))).toBe('They cancelled it');
  expect(eventSentence(event({ type: 'moved', status: 'declined', ...by }))).toBe(
    'Bilal Example declined it',
  );
  expect(eventSentence(event({ type: 'checkedByHand', ...by }))).toBe(
    'Bilal Example checked the older portal by hand',
  );
  expect(eventSentence(event({ type: 'emailFailed', ...by }))).toBe('The email could not be sent');
});
