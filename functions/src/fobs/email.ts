import type { FobRequest } from '../../../shared/fobs';

export type EmailedChange = 'ready' | 'approved' | 'rejected' | 'revoked';

/** One item in the queue the portal's script empties. The field names are its contract. */
export interface QueuedEmail {
  to: string;
  subject: string;
  body: string;
  createdAt: number;
}

const LINK = 'https://isgl-prayer.web.app/access';

const fmt = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
const day = (d: string) => fmt.format(new Date(`${d}T12:00:00Z`));

function content(r: FobRequest, change: EmailedChange): { subject: string; lines: string[] } {
  if (r.kind === 'permanent') {
    switch (change) {
      case 'ready':
        return {
          subject: 'Your ISGL key fob is ready for pickup',
          lines: [
            'Your key fob is ready.',
            'Please collect it from the key fob pickup locker outside the office, then open the app and tap "I\'ve picked it up".',
          ],
        };
      case 'approved':
        return {
          subject: 'Your ISGL key fob is active',
          lines: ['Your key fob has been handed over and is now recorded in your name.'],
        };
      case 'rejected':
        return {
          subject: 'About your ISGL key fob request',
          lines: ['Your key fob request was not approved.'],
        };
      case 'revoked':
        return {
          subject: 'Your ISGL key fob access has ended',
          lines: ['Your key fob access has been ended. Please return the fob to the office.'],
        };
    }
  }
  const dates =
    r.visitStart && r.visitEnd
      ? r.visitStart === r.visitEnd
        ? ` for ${day(r.visitStart)}`
        : ` for ${day(r.visitStart)} to ${day(r.visitEnd)}`
      : '';
  switch (change) {
    case 'ready':
    case 'approved':
      return {
        subject: 'Your ISGL visit is approved',
        lines: [
          `Your visit${dates} is approved.`,
          'Open the app on each day of your visit to see how to get in.',
        ],
      };
    case 'rejected':
      return {
        subject: 'About your ISGL visit request',
        lines: [`Your visit request${dates} was not approved.`],
      };
    case 'revoked':
      return {
        subject: 'Your ISGL visitor access has ended',
        lines: [`Your visitor access${dates} has been ended.`],
      };
  }
}

/** The email for a change, or null when there is no one to send it to. Never holds a door PIN. */
export function emailFor(r: FobRequest, change: EmailedChange, now: number): QueuedEmail | null {
  if (r.isTest || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(r.email)) return null;
  const { subject, lines } = content(r, change);
  const name = r.name.replace(/\s+/g, ' ').trim();
  const body = [
    `Assalamu alaikum${name ? ` ${name}` : ''},`,
    '',
    ...lines,
    ...(r.message ? ['', `Message from ISGL: ${r.message}`] : []),
    '',
    `See your request: ${LINK}`,
    '',
    'Islamic Society of Greater Lafayette',
  ].join('\n');
  return { to: r.email, subject, body, createdAt: now };
}

/**
 * Queue the email. Returns false if it could not be queued, so the caller can record that; it never
 * throws, because the change itself is already saved.
 */
export async function queueEmail(
  push: (email: QueuedEmail) => Promise<unknown>,
  r: FobRequest,
  change: EmailedChange,
  now: number,
): Promise<boolean> {
  const email = emailFor(r, change, now);
  if (!email) return true;
  try {
    await push(email);
    return true;
  } catch {
    return false;
  }
}
