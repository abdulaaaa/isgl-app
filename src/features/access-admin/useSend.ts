import { useRef } from 'react';

import type { DetailReply } from '../../../shared/fobReplies';
import { useAdminAction } from '../../data/fobs';
import { check, type FieldErrors } from './check';

/** Sends a manager's change once, after checking it. Returns what is wrong with the form. */
export function useSend(onDone?: (reply: DetailReply) => void) {
  const mutation = useAdminAction();
  // `isPending` only shows after a render, which is too late to stop a double tap.
  const sending = useRef(false);
  const send = (raw: object): FieldErrors => {
    const checked = check(raw);
    if ('errors' in checked) return checked.errors;
    if (!sending.current) {
      sending.current = true;
      mutation.mutate(checked.action, {
        onSuccess: onDone,
        onSettled: () => {
          sending.current = false;
        },
      });
    }
    return {};
  };
  return {
    send,
    busy: mutation.isPending,
    failure: mutation.isError ? { action: mutation.variables.action, error: mutation.error } : null,
  };
}
