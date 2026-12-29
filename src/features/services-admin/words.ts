// Labels, sorting and history sentences for the service manager screens. Dates and times are the
// masjid's, wherever the manager happens to be.
import type { ServiceRow } from '../../../shared/serviceReplies';
import { CASE_FORMS } from '../../../shared/cases';
import {
  FRIDAY_RATINGS,
  FRIDAY_TOPICS,
  hasStarted,
  isOpen,
  isUnderway,
  ISSUE_CATEGORIES,
  JUMUAH_SESSIONS,
  KHUTBAH_LENGTHS,
  labelOf,
  RATINGS,
  SPACES,
  URGENCIES,
  USES,
  VOLUNTEER_AREAS,
  type ServiceEvent,
  type ServiceKind,
  type ServiceStatus,
} from '../../../shared/services';
import { caseAnswer } from '../access/caseWords';
import type { Tone } from '../../ui/form';
import { timeLabel } from '../../ui/time';
import { shortDate, whenText } from '../access-admin/words';

export const KIND_LABEL: Record<ServiceKind, string> = {
  maintenance: 'Maintenance',
  space: 'Spaces',
  volunteer: 'Volunteers',
  friday: 'Friday feedback',
  general: 'General feedback',
  nikah: 'Nikah',
  janazah: 'Janazah',
  housing: 'Housing',
  reimbursement: 'Reimbursements',
  media: 'Announcements',
  emailList: 'Email list',
};

export const KIND_NOUN: Record<ServiceKind, string> = {
  maintenance: 'Maintenance report',
  space: 'Space request',
  volunteer: 'Offer to volunteer',
  friday: 'Friday feedback',
  general: 'Feedback',
  nikah: 'Nikah request',
  janazah: 'Janazah request',
  housing: 'Housing request',
  reimbursement: 'Reimbursement request',
  media: 'Announcement request',
  emailList: 'Email list request',
};

const PILLS: Record<ServiceStatus, { label: string; tone: Tone }> = {
  new: { label: 'New', tone: 'waiting' },
  inProgress: { label: 'In progress', tone: 'waiting' },
  fixed: { label: 'Fixed', tone: 'good' },
  closed: { label: 'Closed', tone: 'neutral' },
  pending: { label: 'Waiting', tone: 'waiting' },
  approved: { label: 'Approved', tone: 'good' },
  declined: { label: 'Declined', tone: 'bad' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

export const statusPill = (status: ServiceStatus) => PILLS[status];

export const slotText = (start: string, end: string) => `${timeLabel(start)} to ${timeLabel(end)}`;

export const isSafety = (r: ServiceRow) => r.kind === 'maintenance' && r.urgency === 'safety';

export const datePassed = (r: ServiceRow, now: Date) =>
  r.kind === 'space' && r.status === 'pending' && hasStarted(r, now);

const WORDS = 8;

function firstWords(text: string): string {
  const words = text.trim().split(/\s+/);
  const short = words.slice(0, WORDS).join(' ').slice(0, 60);
  return short.length < words.join(' ').length ? `${short}\u2026` : short;
}

const DELETED = 'Details removed';
const spaceName = (r: ServiceRow) => (r.kind === 'space' ? labelOf(SPACES, r.space)! : '');

/** The answers that say what it is, then its date. */
function caseTitle(r: CaseRow, now: Date): string {
  const a = r.answers;
  const what = {
    nikah: a.groom && a.bride ? `${a.groom} and ${a.bride}` : '',
    janazah: a.deceased,
    housing: r.name,
    reimbursement: a.amount && `$${a.amount}`,
    media: a.title,
    emailList: caseAnswer(r.kind, 'action', a.action, now),
  }[r.kind];
  return [what, r.kind !== 'reimbursement' && a.date && shortDate(a.date, now)]
    .filter(Boolean)
    .join(' \u00b7 ');
}

export function rowTitle(r: ServiceRow, now: Date): string {
  const fallback = r.accountDeleted ? DELETED : KIND_NOUN[r.kind];
  switch (r.kind) {
    case 'maintenance':
      return r.location || fallback;
    case 'space':
      return `${spaceName(r)} \u00b7 ${shortDate(r.date, now)} \u00b7 ${slotText(r.start, r.end)}`;
    case 'volunteer':
      return r.name || fallback;
    case 'nikah':
    case 'janazah':
    case 'housing':
    case 'reimbursement':
    case 'media':
    case 'emailList':
      return caseTitle(r, now) || fallback;
    default:
      return r.details.trim() ? firstWords(r.details) : fallback;
  }
}

/** Who and when, under the title. A volunteer's name is already the title. */
export function byline(r: ServiceRow, now: Date): string {
  const who = r.accountDeleted ? DELETED : r.name || 'Anonymous';
  const when = whenText(r.createdAt, now);
  return r.kind === 'volunteer' ? when : `${who} \u00b7 ${when}`;
}

export function matches(r: ServiceRow, query: string, now: Date): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const event = r.kind === 'space' ? r.eventName : '';
  return [rowTitle(r, now), r.name, r.details, event].some((t) => t.toLowerCase().includes(q));
}

type CaseRow = Extract<ServiceRow, { answers: unknown }>;
type SpaceRow = Extract<ServiceRow, { kind: 'space' }>;
const slotKey = (r: SpaceRow) => `${r.date} ${r.start}`;

function urgentFirst(a: ServiceRow, b: ServiceRow): number {
  if (a.kind === 'space' && b.kind === 'space') return slotKey(a).localeCompare(slotKey(b));
  return Number(isSafety(b)) - Number(isSafety(a)) || b.createdAt - a.createdAt;
}

/** What still needs doing, bookings still to come, and the rest as the server sent it. */
export function split(rows: readonly ServiceRow[], now: Date) {
  const coming = (r: ServiceRow) =>
    isUnderway(r) || (r.kind === 'space' && r.status === 'approved' && !hasStarted(r, now));
  return {
    open: rows.filter((r) => isOpen(r.status)).sort(urgentFirst),
    upcoming: rows.filter(coming).sort(urgentFirst),
    earlier: rows.filter((r) => !isOpen(r.status) && !coming(r)),
  };
}

type Answer = [label: string, value: string];

function ownAnswers(r: ServiceRow, now: Date): [string, string | null][] {
  switch (r.kind) {
    case 'maintenance':
      return [
        ['Location', r.location],
        ['Problem', labelOf(ISSUE_CATEGORIES, r.category)],
        ['Urgency', labelOf(URGENCIES, r.urgency)],
      ];
    case 'space':
      return [
        ['Space', spaceName(r)],
        ['Date', shortDate(r.date, now)],
        ['Time', slotText(r.start, r.end)],
        ['Use', labelOf(USES, r.use)],
        ['Event name', r.eventName],
        ['Organization', r.organization],
        ['People', r.people === null ? null : String(r.people)],
        ['Help needed', r.help],
        // Scrubbed along with the rest when an account is deleted, so there is no answer to show.
        ['List as an upcoming event', r.accountDeleted ? null : r.listPublicly ? 'Yes' : 'No'],
      ];
    case 'volunteer':
      return [['Wants to help with', labelOf(VOLUNTEER_AREAS, r.area)]];
    case 'friday':
      return [
        ['Jumu\u2019ah', labelOf(JUMUAH_SESSIONS, r.session)],
        ...FRIDAY_RATINGS.map((q): [string, string | null] => [
          q.label,
          labelOf(RATINGS, r.ratings[q.key]),
        ]),
        ['Khutbah length', labelOf(KHUTBAH_LENGTHS, r.khutbahLength)],
        ['Topic', labelOf(FRIDAY_TOPICS, r.topic)],
      ];
    case 'general':
      return [];
    default:
      return CASE_FORMS[r.kind].questions.map((q): [string, string | null] => [
        q.label.replace(' (optional)', ''),
        caseAnswer(r.kind, q.key, r.answers[q.key], now),
      ]);
  }
}

/** Everything they answered, in words. Phone and email are shown as links instead. */
export function answers(r: ServiceRow, now: Date): Answer[] {
  const feedback = r.kind === 'friday' || r.kind === 'general';
  const name = r.accountDeleted ? 'Removed' : r.name || (feedback ? 'Anonymous' : '');
  const all: [string, string | null][] = [
    ['Name', name],
    ...ownAnswers(r, now),
    ['Details', r.details],
    ['Message to them', r.message],
    ['Sent', whenText(r.createdAt, now)],
  ];
  return all.filter((a): a is Answer => Boolean(a[1]));
}

const MOVED: Record<ServiceStatus, string> = {
  new: 'marked it as new',
  inProgress: 'marked it in progress',
  fixed: 'marked it fixed',
  closed: 'closed it',
  pending: 'set it back to waiting',
  approved: 'approved it',
  declined: 'declined it',
  cancelled: 'cancelled it',
};

export function eventSentence({ type, status, actorUid, actorName }: ServiceEvent): string {
  // The person's own actions carry no id, so that nothing names them after their account goes.
  const who = actorUid === null ? 'They' : actorName || 'A manager';
  switch (type) {
    case 'submitted':
      return 'Sent';
    case 'moved':
      return status ? `${who} ${MOVED[status]}` : `${who} changed it`;
    case 'note':
      return `${who} added a note`;
    case 'photoRemoved':
      return actorUid === null
        ? 'The photo was deleted, because this was finished long ago'
        : `${who} removed the photo`;
    case 'checkedByHand':
      return `${who} checked the older portal by hand`;
    case 'emailFailed':
      return 'The email could not be sent';
    case 'deletedMember':
      return 'This person deleted their account';
    case 'erased':
      return `${who} removed their details`;
  }
}
