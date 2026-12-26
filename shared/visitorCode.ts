// Signing in with a code sent by email, for visitors without a Google account: what the app sends
// to `visitorCode` and what it answers.
import { z } from 'zod';

export const CODE_ERRORS = ['bad-code', 'too-many', 'not-sent'] as const;
export type CodeErrorCode = (typeof CODE_ERRORS)[number];

/** One plain address. The characters left out are the ones that could make it a list. */
export const VisitorEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(180)
  .regex(/^[^\s@,;:<>()[\]"\\]+@[^\s@,;:<>()[\]"\\]+\.[^\s@,;:<>()[\]"\\]+$/);

export const visitorCodeActionSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('send'), email: VisitorEmailSchema }),
  z.strictObject({
    action: z.literal('check'),
    /** From the answer to `send`: a code only works where it was asked for. */
    id: z.string().regex(/^[0-9a-f]{32}$/),
    email: VisitorEmailSchema,
    code: z.string().regex(/^\d{6}$/),
  }),
]);
export type VisitorCodeAction = z.infer<typeof visitorCodeActionSchema>;

export type VisitorCodeReplies = { send: { id: string }; check: { token: string } };
