import { useMemo } from 'react';

import { MASJID } from '../../config/masjid';
import { useMonthSchedule, type MonthScheduleState } from '../../data/useMonthSchedule';
import { checkIqamahs, type IqamahIssue } from '../../domain/iqamahCheck';
import { addMonths, localDateOf, monthOf } from '../../domain/time';
import { useNow } from '../../hooks/useNow';

const docOf = (s: MonthScheduleState) =>
  s.status === 'ready' ? s.month : s.status === 'error' ? s.cached : undefined;

/** What to change from today to the end of what ISGL has published, at most next month. */
export function useIqamahIssues(): {
  /** Null until this month's times are here. */
  issues: IqamahIssue[] | null;
  /** The last day that was checked. */
  until: string | null;
  failed: boolean;
} {
  const today = localDateOf(useNow(60_000), MASJID.timeZone);
  const month = monthOf(today);
  const thisMonth = useMonthSchedule(month);
  const nextMonth = useMonthSchedule(addMonths(month, 1), { prefetchNext: false });
  const now = docOf(thisMonth);
  const next = docOf(nextMonth);
  return useMemo(() => {
    const days = [...(now?.days ?? []), ...(next?.days ?? [])].filter((d) => d.date >= today);
    return {
      issues: now ? checkIqamahs(days) : null,
      until: days.length > 0 ? days[days.length - 1]!.date : null,
      failed: !now && (thisMonth.status === 'error' || thisMonth.status === 'unpublished'),
    };
  }, [now, next, today, thisMonth.status]);
}
