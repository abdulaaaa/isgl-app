import { useRef } from 'react';

import { serviceAdminActionSchema } from '../../../shared/services';
import { useServiceChange, type ServiceChange } from '../../data/services';

export type FieldErrors = Partial<Record<string, string>>;
export type Send = (action: Record<string, unknown>) => FieldErrors;
/** Which actions a section of the page reports the errors of. */
export type Failure = { action: ServiceChange['action']; error: unknown } | null;

const MESSAGES: Record<string, string> = {
  message: 'Write a short reason.',
  note: 'Write the note first.',
};

/** Sends a manager's change once, after checking it. Returns what is wrong with the form. */
export function useSend() {
  const mutation = useServiceChange();
  // `isPending` only shows after a render, which is too late to stop a double tap.
  const sending = useRef(false);
  const send: Send = (raw) => {
    const checked = serviceAdminActionSchema.safeParse(raw);
    if (!checked.success) {
      return Object.fromEntries(
        checked.error.issues.map(({ path }) => {
          const field = String(path[0]);
          return [field, MESSAGES[field] ?? 'Check this and try again.'];
        }),
      );
    }
    if (!sending.current) {
      sending.current = true;
      mutation.mutate(checked.data as ServiceChange, {
        onSettled: () => {
          sending.current = false;
        },
      });
    }
    return {};
  };
  const failure: Failure = mutation.isError
    ? { action: mutation.variables.action, error: mutation.error }
    : null;
  return { send, busy: mutation.isPending, failure };
}
