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

/** Codes for signing in by email. */
export const CODE_GAP = 60_000;
export const CODES_PER_HOUR = 5;
export const CODES_PER_DAY = 10;
/** Everyone on the masjid's own wifi counts as one network. */
export const CODES_PER_NETWORK = 30;
export const ALL_CODES_PER_DAY = 200;

export type LimitTx = Pick<ServiceTx, 'limit' | 'putLimit'>;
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

async function read(tx: LimitTx, key: string, max: number, expiresAt: number): Promise<Counter> {
  const count = (await tx.limit(key))?.count ?? 0;
  if (count >= max) throw new ServiceError('too-many');
  return { key, max, expiresAt, count };
}

/** Today's way of hashing, and what saves its salt the first time. */
async function hashing(tx: LimitTx, now: number, newSalt: () => string) {
  const key = `salt-${localDate(new Date(now))}`;
  const saved = (await tx.limit(key))?.salt;
  const salt = saved ?? newSalt();
  return {
    hash: (value: string) =>
      createHash('sha256').update(`${salt}|${value}`).digest('hex').slice(0, 40),
    saveSalt: () => {
      if (!saved) tx.putLimit(key, { count: 0, salt, expiresAt: now + 2 * DAY });
    },
  };
}

function use(tx: LimitTx, counters: Counter[]) {
  for (const { key, count, expiresAt } of counters) {
    tx.putLimit(key, { count: count + 1, expiresAt });
  }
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
  const { hash, saveSalt } = await hashing(tx, now, newSalt);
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
    saveSalt();
    use(tx, counters);
  };
}

/** The same for a sign-in code sent to `email`, asked for from `address`. */
export async function allowCode(
  tx: LimitTx,
  email: string,
  address: string,
  now: number,
  newSalt: () => string,
): Promise<() => void> {
  const { hash, saveSalt } = await hashing(tx, now, newSalt);
  const hour = Math.floor(now / HOUR);
  const last = hash(`code-last|${email}`);
  if (((await tx.limit(last))?.expiresAt ?? 0) > now) throw new ServiceError('too-many');
  const counters = [
    await read(tx, hash(`code|${hour}|${email}`), CODES_PER_HOUR, now + HOUR),
    await read(tx, hash(`code|${email}`), CODES_PER_DAY, now + DAY),
    await read(tx, hash(`code-from|${hour}|${network(address)}`), CODES_PER_NETWORK, now + HOUR),
    await read(tx, `codes-${localDate(new Date(now))}`, ALL_CODES_PER_DAY, now + DAY),
  ];
  return () => {
    saveSalt();
    tx.putLimit(last, { count: 1, expiresAt: now + CODE_GAP });
    use(tx, counters);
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
