// Validates what a manager typed with the same schema the server uses, and words the problems.
import { adminActionSchema, type AdminAction } from '../../../shared/fobs';
import type { ManagerChange, RecordChange } from '../../data/fobs';

export type FieldErrors = Partial<Record<string, string>>;

const MESSAGES: Record<string, string> = {
  name: 'Enter their name.',
  fobNumber: 'Enter the fob number.',
  email: 'Enter a full email address.',
  phone: 'Enter at least 7 digits, or leave it empty.',
  message: 'Write a short reason.',
  note: 'Write the note first.',
  areas: 'Choose at least one area.',
};

type Checked<A> = { action: A } | { errors: FieldErrors };

function parse<A extends AdminAction>(raw: object): Checked<A> {
  const parsed = adminActionSchema.safeParse(raw);
  if (parsed.success) return { action: parsed.data as A };
  const errors: FieldErrors = {};
  for (const issue of parsed.error.issues) {
    const field = String(issue.path[0]);
    errors[field] = MESSAGES[field] ?? 'Check this and try again.';
  }
  return { errors };
}

/** `raw` leaves optional fields undefined when their boxes are empty. */
export const check = (raw: object) => parse<RecordChange>(raw);
export const checkManager = (raw: object) => parse<ManagerChange>(raw);
