// The managers' private lists. Everything goes through one function that checks who is asking, and
// as with fobs.ts nothing here is saved on the device.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import type { Answers } from '../../shared/cases';
import {
  REGISTER_ERRORS,
  type Register,
  type RegisterErrorCode,
  type RegisterListReply,
  type RegisterReplies,
} from '../../shared/registers';
import { callFunction, onSignedOut, useAuth } from '../auth';

const ROOT = 'registers';

/** Why a call was refused, or null when it simply failed. */
function registerRefusal(error: unknown): RegisterErrorCode | null {
  const reason = (error as { details?: { reason?: unknown } } | null)?.details?.reason;
  return REGISTER_ERRORS.find((r) => r === reason) ?? null;
}

const MESSAGES: Record<RegisterErrorCode, string> = {
  'not-manager': 'Only the managers who keep this list can open it.',
  'not-lead': 'Only leads can change this list.',
  changed:
    'Someone else changed this first. The list now shows what is there. Check it, then try again.',
  exists: 'That vehicle is on the list already. Search for its plate to change it.',
  'room-taken': 'Someone else has that room on some of those days.',
  'in-use': 'This room has stays, past ones too. Remove them or move them to another room first.',
};

export function registerErrorMessage(error: unknown): string {
  const reason = registerRefusal(error);
  if (reason) return MESSAGES[reason];
  if ((error as { code?: string } | null)?.code === 'functions/invalid-argument') {
    return 'Something in the form isn\u2019t right. Check it and try again.';
  }
  return 'That didn\u2019t work. Check your connection and try again.';
}

function useKey() {
  const client = useQueryClient();
  const auth = useAuth();
  useEffect(() => onSignedOut(() => client.removeQueries({ queryKey: [ROOT] })), [client]);
  return [ROOT, auth.status === 'signedIn' ? auth.user.uid : null] as const;
}

export function useRegister(register: Register, enabled = true) {
  const key = useKey();
  return useQuery({
    queryKey: [...key, register],
    queryFn: () => callFunction<RegisterListReply>('registerAdmin', { action: 'list', register }),
    enabled: enabled && key[1] !== null,
    networkMode: 'always',
    retry: (count, error) => registerRefusal(error) === null && count < 1,
  });
}

export type RegisterChange =
  | { action: 'save'; id: string; version: number; values: Answers }
  | { action: 'remove'; id: string; version: number };

export function useRegisterChange(register: Register) {
  const client = useQueryClient();
  const key = [...useKey(), register];
  return useMutation({
    networkMode: 'always',
    gcTime: 0,
    mutationFn: (change: RegisterChange) =>
      callFunction<RegisterReplies['save' | 'remove']>('registerAdmin', { ...change, register }),
    onSuccess: (reply, { id }) => {
      client.setQueryData<RegisterListReply>(key, (old) => {
        const others = old?.records.filter((r) => r.id !== id) ?? [];
        return old && { ...old, records: 'record' in reply ? [reply.record, ...others] : others };
      });
    },
    // After a refusal the list shown may be old. After a success it is right as it stands, so the
    // whole list is read again only the next time it is opened.
    onSettled: (_reply, error) =>
      void client.invalidateQueries({ queryKey: key, refetchType: error ? 'active' : 'none' }),
  });
}
