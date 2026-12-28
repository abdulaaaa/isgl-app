import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { MASJID } from '../config/masjid';
import { appNow } from '../data/demoClock';
import { useDaySchedule } from '../data/useDaySchedule';
import { getSkyState, type SkyState } from '../domain/sky';
import { addLocalDays, localDateOf } from '../domain/time';
import { useExtraTimes } from './useExtraTimes';

const FALLBACK_MS = 5 * 60_000;
const MIN_DELAY_MS = 1000;

const today = (now: Date) => localDateOf(now, MASJID.timeZone);

/**
 * Sky for the masjid right now. Recomputed on mount, at the predicted next phase change, every
 * five minutes as a fallback, and when the app returns to the foreground. Never per second.
 */
export function useSkyState(): SkyState {
  const [clock, setClock] = useState(() => appNow());
  const date = today(clock);
  const today_ = useDaySchedule(date);
  const yesterday = useDaySchedule(addLocalDays(date, -1));
  const todayDay = today_.status === 'ready' ? today_.day : null;
  const yDay = yesterday.status === 'ready' ? yesterday.day : null;
  // The night that ends at today's Fajr began yesterday.
  const lastThird = useExtraTimes(yDay, todayDay)?.lastThird ?? null;
  const fajrMs = todayDay?.athan.fajr?.getTime() ?? null;
  const lastThirdMs = lastThird?.getTime() ?? null;

  const state = useMemo(
    () =>
      getSkyState({
        now: clock,
        latitude: MASJID.latitude,
        longitude: MASJID.longitude,
        fajr: fajrMs === null ? null : new Date(fajrMs),
        lastThird: lastThirdMs === null ? null : new Date(lastThirdMs),
      }),
    [clock, fajrMs, lastThirdMs],
  );

  const nextChange = state.nextPhaseChangeAt?.getTime() ?? null;
  useEffect(() => {
    const refresh = () => setClock(appNow());
    const delay = Math.min(
      FALLBACK_MS,
      nextChange === null ? FALLBACK_MS : Math.max(MIN_DELAY_MS, nextChange - appNow().getTime()),
    );
    const timer = setTimeout(refresh, delay);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [clock, nextChange]);

  return state;
}
