// How much one person, one network and everyone together may send. Nothing here says who anyone is:
// people and addresses are stored as hashes with a random salt that changes every day.
import { createHash } from 'node:crypto';

import { localDate } from '../../../shared/fobs';
import type { ManagerArea } from '../../../shared/fobs';
import { ServiceError, type ServiceTx } from './store';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export const SIGNED_IN_PER_DAY = 10;
export const ADDRESS_PER_HOUR = 10;
export const SIGNED_OUT_PER_DAY = 100;
/** Manager alerts share the masjid's daily email allowance, so a flood of requests can't use it up. */
export const ALERTS_PER_DAY = 20;

export type Sender = { uid: string } | { address: string };

/** One home or phone gets a whole /64 of IPv6 addresses, so those count as one. */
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
  return [...left, ...Array<string>(gap).fill('0'), ...right]
    .slice(0, 4)
    .map((part) => part.replace(/^0+(?=.)/, ''))
    .join(':');
}

type Counter = { key: string; max: number; expiresAt: number; count: number };

async function read(tx: ServiceTx, key: string, max: number, expiresAt: number): Promise<Counter> {
  const count = (await tx.limit(key))?.count ?? 0;
  if (count >= max) throw new ServiceError('too-many');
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
            hash(`address|${hour}|${network(sender.address)}`),
            ADDRESS_PER_HOUR,
            now + HOUR,
          ),
          await read(tx, `all-${today}`, SIGNED_OUT_PER_DAY, now + DAY),
        ];
  return () => {
    if (!saved) tx.putLimit(saltKey, { count: 0, salt, expiresAt: now + 2 * DAY });
    for (const { key, count, expiresAt } of counters) {
      tx.putLimit(key, { count: count + 1, expiresAt });
    }
  };
}

/** Whether managers of this area may still be emailed about new requests today. */
export async function allowAlert(tx: ServiceTx, area: ManagerArea, now: number): Promise<boolean> {
  const key = `alerts-${area}-${localDate(new Date(now))}`;
  const count = (await tx.limit(key))?.count ?? 0;
  if (count >= ALERTS_PER_DAY) return false;
  tx.putLimit(key, { count: count + 1, expiresAt: now + 2 * DAY });
  return true;
}
