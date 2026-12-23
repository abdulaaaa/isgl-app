// Orchestrates one replan: settings + permission + planner + scheduler. Never prompts for
// permission (only the Settings toggle does that); it just reads the current state.
import type { MonthScheduleDoc } from '../../shared/schema';
import { MASJID } from '../config/masjid';
import { computeExtraTimes } from '../domain/extraTimes';
import { addLocalDays, localDateOf, resolveDay } from '../domain/time';
import type { ResolvedDay } from '../domain/types';
import type { SettingsData } from '../state/settings';
import { type PermissionsApi } from './permissions';
import { planNotifications, type ExtrasByDate } from './planner';
import { applyPlan, defaultNotificationsApi, type NotificationsApi } from './scheduler';
import * as Notifications from 'expo-notifications';

export type ReplanResult =
  { status: 'disabled' } | { status: 'no-permission' } | { status: 'scheduled'; count: number };

export interface ReplanInput {
  now: Date;
  settings: SettingsData['notifications'];
  days: ResolvedDay[];
  extras: ExtrasByDate;
  api?: NotificationsApi;
  permissions?: Pick<PermissionsApi, 'getPermissions'>;
}

const defaultPermissions: Pick<PermissionsApi, 'getPermissions'> = {
  getPermissions: () => Notifications.getPermissionsAsync(),
};

export async function replan(input: ReplanInput): Promise<ReplanResult> {
  const { now, settings, days, extras } = input;
  const api = input.api ?? defaultNotificationsApi;
  if (!settings.enabled) {
    await applyPlan([], api);
    return { status: 'disabled' };
  }
  const perm = await (input.permissions ?? defaultPermissions).getPermissions();
  if (!(perm.granted || perm.status === 'granted')) return { status: 'no-permission' };
  const plan = planNotifications({ now, days, extras, settings });
  await applyPlan(plan, api);
  return { status: 'scheduled', count: plan.length };
}

/** Live-data equivalent of coldStartDeps().getDays(): days from yesterday on, plus extras. */
export function buildPlanInputs(
  docs: MonthScheduleDoc[],
  settings: Pick<SettingsData, 'duhaOffsetMinutes' | 'nightConvention'>,
  now: Date,
): { days: ResolvedDay[]; extras: ExtrasByDate } {
  const from = addLocalDays(localDateOf(now, MASJID.timeZone), -1);
  const days = [...docs]
    .sort((a, b) => a.month.localeCompare(b.month))
    .flatMap((m) => m.days.map((d) => resolveDay(d, m.timezone)))
    .filter((d) => d.date >= from);
  const extras: ExtrasByDate = {};
  days.forEach((day, i) => {
    const next = days[i + 1];
    const x = computeExtraTimes({
      today: day,
      tomorrow: next && next.date === addLocalDays(day.date, 1) ? next : null,
      latitude: MASJID.latitude,
      longitude: MASJID.longitude,
      timeZone: MASJID.timeZone,
      duhaOffsetMinutes: settings.duhaOffsetMinutes,
      nightConvention: settings.nightConvention,
    });
    extras[day.date] = { duha: x.duha, lastThird: x.lastThird };
  });
  return { days, extras };
}
