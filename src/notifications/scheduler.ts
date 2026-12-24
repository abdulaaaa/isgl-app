// Adapter between the pure plan and expo-notifications (SDK 58). The API is injectable for tests.
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import type { PlannedNotification } from './planner';

export const CHANNEL_SOUND = 'prayer';
export const CHANNEL_SILENT = 'prayer-silent';
/** Marks requests created by this planner; anything else in the OS queue is left alone. */
export const PLANNER_OWNER = 'isgl-prayer-planner';

export interface ScheduledRequest {
  /** Our stable planned id. */
  identifier: string;
  content: {
    title: string;
    body: string;
    sound: boolean;
    data: { owner?: string; plannedId?: string; sig: string };
  };
  trigger: { date: Date; channelId: string };
}

export interface NotificationsApi {
  getAllScheduled(): Promise<ScheduledRequest[]>;
  cancel(identifier: string): Promise<void>;
  schedule(request: ScheduledRequest): Promise<void>;
  ensureChannels(): Promise<void>;
  /** Show a notification now (not part of the plan, so applyPlan never cancels it). */
  present?(content: { title: string; body: string; sound: boolean }): Promise<void>;
}

let channelsReady = false;

export const defaultNotificationsApi: NotificationsApi = {
  async getAllScheduled() {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    return all.map((r) => {
      const data = (r.content.data ?? {}) as { owner?: string; plannedId?: string; sig?: string };
      return {
        identifier: r.identifier,
        content: {
          title: r.content.title ?? '',
          body: r.content.body ?? '',
          sound: !!r.content.sound,
          data: { owner: data.owner, plannedId: data.plannedId, sig: data.sig ?? '' },
        },
        trigger: { date: new Date(0), channelId: '' },
      };
    });
  },
  cancel: (identifier) => Notifications.cancelScheduledNotificationAsync(identifier),
  async schedule(req) {
    await Notifications.scheduleNotificationAsync({
      identifier: req.identifier,
      content: {
        title: req.content.title,
        body: req.content.body,
        sound: req.content.sound ? 'default' : false,
        data: req.content.data,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: req.trigger.date,
        channelId: req.trigger.channelId,
      },
    });
  },
  async present(c) {
    await Notifications.scheduleNotificationAsync({
      content: { title: c.title, body: c.body, sound: c.sound ? 'default' : false },
      trigger: { channelId: c.sound ? CHANNEL_SOUND : CHANNEL_SILENT },
    });
  },
  async ensureChannels() {
    if (channelsReady || Platform.OS !== 'android') return;
    await Notifications.setNotificationChannelAsync(CHANNEL_SOUND, {
      name: 'Prayer reminders',
      importance: AndroidImportance.HIGH,
      sound: 'default',
    });
    await Notifications.setNotificationChannelAsync(CHANNEL_SILENT, {
      name: 'Prayer reminders (silent)',
      importance: AndroidImportance.DEFAULT,
      sound: null,
    });
    channelsReady = true;
  },
};

const signature = (p: PlannedNotification) =>
  `${p.fireAt.getTime()}|${p.title}|${p.body}|${p.sound ? 1 : 0}`;

function toRequest(p: PlannedNotification): ScheduledRequest {
  return {
    identifier: p.id,
    content: {
      title: p.title,
      body: p.body,
      sound: p.sound,
      data: { owner: PLANNER_OWNER, plannedId: p.id, sig: signature(p) },
    },
    trigger: { date: p.fireAt, channelId: p.sound ? CHANNEL_SOUND : CHANNEL_SILENT },
  };
}

/** Make the OS queue match `plan`: cancel stale/changed ids, schedule new/changed ones only. */
export async function applyPlan(
  plan: PlannedNotification[],
  api: NotificationsApi = defaultNotificationsApi,
): Promise<void> {
  await api.ensureChannels();
  const ours = (await api.getAllScheduled()).filter((r) => r.content.data.owner === PLANNER_OWNER);
  const current = new Map(ours.map((r) => [r.identifier, r]));
  const wanted = new Map(plan.map((p) => [p.id, p]));

  for (const id of current.keys()) {
    if (!wanted.has(id)) await api.cancel(id);
  }
  for (const p of plan) {
    const existing = current.get(p.id);
    if (existing && existing.content.data.sig === signature(p)) continue;
    if (existing) await api.cancel(p.id);
    await api.schedule(toRequest(p));
  }
}
