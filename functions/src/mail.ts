// Sends the app's emails from an ISGL mailbox.
import { createTransport } from 'nodemailer';

import type { QueuedEmail } from './fobs/email';

/**
 * The mailbox, kept as one secret: its address, a space, then its app password. Google shows app
 * passwords in groups of four, so spaces in the password are dropped.
 */
export function parseLogin(secret: string): { user: string; pass: string } {
  const [user = '', ...rest] = secret.trim().split(/\s+/);
  const pass = rest.join('');
  // Says nothing about what was there: errors end up in the log.
  if (!/^[^\s@]+@[^\s@]+$/.test(user) || pass === '') throw new Error('MAIL_LOGIN is not set up');
  return { user, pass };
}

export const messageOf = (email: QueuedEmail, from: string) => ({
  from: { name: 'Islamic Society of Greater Lafayette', address: from },
  // As an object, so that an address is never read as a list of them.
  to: { name: '', address: email.to },
  subject: email.subject.replace(/\s+/g, ' ').trim(),
  text: email.body,
  // Tells other mail programs not to answer with "out of office".
  headers: { 'Auto-Submitted': 'auto-generated' },
  disableFileAccess: true,
  disableUrlAccess: true,
});

/**
 * Sends one email, or throws. It is not tried again: after a lost connection it may have been sent
 * already, and two are worse than a failure the manager is told about.
 */
export async function sendMail(
  secret: string,
  email: QueuedEmail,
  create: typeof createTransport = createTransport,
): Promise<void> {
  const auth = parseLogin(secret);
  const transport = create({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth,
    // The person is waiting for an answer, and the whole call may take a minute.
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  try {
    await transport.sendMail(messageOf(email, auth.user));
  } finally {
    transport.close();
  }
}
