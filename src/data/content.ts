// What the masjid tells people. Everyone reads the published copy straight from Firestore; leads
// change it through a function that checks who is asking.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import {
  DEFAULT_CONTENT,
  published,
  type Content,
  type ContentState,
  type PublishedContent,
  type Section,
} from '../../shared/content';
import { callFunction, onSignedOut, useAuth } from '../auth';
import { STALE_TIME_MS } from './queryClient';
import { useScheduleSource } from './scheduleSource';
import { setupReactQueryEnvironment } from './useMonthSchedule';

const KEY = ['content', 1] as const;
const ADMIN = 'content-admin';
/** Nothing in the defaults depends on the date. */
const STARTING = published(DEFAULT_CONTENT, '', 0);

export type PublicContent = {
  /** Always something to show: until the first load, what this version of the app came with. */
  content: PublishedContent;
  /** `starting` means nothing has loaded yet, so a link could be out of date. */
  status: 'ready' | 'starting' | 'failed';
  retry: () => void;
};

export function usePublicContent(): PublicContent {
  setupReactQueryEnvironment();
  const source = useScheduleSource();
  const q = useQuery({
    queryKey: KEY,
    queryFn: async () => (await source.getContent?.()) ?? null,
    staleTime: STALE_TIME_MS,
  });
  const loaded = q.data !== undefined;
  return {
    content: q.data ?? STARTING,
    status: loaded ? 'ready' : q.isError || q.fetchStatus === 'paused' ? 'failed' : 'starting',
    retry: () => void q.refetch(),
  };
}

export type ContentRefusal = 'not-lead' | 'changed';
export function contentRefusal(error: unknown): ContentRefusal | null {
  const reason = (error as { details?: { reason?: unknown } } | null)?.details?.reason;
  return reason === 'not-lead' || reason === 'changed' ? reason : null;
}

function useAdminKey() {
  const client = useQueryClient();
  const auth = useAuth();
  useEffect(() => onSignedOut(() => client.removeQueries({ queryKey: [ADMIN] })), [client]);
  return [ADMIN, auth.status === 'signedIn' ? auth.user.uid : null] as const;
}

/** Everything leads can change, with what is hidden. */
export function useContentState() {
  const key = useAdminKey();
  return useQuery({
    queryKey: key,
    queryFn: () => callFunction<ContentState>('contentAdmin', { action: 'read' }),
    enabled: key[1] !== null,
    networkMode: 'always',
    retry: (count, error) => contentRefusal(error) === null && count < 1,
  });
}

export function useSaveSection() {
  const client = useQueryClient();
  const key = useAdminKey();
  return useMutation({
    networkMode: 'always',
    gcTime: 0,
    mutationFn: (save: { section: Section; version: number; value: Content[Section] }) =>
      callFunction<ContentState>('contentAdmin', { action: 'save', ...save }),
    onSuccess: (state) => {
      client.setQueryData(key, state);
      void client.invalidateQueries({ queryKey: KEY });
    },
    // Someone else changed it first, so show what is there now.
    onError: (error) =>
      contentRefusal(error) === 'changed' ? client.invalidateQueries({ queryKey: key }) : undefined,
  });
}
