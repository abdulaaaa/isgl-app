// How much one person, one network and everyone together may send. Nothing here says who anyone is:
// people and addresses are stored as hashes with a random salt that changes every day.
import { createHash } from 'node:crypto';

import { localDate } from '../../../shared/fobs';
import type { ManagerArea } from '../../../shared/fobs';
import type { ServiceRequest } from '../../../shared/services';
import { ServiceError, type ServiceTx } from './store';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export const SIGNED_IN_PER_DAY = 10;
const ADDRESS_PER_HOUR = 10;
export const SIGNED_OUT_PER_DAY = 100;
/**
 * A Janazah or a safety concern can't wait for tomorrow, so each has an allowance of its own that
 * nothing else can use up.
 */
export const URGENT_PER_DAY = 500;
/** Photos take almost all the space, so there are fewer of them than of requests. */
export const PHOTOS_SIGNED_OUT_PER_DAY = 20;
const PHOTOS_PER_DAY = 100;
/**
 * Manager alerts share the masjid's daily email allowance, so a flood of requests can't use it up.
 * After this many in a day an area gets at most one an hour, so it is never left without any.
 */
export const ALERTS_PER_DAY = 20;

export type UrgentKind = 'janazah' | 'safety';
export function urgentKind(r: Pick<ServiceRequest, 'kind'> & { urgency?: string }) {
  if (r.kind === 'janazah') return 'janazah';
  return r.kind === 'maintenance' && r.urgency === 'safety' ? 'safety' : null;
}

export type Sender = { uid: string } | { address: string };

/** One customer often gets a /56 of IPv6 addresses to themselves, so those count as one. */
export function network(address: string): string {
  const plain = address
    .trim()
    .toLowerCase()
    .replace(/^::ffff:(?=\d+\.)/, '');
  if (!plain.includes(':')) return plain;
  const [head = '', tail] = plain.split('::') as [string, string?];
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const gap = tail === undefined ? 0 : Math.max(0, 8 - left.length - right.length);
  const parts = [...left, ...Array<string>(gap).fill('0'), ...right].slice(0, 4);
  // The last two digits of the fourth part are the customer's own to choose.
  return parts
    .map((part, i) => (i === 3 ? part.padStart(4, '0').slice(0, 2) : part.replace(/^0+(?=.)/, '')))
    .join(':');
}

type Counter = { key: string; max: number; expiresAt: number; count: number };

async function read(
  tx: ServiceTx,
  key: string,
  max: number,
  expiresAt: number,
  reason: 'too-many' | 'photo-limit' = 'too-many',
): Promise<Counter> {
  const count = (await tx.limit(key))?.count ?? 0;
  if (count >= max) throw new ServiceError(reason);
  return { key, max, expiresAt, count };
}

/**
 * Checks the sender's allowance and returns what records the use of it. Firestore wants all reads
 * first, so call the returned function among the writes.
 */
export async function allow(
  tx: ServiceTx,
  sender: Sender,
  now: number,
  newSalt: () => string,
  what: { urgent: UrgentKind | null; photo: boolean } = { urgent: null, photo: false },
): Promise<() => void> {
  const today = localDate(new Date(now));
  const saltKey = `salt-${today}`;
  const saved = (await tx.limit(saltKey))?.salt;
  const salt = saved ?? newSalt();
  const hash = (value: string) =>
    createHash('sha256').update(`${salt}|${value}`).digest('hex').slice(0, 40);

  const hour = Math.floor(now / HOUR);
  const counters =
    'uid' in sender
      ? [await read(tx, hash(`uid|${sender.uid}`), SIGNED_IN_PER_DAY, now + DAY)]
      : [
          await read(
            tx,
            hash(`address|${what.urgent ?? ''}|${hour}|${network(sender.address)}`),
            ADDRESS_PER_HOUR,
            now + HOUR,
          ),
          what.urgent
            ? await read(tx, `${what.urgent}-${today}`, URGENT_PER_DAY, now + DAY)
            : await read(tx, `all-${today}`, SIGNED_OUT_PER_DAY, now + DAY),
        ];
  if (what.photo) {
    const photos = (key: string, max: number) =>
      read(tx, `${key}-${today}`, max, now + DAY, 'photo-limit');
    counters.push(await photos('photos', PHOTOS_PER_DAY));
    if (!('uid' in sender)) {
      counters.push(await photos('photos-signed-out', PHOTOS_SIGNED_OUT_PER_DAY));
    }
  }
  return () => {
    if (!saved) tx.putLimit(saltKey, { count: 0, salt, expiresAt: now + 2 * DAY });
    for (const { key, count, expiresAt } of counters) {
      tx.putLimit(key, { count: count + 1, expiresAt });
    }
  };
}

/**
 * Whether managers of this area may be emailed about a request now. Urgent ones are counted apart,
 * so that ordinary ones never hold them back.
 */
export async function allowAlert(
  tx: ServiceTx,
  area: ManagerArea,
  urgent: UrgentKind | null,
  now: number,
): Promise<boolean> {
  const key = `alerts-${area}${urgent ? `-${urgent}` : ''}-${localDate(new Date(now))}`;
  const { count = 0, at = 0 } = (await tx.limit(key)) ?? {};
  if (count >= ALERTS_PER_DAY && now - at < HOUR) return false;
  tx.putLimit(key, { count: count + 1, at: now, expiresAt: now + 2 * DAY });
  return true;
}
