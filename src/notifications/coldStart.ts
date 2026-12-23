// Data sources for the background top-up that work in a FRESH JS runtime: when the OS wakes
// the app for a background task, nothing the UI set up in memory exists. Everything here is
// read straight from MMKV and validated exactly as the app does on restore. Missing or bad
// data yields no days / notifications-off, so a cold start can never invent reminders.
import type { PersistedClient } from '@tanstack/react-query-persist-client';

import { MonthScheduleDocSchema, type MonthScheduleDoc } from '../../shared/schema';
import { MASJID } from '../config/masjid';
import { PERSIST_BUSTER, PERSIST_KEY, validatePersistedClient } from '../data/persist';
import { computeExtraTimes } from '../domain/extraTimes';
import { addLocalDays, localDateOf, resolveDay } from '../domain/time';
import type { ResolvedDay } from '../domain/types';
import { getDefaults, migrateSettings, type SettingsData } from '../state/settings';
import { appStorage } from '../state/storage';
import type { TopUpDeps } from './backgroundTask';
import type { ExtrasByDate } from './planner';

type Storage = Pick<typeof appStorage, 'getString'>;

export function readCachedMonths(storage: Storage = appStorage): MonthScheduleDoc[] {
  try {
    const raw = storage.getString(PERSIST_KEY);
    if (!raw) return [];
    const client = JSON.parse(raw) as PersistedClient;
    if (client.buster !== PERSIST_BUSTER) return [];
    return validatePersistedClient(client)
      .clientState.queries.filter((q) => q.queryKey[0] === 'schedule' && q.state.data)
      .map((q) => MonthScheduleDocSchema.parse(q.state.data))
      .sort((a, b) => a.month.localeCompare(b.month));
  } catch {
    return [];
  }
}

export function readPersistedSettings(storage: Storage = appStorage): SettingsData {
  try {
    const raw = storage.getString('settings');
    if (!raw) return getDefaults();
    const { state, version } = JSON.parse(raw) as { state: unknown; version: number };
    return migrateSettings(state, version);
  } catch {
    return getDefaults();
  }
}

export function coldStartDeps(
  now: () => Date = () => new Date(),
  storage: Storage = appStorage,
): TopUpDeps {
  return {
    async getDays() {
      const settings = readPersistedSettings(storage);
      const from = addLocalDays(localDateOf(now(), MASJID.timeZone), -1);
      const days: ResolvedDay[] = readCachedMonths(storage)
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
    },
    async getSettings() {
      return readPersistedSettings(storage).notifications;
    },
  };
}
