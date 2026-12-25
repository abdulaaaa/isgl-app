import { labelOf, SPACES, type ServiceKind, type ServiceRequest } from '../../../shared/services';
import type { QueuedEmail } from '../fobs/email';

const SITE = 'https://isgl-prayer.web.app';
const SIGNATURE = 'Islamic Society of Greater Lafayette';

const ADDRESS = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;

const NOUN: Record<ServiceKind, string> = {
  maintenance: 'maintenance report',
  space: 'space request',
  volunteer: 'offer to volunteer',
  friday: 'Friday feedback',
  general: 'feedback',
  nikah: 'Nikah request',
  janazah: 'Janazah request',
  housing: 'housing request',
  reimbursement: 'reimbursement request',
  media: 'announcement request',
  emailList: 'email list request',
};

const day = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
const clock = (time: string) => {
  const [h, m] = time.split(':') as [string, string];
  const hour = Number(h);
  return `${hour % 12 || 12}:${m} ${hour < 12 ? 'AM' : 'PM'}`;
};

const lines = (...parts: (string | false | null)[]) =>
  parts.filter((p): p is string => typeof p === 'string').join('\n');

const heading = (r: ServiceRequest): { subject: string; line: string } => {
  if (r.kind === 'space') {
    const what = `${labelOf(SPACES, r.space)} on ${day.format(new Date(`${r.date}T12:00:00Z`))}, ${clock(r.start)} to ${clock(r.end)}`;
    switch (r.status) {
      case 'approved':
        return { subject: 'Your ISGL space request is approved', line: `Approved: ${what}.` };
      case 'cancelled':
        return { subject: 'Your ISGL booking is cancelled', line: `Cancelled: ${what}.` };
      default:
        return { subject: 'About your ISGL space request', line: `Not approved: ${what}.` };
    }
  }
  if (r.status === 'approved') {
    return {
      subject: `Your ISGL ${NOUN[r.kind]} is approved`,
      line: `Your ${NOUN[r.kind]} is approved.`,
    };
  }
  if (r.status === 'declined') {
    return {
      subject: `About your ISGL ${NOUN[r.kind]}`,
      line: `Your ${NOUN[r.kind]} was not approved.`,
    };
  }
  const done = r.status === 'fixed' ? 'has been fixed' : r.status === 'closed' && 'is now closed';
  return {
    subject: `About your ISGL ${NOUN[r.kind]}`,
    line: `Your ${NOUN[r.kind]} ${done || 'is being looked at'}.`,
  };
};

/** Tells the person what changed, or null when there is no usable address. */
export function emailForRequester(r: ServiceRequest, now: number): QueuedEmail | null {
  if (!ADDRESS.test(r.email)) return null;
  const { subject, line } = heading(r);
  // A typed address may be a stranger's, so nothing the sender wrote is repeated to it.
  const name = r.emailVerified ? r.name.replace(/\s+/g, ' ').trim() : '';
  const body = lines(
    `Assalamu alaikum${name ? ` ${name}` : ''},`,
    '',
    line,
    r.message && `\nMessage from ISGL: ${r.message}`,
    r.uid && `\nSee your requests: ${SITE}/access`,
    '',
    SIGNATURE,
  );
  return { to: r.email, subject, body, createdAt: now };
}

export type AlertReason = 'new' | 'cancelled';

/** Tells one manager that something needs a look. It names nobody and quotes nothing. */
export function emailForManager(
  to: string,
  r: ServiceRequest,
  reason: AlertReason,
  now: number,
): QueuedEmail | null {
  if (!ADDRESS.test(to)) return null;
  const urgent = r.kind === 'maintenance' && r.urgency === 'safety';
  const subject =
    reason === 'cancelled'
      ? 'A space booking was cancelled'
      : `${urgent ? 'Safety concern: new' : 'New'} ISGL ${NOUN[r.kind]}`;
  const body = lines(
    'Assalamu alaikum,',
    '',
    reason === 'cancelled'
      ? 'Someone cancelled a space booking that was already approved.'
      : `There is a new ${NOUN[r.kind]}.`,
    '',
    `Open it in the app: ${SITE}/access/manage-services/${r.id}`,
    '',
    SIGNATURE,
  );
  return { to, subject, body, createdAt: now };
}
