// Someone who signed in with an emailed code. They are kept apart from Google accounts, even with
// the same email address: an own uid, and an own name for the address in their token. The usual
// `email` stays empty, so nothing that trusts it, here or in the older portal, takes them for a
// member or a manager.
import { createHash } from 'node:crypto';

const PREFIX = 'visitor-';

export const visitorUid = (email: string) =>
  PREFIX + createHash('sha256').update(email).digest('hex').slice(0, 40);

export const isVisitor = (uid: string) => uid.startsWith(PREFIX);

/** The address a visitor proved is theirs, or null for everyone else. */
export function visitorEmail(auth: {
  uid: string;
  token: { visitorEmail?: unknown };
}): string | null {
  const email = auth.token.visitorEmail;
  return typeof email === 'string' && auth.uid === visitorUid(email) ? email : null;
}
