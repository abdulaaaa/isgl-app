import { FobEventTypeSchema, type FobEventType } from '../../../shared/fobs';
import { ago, event, NOW } from './fixtures.testutil';
import { eventNote, eventSentence, shortDate, statusPill, waiting, whenText } from './words';

const SENTENCES: Record<FobEventType, string> = {
  created: 'Bilal Example sent the request',
  approved: 'Bilal Example approved it',
  rejected: 'Bilal Example rejected it',
  cancelled: 'Bilal Example cancelled it',
  assigned: 'Bilal Example set the fob number',
  unassigned: 'Bilal Example took back the number',
  handedOver: 'Handed over by Bilal Example',
  pickedUp: 'Bilal Example confirmed the pickup',
  returned: 'Bilal Example marked it as returned',
  lost: 'Bilal Example reported it lost',
  found: 'Bilal Example marked it as found',
  revoked: 'Bilal Example revoked it',
  doorUpdated: 'Removed from the door system by Bilal Example',
  note: 'Bilal Example added a note',
  message: 'Bilal Example sent a message',
  imported: 'Brought over from the portal',
  linked: 'Bilal Example linked it to an account',
  expiryChanged: 'Bilal Example changed the end date',
  pinViewed: 'Bilal Example looked up the door PIN',
  blocked: 'Bilal Example stopped the door PIN for this person',
  unblocked: 'Bilal Example allowed the door PIN again',
  deletedMember: 'The member deleted their account',
  emailFailed: 'The email could not be sent',
  managerAdded: 'Bilal Example added a manager',
  managerRemoved: 'Bilal Example removed a manager',
  managerRoleChanged: 'Bilal Example changed a manager',
};

it.each(FobEventTypeSchema.options)('says %s in plain words', (type) => {
  expect(eventSentence(event({ type }))).toBe(SENTENCES[type]);
});

it('copes with an event without a name', () => {
  expect(eventSentence(event({ actorName: '', type: 'approved' }))).toBe('Someone approved it');
  expect(eventSentence(event({ actorName: '', type: 'handedOver' }))).toBe('Handed over');
});

it('writes the date in an end date note as people do', () => {
  const note = '2027-03-01. It had been removed from the door system, so add it back there.';
  expect(eventNote(event({ type: 'expiryChanged', note }), NOW)).toBe(
    'Mar 1, 2027. It had been removed from the door system, so add it back there.',
  );
  expect(eventNote(event({ type: 'note', note: '2027-03-01' }), NOW)).toBe('2027-03-01');
  expect(eventNote(event({ note: null }), NOW)).toBeNull();
});

it('gives days and times on the masjid calendar', () => {
  expect(whenText(Date.parse('2026-12-24T15:05:00Z'), NOW)).toBe('Today, 10:05 AM');
  // Still the 23rd in Indiana, though the 24th in UTC.
  expect(whenText(Date.parse('2026-12-24T03:00:00Z'), NOW)).toBe('Yesterday, 10:00 PM');
  expect(whenText(Date.parse('2025-11-02T17:00:00Z'), NOW)).toBe('Nov 2, 2025, 12:00 PM');
  expect(shortDate('2026-12-31', NOW)).toBe('Dec 31');
  expect(shortDate('2027-01-01', NOW)).toBe('Jan 1, 2027');
});

it('counts days of waiting', () => {
  expect(waiting(ago(0), NOW)).toBe('Asked today');
  expect(waiting(ago(1), NOW)).toBe('Waiting 1 day');
  expect(waiting(ago(12), NOW)).toBe('Waiting 12 days');
});

it('names every status in words', () => {
  expect(statusPill('pending')).toEqual({ label: 'Waiting', tone: 'waiting' });
  expect(statusPill('lost')).toEqual({ label: 'Lost', tone: 'bad' });
  expect(statusPill('expired')).toEqual({ label: 'Expired', tone: 'neutral' });
});
