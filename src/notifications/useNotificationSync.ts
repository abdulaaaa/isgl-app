// Keeps the OS notification queue in line with settings + schedule data. Replans (debounced) on
// launch, foreground, relevant settings changes and schedule changes. It never asks for
// permission; only the Settings toggle does.
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import type { MonthScheduleDoc } from '../../shared/schema';
import { MASJID } from '../config/masjid';
import { useMonthSchedule, type MonthScheduleState } from '../data/useMonthSchedule';
import { addMonths, localDateOf, monthOf } from '../domain/time';
import { useSettings } from '../state/settings';
import { registerTopUp as defaultRegister } from './backgroundTask';
import { coldStartDeps } from './coldStart';
import { buildPlanInputs, replan as defaultReplan } from './replan';

export const REPLAN_DEBOUNCE_MS = 1000;

export interface NotificationSyncOptions {
  /** Injected in tests. Defaults are skipped on web and under Jest. */
  replan?: typeof defaultReplan;
  register?: typeof defaultRegister;
  now?: () => Date;
}

const docOf = (s: MonthScheduleState): MonthScheduleDoc | null =>
  s.status === 'ready' ? s.month : s.status === 'error' ? (s.cached ?? null) : null;

export function useNotificationSync(opts: NotificationSyncOptions = {}): void {
  const real = Platform.OS !== 'web' && !process.env.JEST_WORKER_ID;
  const active = opts.replan !== undefined || real;
  const replanFn = opts.replan ?? defaultReplan;
  const registerFn = opts.register ?? (real ? defaultRegister : undefined);
  const nowFn = opts.now;

  const notifications = useSettings((s) => s.notifications);
  const duhaOffsetMinutes = useSettings((s) => s.duhaOffsetMinutes);
  const nightConvention = useSettings((s) => s.nightConvention);

  const thisMonth = monthOf(localDateOf((nowFn ?? (() => new Date()))(), MASJID.timeZone));
  const current = docOf(useMonthSchedule(thisMonth, { prefetchNext: false }));
  const next = docOf(useMonthSchedule(addMonths(thisMonth, 1), { prefetchNext: false }));

  const [foreground, setForeground] = useState(0);
  useEffect(() => {
    if (!active) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') setForeground((n) => n + 1);
    });
    return () => sub.remove();
  }, [active]);

  const docs = useMemo(
    () => [current, next].filter((d): d is MonthScheduleDoc => d !== null),
    [current, next],
  );

  useEffect(() => {
    if (!active) return;
    // No schedule yet (loading, offline with an empty cache, or an error): keep the reminders
    // already queued rather than replacing them with an empty plan. Turning reminders off still
    // cancels them, because that needs no data.
    if (notifications.enabled && docs.length === 0) return;
    const timer = setTimeout(() => {
      const now = nowFn ? nowFn() : new Date();
      const { days, extras } = buildPlanInputs(docs, { duhaOffsetMinutes, nightConvention }, now);
      replanFn({ now, settings: notifications, days, extras }).catch(() => {});
    }, REPLAN_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [
    active,
    replanFn,
    nowFn,
    docs,
    notifications,
    duhaOffsetMinutes,
    nightConvention,
    foreground,
  ]);

  const registered = useRef(false);
  useEffect(() => {
    if (!active || !registerFn || !notifications.enabled || registered.current) return;
    registered.current = true;
    registerFn(coldStartDeps()).catch(() => {
      registered.current = false;
    });
  }, [active, registerFn, notifications.enabled]);
}
