// Rolling top-up: replan on launch/foreground (callers use runTopUp) and, best effort, from a
// background task whose timing the OS controls.
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';

import type { ResolvedDay } from '../domain/types';
import type { SettingsData } from '../state/settings';
import { planNotifications, type ExtrasByDate } from './planner';
import { applyPlan, defaultNotificationsApi, type NotificationsApi } from './scheduler';
import { coldStartDeps } from './coldStart';

export const TOPUP_TASK_NAME = 'isgl-notification-topup';
/** expo-background-task `minimumInterval` is in minutes. */
export const TOPUP_INTERVAL_MINUTES = 12 * 60;

export interface TopUpDeps {
  getDays: () => Promise<{ days: ResolvedDay[]; extras: ExtrasByDate }>;
  getSettings: () => Promise<SettingsData['notifications']>;
}

/** Replan from cached data and bring the OS queue in line. Safe to call often. */
export async function runTopUp(
  deps: TopUpDeps,
  now: Date,
  api: NotificationsApi = defaultNotificationsApi,
): Promise<void> {
  const [{ days, extras }, settings] = await Promise.all([deps.getDays(), deps.getSettings()]);
  await applyPlan(planNotifications({ now, days, extras, settings }), api);
}

let deps: TopUpDeps | null = null;

// Defined at module scope so the OS can run it in a fresh runtime. This module must be
// imported from the app entry (root layout) so the definition exists at cold start.
TaskManager.defineTask(TOPUP_TASK_NAME, async () => {
  try {
    // In a cold background runtime `deps` is unset: read straight from storage.
    await runTopUp(deps ?? coldStartDeps(), new Date());
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

/** Provide data sources for the task and register it with the OS (idempotent). */
export async function registerTopUp(d: TopUpDeps): Promise<void> {
  deps = d;
  if (await TaskManager.isTaskRegisteredAsync(TOPUP_TASK_NAME)) return;
  await BackgroundTask.registerTaskAsync(TOPUP_TASK_NAME, {
    minimumInterval: TOPUP_INTERVAL_MINUTES,
  });
}
