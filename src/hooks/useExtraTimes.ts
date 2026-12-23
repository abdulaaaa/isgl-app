import { useMemo, useState } from 'react';

import { MASJID } from '../config/masjid';
import { computeExtraTimes, type ExtraTimes } from '../domain/extraTimes';
import type { ResolvedDay } from '../domain/types';
import { useSettings } from '../state/settings';

/**
 * useDaySchedule rebuilds ResolvedDay objects (and their Dates) on every render. Return the previous
 * object while the content is unchanged so memoised consumers and effects do not churn.
 */
export function useStableDay(day: ResolvedDay | null): ResolvedDay | null {
  const [held, setHeld] = useState(day);
  const same = JSON.stringify(held) === JSON.stringify(day);
  if (!same) setHeld(day);
  return same ? held : day;
}

/** Calculated Duha, Islamic midnight and last third for `day`, using the user's settings. */
export function useExtraTimes(
  day: ResolvedDay | null,
  nextDay: ResolvedDay | null,
): ExtraTimes | null {
  const duhaOffsetMinutes = useSettings((s) => s.duhaOffsetMinutes);
  const nightConvention = useSettings((s) => s.nightConvention);
  return useMemo(
    () =>
      day
        ? computeExtraTimes({
            today: day,
            tomorrow: nextDay,
            latitude: MASJID.latitude,
            longitude: MASJID.longitude,
            timeZone: MASJID.timeZone,
            duhaOffsetMinutes,
            nightConvention,
          })
        : null,
    [day, nextDay, duhaOffsetMinutes, nightConvention],
  );
}
