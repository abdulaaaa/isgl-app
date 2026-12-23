import { useMemo } from 'react';

import { getCountdownState, type CountdownState } from '../domain/countdown';
import type { PrayerEvent } from '../domain/types';
import { useNow } from './useNow';

export function useCountdown(timeline: PrayerEvent[]): CountdownState {
  const now = useNow();
  return useMemo(() => getCountdownState(now, timeline), [now, timeline]);
}
