// Maintenance reports, space requests, volunteering and feedback. Everything goes through two
// functions that check who is asking. As with fobs.ts, nothing here is saved on the device.
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import type { z } from 'zod';

import type {
  ServiceAdminReplies,
  ServiceDetailReply,
  ServiceMemberReplies,
} from '../../shared/serviceReplies';
import {
  isOpen,
  type ServiceAdminAction,
  type ServiceErrorCode,
  type ServiceFormSchema,
  type ServiceKind,
  type ServiceMemberAction,
} from '../../shared/services';
import { callFunction, onSignedOut, useAuth } from '../auth';
import { ISGL_EVENTS } from './isglEvents';

const ROOT = 'services';
/** How often an open request is checked while its screen is showing. Coming back checks at once. */
const OPEN_SERVICE_POLL_MS = 5 * 60_000;

/** Why a call was refused, or null when it simply failed. */
export function serviceErrorReason(error: unknown): ServiceErrorCode | null {
  const reason = (error as { details?: { reason?: unknown } } | null)?.details?.reason;
  return typeof reason === 'string' ? (reason as ServiceErrorCode) : null;
}

const MESSAGES: Record<ServiceErrorCode, string> = {
  'not-manager': 'Only the managers who handle these can do this.',
  'not-found': 'We couldn\u2019t find that. It may have been removed.',
  'wrong-status': 'This has changed since you opened it. Check it and try again.',
  'sign-in-needed': 'Please sign in to send this.',
  'unverified-email': 'Your Google email address isn\u2019t verified.',
  'too-many': 'That\u2019s a lot of requests for now. Try again later, or call the office.',
  'date-passed': 'That date and time have passed.',
  'space-taken': 'That space is already booked at that time.',
  'portal-unreadable':
    'We couldn\u2019t check the older portal\u2019s bookings. Check them yourself, then approve.',
  'bad-photo': 'We couldn\u2019t use that photo. Try another one.',
  'photo-limit': 'We can\u2019t take more photos today. Remove the photo and send it without one.',
};

/** What to tell the person, in plain words. */
export function serviceErrorMessage(error: unknown): string {
  const reason = serviceErrorReason(error);
  if (reason && MESSAGES[reason]) return MESSAGES[reason];
  if ((error as { code?: string } | null)?.code === 'functions/invalid-argument') {
    return 'Something in the form isn\u2019t right. Check it and try again.';
  }
  return 'That didn\u2019t work. Check your connection and try again.';
}

/** A refusal is an answer, so asking again would not change it. */
const retry = (count: number, error: unknown) => serviceErrorReason(error) === null && count < 1;

/** Signed out, the call goes without a token, which is how people send a request unnamed. */
const member = <A extends ServiceMemberAction['action']>(
  action: { action: A } & Record<string, unknown>,
) => callFunction<ServiceMemberReplies[A]>('serviceMember', action);
const admin = <A extends ServiceAdminAction['action']>(
  action: { action: A } & Record<string, unknown>,
) => callFunction<ServiceAdminReplies[A]>('serviceAdmin', action);

/** Forgets every reply when the person signs out or changes account. */
function useClearOnSignOut(client: QueryClient) {
  useEffect(() => onSignedOut(() => client.removeQueries({ queryKey: [ROOT] })), [client]);
}

/** The signed-in uid, which is part of every key so that accounts never share data. */
function useUid(): string | null {
  const client = useQueryClient();
  useClearOnSignOut(client);
  const auth = useAuth();
  return auth.status === 'signedIn' ? auth.user.uid : null;
}

const shared = { retry, networkMode: 'always' } as const;
const once = { networkMode: 'always', gcTime: 0 } as const;

const newKey = () =>
  [Date.now(), Math.random(), Math.random()]
    .map((n) => n.toString(36).slice(-11))
    .join('-')
    .replace(/\./g, '_');

/**
 * Sends a form, signed in or not. Sending the same thing again, after a lost connection, carries the
 * same key, so the server stores it once. Anything changed in between makes it a new request.
 */
export function useSubmitService() {
  const last = useRef<{ form: string; key: string } | null>(null);
  const client = useQueryClient();
  const uid = useUid();
  return useMutation({
    ...once,
    mutationFn: (form: z.input<typeof ServiceFormSchema>) => {
      const text = JSON.stringify(form);
      if (last.current?.form !== text) last.current = { form: text, key: newKey() };
      return member({ action: 'submit', form, key: last.current.key });
    },
    onSuccess: () => {
      last.current = null;
      return uid === null ? undefined : client.invalidateQueries({ queryKey: [ROOT, uid, 'mine'] });
    },
  });
}

export function useMyServices() {
  const uid = useUid();
  return useQuery({
    ...shared,
    queryKey: [ROOT, uid, 'mine'],
    queryFn: () => member({ action: 'mine' }),
    enabled: uid !== null,
    refetchInterval: (q) =>
      (q.state.data as ServiceMemberReplies['mine'] | undefined)?.requests.some((r) =>
        isOpen(r.status),
      )
        ? OPEN_SERVICE_POLL_MS
        : false,
  });
}

export function useCancelSpace() {
  const client = useQueryClient();
  const uid = useUid();
  return useMutation({
    ...once,
    mutationFn: (requestId: string) => member({ action: 'cancelSpace', requestId }),
    // Also after a refusal: a manager may have acted first.
    onSettled: () => client.invalidateQueries({ queryKey: [ROOT, uid, 'mine'] }),
  });
}

export function useServiceOverview(enabled = true) {
  const uid = useUid();
  return useQuery({
    ...shared,
    queryKey: [ROOT, uid, 'admin', 'overview'],
    queryFn: () => admin({ action: 'overview' }),
    enabled: enabled && uid !== null,
  });
}

export function useServiceList(kind: ServiceKind) {
  const uid = useUid();
  return useQuery({
    ...shared,
    queryKey: [ROOT, uid, 'admin', 'list', kind],
    queryFn: () => admin({ action: 'list', kind }),
    enabled: uid !== null,
  });
}

/** What is booked in a month (YYYY-MM), here and in the older portal. */
export function useServiceBookings(month: string) {
  const uid = useUid();
  return useQuery({
    ...shared,
    queryKey: [ROOT, uid, 'admin', 'bookings', month],
    queryFn: () => admin({ action: 'bookings', month }),
    enabled: uid !== null,
  });
}

export function useServiceDetail(requestId: string) {
  const uid = useUid();
  return useQuery({
    ...shared,
    queryKey: [ROOT, uid, 'admin', 'detail', requestId],
    queryFn: () => admin({ action: 'detail', requestId }),
    enabled: uid !== null && requestId !== '',
  });
}

/** A maintenance photo. Held only while something is showing it. */
export function useServicePhoto(requestId: string, enabled: boolean) {
  const uid = useUid();
  return useQuery({
    ...shared,
    gcTime: 0,
    queryKey: [ROOT, uid, 'admin', 'photo', requestId],
    queryFn: () => admin({ action: 'photo', requestId }),
    enabled: enabled && uid !== null && requestId !== '',
  });
}

export type ServiceChange = Exclude<
  ServiceAdminAction,
  { action: 'overview' | 'list' | 'bookings' | 'detail' | 'photo' }
>;

/** Any manager change. The reply is the fresh detail, so only the lists are read again. */
export function useServiceChange() {
  const client = useQueryClient();
  const uid = useUid();
  const key = [ROOT, uid, 'admin'];
  return useMutation({
    ...once,
    mutationFn: (action: ServiceChange): Promise<ServiceDetailReply> => admin(action),
    onSuccess: (reply, action) => {
      client.setQueryData([...key, 'detail', reply.request.id], reply);
      if (action.action === 'removePhoto') {
        client.removeQueries({ queryKey: [...key, 'photo', action.requestId] });
      }
      void client.invalidateQueries({ queryKey: [...key, 'list'] });
      void client.invalidateQueries({ queryKey: [...key, 'bookings'] });
      void client.invalidateQueries({ queryKey: ISGL_EVENTS });
      void client.invalidateQueries({ queryKey: [...key, 'overview'] });
    },
    // Someone else may have acted first: show what is true now.
    onError: (_, action) =>
      'requestId' in action &&
      client.invalidateQueries({ queryKey: [...key, 'detail', action.requestId] }),
  });
}
