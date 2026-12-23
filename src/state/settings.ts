import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { z } from 'zod';
import { zustandStorage } from './storage';

export const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type PrayerKey = (typeof PRAYERS)[number];

const lead = z.union([z.literal(0), z.literal(5), z.literal(10), z.literal(15), z.literal(30)]);
const jumuahLead = z.union([
  z.literal(0),
  z.literal(5),
  z.literal(10),
  z.literal(15),
  z.literal(30),
  z.literal(60),
]);

const prayerNotification = z.object({
  athan: z.boolean(),
  athanLeadMinutes: lead,
  iqamah: z.boolean(),
  iqamahLeadMinutes: lead,
});

export const settingsSchema = z.object({
  appearance: z.enum(['auto', 'light', 'dark']),
  hijriOffsetDays: z.number().int().min(-2).max(2),
  duhaOffsetMinutes: z.number().int().min(10).max(30),
  nightConvention: z.enum(['maghrib-fajr', 'sunset-sunrise']),
  notifications: z.object({
    enabled: z.boolean(),
    prayers: z.object({
      fajr: prayerNotification,
      dhuhr: prayerNotification,
      asr: prayerNotification,
      maghrib: prayerNotification,
      isha: prayerNotification,
    }),
    jumuah: z.object({
      enabled: z.boolean(),
      leadMinutes: jumuahLead,
      perCongregation: z.boolean(),
    }),
    extras: z.object({ sunrise: z.boolean(), duha: z.boolean(), lastThird: z.boolean() }),
    sound: z.enum(['default', 'silent']),
  }),
});

export type SettingsData = z.infer<typeof settingsSchema>;
export type PrayerNotification = z.infer<typeof prayerNotification>;

const defaultPrayer = (): PrayerNotification => ({
  athan: true,
  athanLeadMinutes: 0,
  iqamah: false,
  iqamahLeadMinutes: 10,
});

export const getDefaults = (): SettingsData => ({
  appearance: 'auto',
  hijriOffsetDays: 0,
  duhaOffsetMinutes: 20,
  nightConvention: 'maghrib-fajr',
  notifications: {
    enabled: false,
    prayers: {
      fajr: defaultPrayer(),
      dhuhr: defaultPrayer(),
      asr: defaultPrayer(),
      maghrib: defaultPrayer(),
      isha: defaultPrayer(),
    },
    jumuah: { enabled: true, leadMinutes: 60, perCongregation: false },
    extras: { sunrise: false, duha: false, lastThird: false },
    sound: 'default',
  },
});

export const defaults: SettingsData = getDefaults();

export interface SettingsActions {
  setAppearance: (v: SettingsData['appearance']) => void;
  setHijriOffset: (v: number) => void;
  setDuhaOffset: (v: number) => void;
  setNightConvention: (v: SettingsData['nightConvention']) => void;
  setNotificationsEnabled: (v: boolean) => void;
  updatePrayerNotification: (prayer: PrayerKey, partial: Partial<PrayerNotification>) => void;
  updateJumuah: (partial: Partial<SettingsData['notifications']['jumuah']>) => void;
  updateExtras: (partial: Partial<SettingsData['notifications']['extras']>) => void;
  setSound: (v: SettingsData['notifications']['sound']) => void;
  resetAll: () => void;
}

export type SettingsState = SettingsData & SettingsActions;

const clamp = (v: number, min: number, max: number) => {
  const n = Number.isFinite(v) ? Math.round(v) : min;
  return Math.min(max, Math.max(min, n));
};

export const SETTINGS_VERSION = 1;

/** Versioned migration. Anything unusable falls back to defaults; never throws. */
export function migrateSettings(persisted: unknown, version: number): SettingsData {
  try {
    let state: unknown = persisted;
    if (version === 0 && state && typeof state === 'object') {
      const old = state as { appearance?: unknown; notificationsEnabled?: unknown };
      const base = getDefaults();
      state = {
        ...base,
        appearance: old.appearance,
        notifications: {
          ...base.notifications,
          enabled: old.notificationsEnabled === true,
        },
      };
    }
    const parsed = settingsSchema.safeParse(state);
    return parsed.success ? parsed.data : getDefaults();
  } catch {
    return getDefaults();
  }
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      ...getDefaults(),
      setAppearance: (appearance) => set({ appearance }),
      setHijriOffset: (v) => set({ hijriOffsetDays: clamp(v, -2, 2) }),
      setDuhaOffset: (v) => set({ duhaOffsetMinutes: clamp(v, 10, 30) }),
      setNightConvention: (nightConvention) => set({ nightConvention }),
      setNotificationsEnabled: (enabled) =>
        set((s) => ({ notifications: { ...s.notifications, enabled } })),
      updatePrayerNotification: (prayer, partial) =>
        set((s) => ({
          notifications: {
            ...s.notifications,
            prayers: {
              ...s.notifications.prayers,
              [prayer]: { ...s.notifications.prayers[prayer], ...partial },
            },
          },
        })),
      updateJumuah: (partial) =>
        set((s) => ({
          notifications: {
            ...s.notifications,
            jumuah: { ...s.notifications.jumuah, ...partial },
          },
        })),
      updateExtras: (partial) =>
        set((s) => ({
          notifications: {
            ...s.notifications,
            extras: { ...s.notifications.extras, ...partial },
          },
        })),
      setSound: (sound) => set((s) => ({ notifications: { ...s.notifications, sound } })),
      resetAll: () => set(getDefaults()),
    }),
    {
      name: 'settings',
      version: SETTINGS_VERSION,
      storage: createJSONStorage(() => zustandStorage),
      partialize: (s): SettingsData => ({
        appearance: s.appearance,
        hijriOffsetDays: s.hijriOffsetDays,
        duhaOffsetMinutes: s.duhaOffsetMinutes,
        nightConvention: s.nightConvention,
        notifications: s.notifications,
      }),
      migrate: (persisted, version) => migrateSettings(persisted, version),
      merge: (persisted, current) => {
        const parsed = settingsSchema.safeParse(persisted);
        return { ...current, ...(parsed.success ? parsed.data : getDefaults()) };
      },
    },
  ),
);
