// Dates, status words and history sentences for the manager screens. Everything is shown on the
// masjid's calendar and clock, wherever the manager happens to be.
import {
  FOB_TIME_ZONE,
  localDate,
  type FobEvent,
  type FobStatus,
  type ManagerArea,
  type ManagerRole,
  type RequestStatus,
} from '../../../shared/fobs';
import type { Tone } from '../../ui/form';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_MS = 86_400_000;

const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY_MS;

/** "Dec 24", with the year when it is not this one. */
export function shortDate(date: string, now: Date): string {
  const [year, month, day] = date.split('-').map(Number);
  const text = `${MONTHS[month! - 1]} ${day}`;
  return date.startsWith(localDate(now).slice(0, 4)) ? text : `${text}, ${year}`;
}

export const dateOf = (at: number, now: Date) => shortDate(localDate(new Date(at)), now);

const clock = new Intl.DateTimeFormat('en-US', {
  timeZone: FOB_TIME_ZONE,
  hour: 'numeric',
  minute: '2-digit',
});

/** "Today, 10:05 AM" */
export function whenText(at: number, now: Date): string {
  const date = localDate(new Date(at));
  const days = dayNumber(localDate(now)) - dayNumber(date);
  const day = days === 0 ? 'Today' : days === 1 ? 'Yesterday' : shortDate(date, now);
  return `${day}, ${clock.format(at).replace(/\s/g, ' ')}`;
}

const daysSince = (at: number, now: Date) =>
  dayNumber(localDate(now)) - dayNumber(localDate(new Date(at)));

export function waiting(since: number, now: Date): string {
  const days = daysSince(since, now);
  return days <= 0 ? 'Asked today' : `Waiting ${days} ${days === 1 ? 'day' : 'days'}`;
}

type Status = RequestStatus | FobStatus | 'expired';

const PILLS: Record<Status, { label: string; tone: Tone }> = {
  pending: { label: 'Waiting', tone: 'waiting' },
  ready: { label: 'Ready', tone: 'waiting' },
  active: { label: 'Active', tone: 'good' },
  approved: { label: 'Approved', tone: 'good' },
  rejected: { label: 'Rejected', tone: 'bad' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  returned: { label: 'Returned', tone: 'neutral' },
  lost: { label: 'Lost', tone: 'bad' },
  revoked: { label: 'Revoked', tone: 'bad' },
  expired: { label: 'Expired', tone: 'neutral' },
};

export const statusPill = (status: Status) => PILLS[status];

export const AREA_LABEL: Record<ManagerArea, string> = {
  fobs: 'Key fobs',
  maintenance: 'Maintenance',
  spaces: 'Spaces and events',
  volunteers: 'Volunteers',
  feedback: 'Feedback',
  ceremonies: 'Nikah and Janazah',
  housing: 'Housing',
  accounting: 'Reimbursements',
  media: 'Announcements and email list',
  parking: 'Parking',
};

export const areasText = (role: ManagerRole, areas: readonly ManagerArea[]) =>
  role === 'lead' ? 'Everything' : areas.map((a) => AREA_LABEL[a]).join(', ');

export function eventSentence({ type, actorName }: FobEvent): string {
  const who = actorName || 'Someone';
  const by = actorName ? ` by ${actorName}` : '';
  switch (type) {
    case 'created':
      return `${who} sent the request`;
    case 'approved':
      return `${who} approved it`;
    case 'rejected':
      return `${who} rejected it`;
    case 'cancelled':
      return `${who} cancelled it`;
    case 'assigned':
      return `${who} set the fob number`;
    case 'unassigned':
      return `${who} took back the number`;
    case 'handedOver':
      return `Handed over${by}`;
    case 'pickedUp':
      return `${who} confirmed the pickup`;
    case 'returned':
      return `${who} marked it as returned`;
    case 'lost':
      return `${who} reported it lost`;
    case 'found':
      return `${who} marked it as found`;
    case 'revoked':
      return `${who} revoked it`;
    case 'doorUpdated':
      return `Removed from the door system${by}`;
    case 'note':
      return `${who} added a note`;
    case 'message':
      return `${who} sent a message`;
    case 'imported':
      return 'Brought over from the portal';
    case 'linked':
      return `${who} linked it to an account`;
    case 'expiryChanged':
      return `${who} changed the end date`;
    case 'pinViewed':
      return `${who} looked up the door PIN`;
    case 'blocked':
      return `${who} stopped the door PIN for this person`;
    case 'unblocked':
      return `${who} allowed the door PIN again`;
    case 'deletedMember':
      return 'The member deleted their account';
    case 'managerAdded':
      return `${who} added a manager`;
    case 'managerRemoved':
      return `${who} removed a manager`;
    case 'managerRoleChanged':
      return `${who} changed a manager`;
    case 'emailFailed':
      return 'The email could not be sent';
  }
}

/** The text under an event. End date changes are stored as "YYYY-MM-DD". */
export function eventNote({ type, note }: FobEvent, now: Date): string | null {
  if (type !== 'expiryChanged' || !note) return note;
  return note.replace(/^\d{4}-\d{2}-\d{2}/, (date) => shortDate(date, now));
}
