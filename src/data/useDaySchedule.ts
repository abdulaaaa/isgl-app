import { addLocalDays, monthOf, resolveDay } from '../domain/time';
import type { ResolvedDay } from '../domain/types';
import { useMonthSchedule, type MonthScheduleState } from './useMonthSchedule';

export type DayScheduleState =
  | { status: 'loading'; day: null; nextDay: null }
  | {
      status: 'ready';
      day: ResolvedDay;
      /** null when the following day is not published (yet). */
      nextDay: ResolvedDay | null;
      lastSyncedAt: string | null;
      isFromCache: boolean;
      isOffline: boolean;
    }
  | { status: 'unpublished'; day: null; nextDay: null; date: string }
  | { status: 'error'; day: null; nextDay: null; error: Error };

function findDay(state: MonthScheduleState, date: string): ResolvedDay | null {
  if (state.status !== 'ready') return null;
  const d = state.month.days.find((x) => x.date === date);
  return d ? resolveDay(d, state.month.timezone) : null;
}

export function useDaySchedule(date: string): DayScheduleState {
  const month = monthOf(date);
  const nextDate = addLocalDays(date, 1);
  const nextMonth = monthOf(nextDate);
  const cur = useMonthSchedule(month);
  const nxt = useMonthSchedule(nextMonth, { prefetchNext: false });

  if (cur.status === 'loading') return { status: 'loading', day: null, nextDay: null };
  if (cur.status === 'error') {
    return { status: 'error', day: null, nextDay: null, error: cur.error };
  }
  if (cur.status === 'unpublished') {
    return { status: 'unpublished', day: null, nextDay: null, date };
  }
  const day = findDay(cur, date);
  if (!day) return { status: 'unpublished', day: null, nextDay: null, date };
  const nextDay = findDay(nextMonth === month ? cur : nxt, nextDate);
  return {
    status: 'ready',
    day,
    nextDay,
    lastSyncedAt: cur.lastSyncedAt,
    isFromCache: cur.isFromCache,
    isOffline: cur.isOffline,
  };
}
