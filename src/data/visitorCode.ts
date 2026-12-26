// Signing in with a code sent by email, for visitors without a Google account.
import {
  VisitorEmailSchema,
  type CodeErrorCode,
  type VisitorCodeReplies,
} from '../../shared/visitorCode';
import { callFunction, signInWithToken } from '../auth';

/** The address as the server will use it, or null when it isn't one. */
export const cleanEmail = (raw: string): string | null =>
  VisitorEmailSchema.safeParse(raw).data ?? null;

/** Emails a code. The answer is the id it has to be sent back with. */
export const sendCode = async (email: string): Promise<string> =>
  (await callFunction<VisitorCodeReplies['send']>('visitorCode', { action: 'send', email })).id;

export async function signInWithCode(id: string, email: string, code: string): Promise<void> {
  const action = { action: 'check', id, email, code };
  await signInWithToken(
    (await callFunction<VisitorCodeReplies['check']>('visitorCode', action)).token,
  );
}

const MESSAGES: Record<CodeErrorCode, string> = {
  'bad-code': 'That code isn\u2019t right, or it has run out. Check it, or send a new one.',
  'too-many': 'Too many codes for now. Wait a minute and try again, or call the office.',
  'not-sent': 'We couldn\u2019t send the email. Check the address, or call the office.',
};

/** What to tell the person, in plain words. */
export function codeErrorMessage(error: unknown): string {
  const reason = (error as { details?: { reason?: string } } | null)?.details?.reason;
  return (
    MESSAGES[reason as CodeErrorCode] ??
    'That didn\u2019t work. Check your connection and try again.'
  );
}
