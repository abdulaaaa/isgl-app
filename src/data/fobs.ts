// Key fob data for the Services tab. Everything goes through two functions that check who is asking.
// Nothing here is saved on the device: persist.ts keeps only the prayer schedule, and calls fail at
// once when offline instead of being stored to send later.
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import type {
  DetailReply,
  FobsReply,
  HomeReply,
  ManagersReply,
  MemberReplies,
  OverviewReply,
  RequestsReply,
  ViewPinReply,
  VisitorsReply,
} from '../../shared/fobReplies';
import type { AdminAction, FobErrorCode, MemberAction } from '../../shared/fobs';
import { callFunction, onSignedOut, useAuth } from '../auth';

const ROOT = 'fobs';
/** How often an open request is checked while its screen is showing. Coming back checks at once. */
const OPEN_REQUEST_POLL_MS = 5 * 60_000;

const OPEN = ['pending', 'ready'];

/** Why a call was refused, or null when it simply failed. */
export function fobErrorReason(error: unknown): FobErrorCode | null {
  const reason = (error as { details?: { reason?: unknown } } | null)?.details?.reason;
  return typeof reason === 'string' ? (reason as FobErrorCode) : null;
}

const MESSAGES: Record<FobErrorCode, string> = {
  'not-manager': 'Only key fob managers can do this.',
  'not-found': 'We couldn\u2019t find that. It may have been removed.',
  'already-open': 'You already have a request or an active fob.',
  'fob-held': 'That fob number is already in use, or it was lost.',
  'bad-number': 'Enter the number printed on the fob, using digits only.',
  'wrong-status': 'This has changed since you opened it. Check it and try again.',
  blocked: 'Visitor access isn\u2019t available for this account. Please contact the office.',
  'needs-approval': 'A manager needs to approve this visit first.',
  'no-pin-now': 'There is no door PIN right now. Please contact the office.',
  'not-today': 'That date isn\u2019t available.',
  limit: 'You\u2019ve reached the limit for now. Please contact the office.',
  'manager-account':
    'This is a manager\u2019s account, so it can\u2019t be deleted or blocked here.',
  'not-lead': 'Only a lead can change who the managers are.',
  'own-access': 'You can\u2019t change your own access. Ask another lead.',
  'unverified-email': 'Your Google email address isn\u2019t verified.',
};

/** What to tell the person, in plain words. */
export function fobErrorMessage(error: unknown): string {
  const reason = fobErrorReason(error);
  if (reason && MESSAGES[reason]) return MESSAGES[reason];
  if ((error as { code?: string } | null)?.code === 'functions/invalid-argument') {
    return 'Something in the form isn\u2019t right. Check it and try again.';
  }
  return 'That didn\u2019t work. Check your connection and try again.';
}

/** A refusal is an answer, so asking again would not change it. */
const retry = (count: number, error: unknown) => fobErrorReason(error) === null && count < 1;

const member = <A extends MemberAction>(action: A) =>
  callFunction<MemberReplies[A['action']]>('fobMember', action);
const admin = <T>(action: AdminAction) => callFunction<T>('fobAdmin', action);

/** Forgets every fob reply when the person signs out or changes account. */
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

export function useMemberHome() {
  const uid = useUid();
  return useQuery({
    ...shared,
    queryKey: [ROOT, uid, 'home'],
    queryFn: () => member({ action: 'home' }),
    enabled: uid !== null,
    refetchInterval: (q) =>
      (q.state.data as HomeReply | undefined)?.requests.some((r) => OPEN.includes(r.status))
        ? OPEN_REQUEST_POLL_MS
        : false,
  });
}

/** Any member change except the PIN. The home reply is re-read before this settles. */
export function useMemberAction() {
  const client = useQueryClient();
  const uid = useUid();
  return useMutation({
    networkMode: 'always',
    gcTime: 0,
    mutationFn: (action: Exclude<MemberAction, { action: 'home' | 'viewPin' }>): Promise<unknown> =>
      member(action),
    onSuccess: (_, action) =>
      // The account is gone; the screen signs out next.
      action.action === 'deleteAccount'
        ? undefined
        : client.invalidateQueries({ queryKey: [ROOT, uid, 'home'] }),
  });
}

/** Today's door PIN. Returned to the caller only, so it is never held in a cache. */
export const viewVisitorPin = (requestId: string): Promise<ViewPinReply> =>
  member({ action: 'viewPin', requestId });

export function useAdminOverview(enabled = true) {
  const uid = useUid();
  return useQuery({
    ...shared,
    queryKey: [ROOT, uid, 'admin', 'overview'],
    queryFn: () => admin<OverviewReply>({ action: 'overview' }),
    enabled: enabled && uid !== null,
  });
}

export type AdminView = 'requests' | 'fobs' | 'visitors';
type ListReply = Partial<RequestsReply & FobsReply & VisitorsReply>;

export function useAdminList(view: AdminView) {
  const uid = useUid();
  return useQuery({
    ...shared,
    queryKey: [ROOT, uid, 'admin', 'list', view],
    queryFn: () => admin<ListReply>({ action: 'list', view }),
    enabled: uid !== null,
  });
}

/** Reads the lists again, looking in the older portal now instead of when it is next due. */
export function useAdminRefresh() {
  const client = useQueryClient();
  const uid = useUid();
  return useMutation({
    networkMode: 'always',
    gcTime: 0,
    mutationFn: (view: AdminView) => admin<ListReply>({ action: 'list', view, refresh: true }),
    onSuccess: (reply, view) => {
      client.setQueryData([ROOT, uid, 'admin', 'list', view], reply);
      void client.invalidateQueries({ queryKey: [ROOT, uid, 'admin', 'overview'] });
      return client.invalidateQueries({
        queryKey: [ROOT, uid, 'admin', 'list'],
        predicate: (q) => q.queryKey.at(-1) !== view,
      });
    },
  });
}

export function useAdminDetail(requestId: string) {
  const uid = useUid();
  return useQuery({
    ...shared,
    queryKey: [ROOT, uid, 'admin', 'detail', requestId],
    queryFn: () => admin<DetailReply>({ action: 'detail', requestId }),
    enabled: uid !== null && requestId !== '',
  });
}

export function useManagers() {
  const uid = useUid();
  return useQuery({
    ...shared,
    queryKey: [ROOT, uid, 'admin', 'managers'],
    queryFn: () => admin<ManagersReply>({ action: 'managers' }),
    enabled: uid !== null,
  });
}

export type ManagerChange = Extract<AdminAction, { action: 'saveManager' | 'removeManager' }>;

/** Adds, changes or removes a manager. The reply is the fresh list. */
export function useManagerChange() {
  const client = useQueryClient();
  const uid = useUid();
  const key = [ROOT, uid, 'admin', 'managers'];
  return useMutation({
    networkMode: 'always',
    gcTime: 0,
    mutationFn: (action: ManagerChange) => admin<ManagersReply>(action),
    onSuccess: (reply) => client.setQueryData(key, reply),
    // Another lead may have acted first: show what is true now.
    onError: () => void client.invalidateQueries({ queryKey: key }),
  });
}

/** An action on a request, a fob or a visit. */
export type RecordChange = Exclude<
  AdminAction,
  ManagerChange | { action: 'overview' | 'list' | 'detail' | 'managers' }
>;

/** Any manager change. The reply is the fresh detail, so only the lists are read again. */
export function useAdminAction() {
  const client = useQueryClient();
  const uid = useUid();
  return useMutation({
    networkMode: 'always',
    gcTime: 0,
    mutationFn: (action: RecordChange) => admin<DetailReply>(action),
    onSuccess: (reply, action) => {
      const key = [ROOT, uid, 'admin'];
      const ids = new Set([reply.row.request.id]);
      if ('requestId' in action) ids.add(action.requestId);
      ids.forEach((id) => client.setQueryData([...key, 'detail', id], reply));
      void client.invalidateQueries({ queryKey: [...key, 'list'] });
      void client.invalidateQueries({ queryKey: [...key, 'overview'] });
    },
    // Someone else may have acted first: show what is true now.
    onError: (_, action) => {
      if (!('requestId' in action)) return;
      void client.invalidateQueries({ queryKey: [ROOT, uid, 'admin', 'detail', action.requestId] });
    },
  });
}
