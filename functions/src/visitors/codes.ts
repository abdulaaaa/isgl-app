// Sends a code to an email address and checks it, without Firebase itself so it can be tested.
import { createHash } from 'node:crypto';

import {
  visitorCodeActionSchema,
  type CodeErrorCode,
  type VisitorCodeReplies,
} from '../../../shared/visitorCode';
import { CallError, label, parse } from '../fobs/calls';
import type { QueuedEmail } from '../fobs/email';
import { allowCode, type LimitTx } from '../services/limits';
import { ServiceError } from '../services/store';
import { visitorUid } from './identity';

export const CODE_LASTS = 10 * 60_000;
export const MAX_TRIES = 5;

/** Neither the code nor the address is stored, only a hash of both. */
export type StoredCode = { hash: string; expiresAt: number; tries: number };

export interface CodeTx extends LimitTx {
  code(id: string): Promise<StoredCode | null>;
  putCode(id: string, c: StoredCode): void;
  deleteCode(id: string): void;
}

export type CodeDeps = {
  /** One atomic change; `fn` may run again after a conflict. */
  run<T>(fn: (tx: CodeTx) => Promise<T>): Promise<T>;
  /** Deletes a few codes that have expired. */
  sweep: (now: number) => Promise<void>;
  now: () => number;
  newId: () => string;
  newCode: () => string;
  newSalt: () => string;
  pushEmail: (email: QueuedEmail) => Promise<void>;
  /** A sign-in token for this uid, whose sessions carry the claims. */
  signInToken: (uid: string, claims: { visitorEmail: string }) => Promise<string>;
  /** Gets a short label only: errors can quote personal details. */
  warn: (label: string) => void;
};

const refuse = (reason: CodeErrorCode) => new CallError('failed-precondition', reason);

const hashOf = (id: string, email: string, code: string) =>
  createHash('sha256').update(`${id}|${email}|${code}`).digest('hex');

const emailWith = (to: string, code: string, now: number): QueuedEmail => ({
  to,
  subject: 'Your ISGL sign-in code',
  body: [
    'Assalamu alaikum,',
    '',
    `Your code for the ISGL app is ${code}. It works for 10 minutes.`,
    '',
    'This code only signs you in. It does not open the door.',
    'ISGL will never ask you for it. If you did not ask for a code, you can ignore this email.',
    '',
    'Islamic Society of Greater Lafayette',
  ].join('\n'),
  createdAt: now,
});

/** The answer is the same whoever the address belongs to. */
async function send(deps: CodeDeps, email: string, address: string) {
  const id = deps.newId();
  const code = deps.newCode();
  const now = deps.now();
  await deps.run(async (tx) => {
    const used = await allowCode(tx, email, address, now, deps.newSalt);
    used();
    tx.putCode(id, { hash: hashOf(id, email, code), expiresAt: now + CODE_LASTS, tries: 0 });
  });
  try {
    await deps.pushEmail(emailWith(email, code, now));
  } catch (e) {
    deps.warn(`email failed: ${label(e)}`);
    await deps.run(async (tx) => tx.deleteCode(id));
    throw refuse('not-sent');
  }
  await deps.sweep(now).catch(() => deps.warn('clean-up failed'));
  return { id };
}

/** Wrong, expired, used and unknown codes all get the same answer. */
async function check(deps: CodeDeps, id: string, email: string, code: string) {
  const right = await deps.run(async (tx) => {
    const stored = await tx.code(id);
    if (!stored || stored.expiresAt <= deps.now() || stored.tries >= MAX_TRIES) return false;
    if (stored.hash !== hashOf(id, email, code)) {
      tx.putCode(id, { ...stored, tries: stored.tries + 1 });
      return false;
    }
    // In the same change as the check, so a code can't be used twice.
    tx.deleteCode(id);
    return true;
  });
  if (!right) throw refuse('bad-code');
  return { token: await deps.signInToken(visitorUid(email), { visitorEmail: email }) };
}

export async function visitorCodeCall(
  deps: CodeDeps,
  data: unknown,
  address: string,
): Promise<VisitorCodeReplies[keyof VisitorCodeReplies]> {
  try {
    const action = parse(visitorCodeActionSchema, data);
    return action.action === 'send'
      ? await send(deps, action.email, address)
      : await check(deps, action.id, action.email, action.code);
  } catch (e) {
    if (e instanceof CallError) throw e;
    if (e instanceof ServiceError && e.code === 'too-many') throw refuse('too-many');
    deps.warn(`visitorCode failed: ${label(e)}`);
    throw new CallError('internal');
  }
}
