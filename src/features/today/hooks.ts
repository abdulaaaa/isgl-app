import { useMemo } from 'react';

import { MASJID } from '../../config/masjid';
import { useDaySchedule } from '../../data/useDaySchedule';
import { buildTimeline } from '../../domain/countdown';
import { addLocalDays, localDateOf } from '../../domain/time';
import type { PrayerEvent, ResolvedDay } from '../../domain/types';
import { useExtraTimes, useStableDay } from '../../hooks/useExtraTimes';
import { useNow } from '../../hooks/useNow';

/** Masjid-local date, re-evaluated once a minute (and on foreground). */
export function useToday(): { today: string; now: Date } {
  const now = useNow(60_000);
  return { today: localDateOf(now, MASJID.timeZone), now };
}

/**
 * Yesterday, today and tomorrow as one event timeline, so the current period and the next event
 * are right across midnight and between Isha and Fajr.
 */
export function useLiveTimeline(today: string): PrayerEvent[] {
  const y = useDaySchedule(addLocalDays(today, -1));
  const t = useDaySchedule(today);
  const yDay = useStableDay(y.status === 'ready' ? y.day : null);
  const tDay = useStableDay(t.status === 'ready' ? t.day : null);
  const nDay = useStableDay(t.status === 'ready' ? t.nextDay : null);
  const yExtras = useExtraTimes(yDay, tDay);
  const tExtras = useExtraTimes(tDay, nDay);
  return useMemo(() => {
    const days = [yDay, tDay, nDay].filter((d): d is ResolvedDay => d !== null);
    const duha: Record<string, Date | null> = {};
    if (yDay) duha[yDay.date] = yExtras?.duha ?? null;
    if (tDay) duha[tDay.date] = tExtras?.duha ?? null;
    return buildTimeline(days, { duha });
  }, [yDay, tDay, nDay, yExtras, tExtras]);
}
