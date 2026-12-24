// Validates what a manager typed with the same schema the server uses, and words the problems.
import { adminActionSchema, type AdminAction } from '../../../shared/fobs';

export type FieldErrors = Partial<Record<string, string>>;

const MESSAGES: Record<string, string> = {
  name: 'Enter their name.',
  fobNumber: 'Enter the fob number.',
  email: 'Enter a full email address.',
  phone: 'Enter at least 7 digits, or leave it empty.',
  message: 'Write a short reason.',
  note: 'Write the note first.',
};

type Sendable = Exclude<AdminAction, { action: 'overview' | 'list' | 'detail' }>;

/** `raw` leaves optional fields undefined when their boxes are empty. */
export function check(raw: object): { action: Sendable } | { errors: FieldErrors } {
  const parsed = adminActionSchema.safeParse(raw);
  if (parsed.success) return { action: parsed.data as Sendable };
  const errors: FieldErrors = {};
  for (const issue of parsed.error.issues) {
    const field = String(issue.path[0]);
    errors[field] = MESSAGES[field] ?? 'Check this and try again.';
  }
  return { errors };
}
