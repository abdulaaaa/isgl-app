import { appStorage } from '../src/state/storage';
import { defaults, migrateSettings, useSettings } from '../src/state/settings';

jest.mock('react-native-mmkv', () => {
  const stores = new Map<string, Map<string, string>>();
  return {
    createMMKV: ({ id }: { id: string }) => {
      const data = stores.get(id) ?? new Map<string, string>();
      stores.set(id, data);
      return {
        getString: (k: string) => data.get(k),
        set: (k: string, v: string) => void data.set(k, v),
        remove: (k: string) => data.delete(k),
        clearAll: () => data.clear(),
      };
    },
  };
});

const KEY = 'settings';
const s = () => useSettings.getState();

beforeEach(() => {
  appStorage.clearAll();
  s().resetAll();
});

describe('defaults', () => {
  it('has automatic appearance and notifications off', () => {
    expect(s().appearance).toBe('auto');
    expect(s().notifications.enabled).toBe(false);
    expect(s().hijriOffsetDays).toBe(0);
    expect(s().duhaOffsetMinutes).toBe(20);
    expect(s().nightConvention).toBe('maghrib-fajr');
    expect(s().notifications.prayers.fajr).toEqual({
      athan: true,
      athanLeadMinutes: 0,
      iqamah: false,
      iqamahLeadMinutes: 10,
    });
    expect(s().notifications.jumuah).toEqual({
      enabled: true,
      leadMinutes: 60,
      perCongregation: false,
    });
    expect(s().notifications.extras).toEqual({ sunrise: false, duha: false, lastThird: false });
    expect(s().notifications.sound).toBe('default');
    expect(defaults.appearance).toBe('auto');
  });
});

describe('actions', () => {
  it('sets appearance, night convention, sound, enabled', () => {
    s().setAppearance('dark');
    s().setNightConvention('sunset-sunrise');
    s().setSound('silent');
    s().setNotificationsEnabled(true);
    expect(s().appearance).toBe('dark');
    expect(s().nightConvention).toBe('sunset-sunrise');
    expect(s().notifications.sound).toBe('silent');
    expect(s().notifications.enabled).toBe(true);
  });

  it('clamps hijri offset', () => {
    s().setHijriOffset(5);
    expect(s().hijriOffsetDays).toBe(2);
    s().setHijriOffset(-9);
    expect(s().hijriOffsetDays).toBe(-2);
    s().setHijriOffset(1);
    expect(s().hijriOffsetDays).toBe(1);
  });

  it('clamps duha offset', () => {
    s().setDuhaOffset(1);
    expect(s().duhaOffsetMinutes).toBe(10);
    s().setDuhaOffset(99);
    expect(s().duhaOffsetMinutes).toBe(30);
    s().setDuhaOffset(15);
    expect(s().duhaOffsetMinutes).toBe(15);
  });

  it('updates a prayer, jumuah and extras partially', () => {
    s().updatePrayerNotification('asr', { iqamah: true, iqamahLeadMinutes: 5 });
    expect(s().notifications.prayers.asr).toEqual({
      athan: true,
      athanLeadMinutes: 0,
      iqamah: true,
      iqamahLeadMinutes: 5,
    });
    expect(s().notifications.prayers.fajr.iqamah).toBe(false);
    s().updateJumuah({ perCongregation: true });
    expect(s().notifications.jumuah).toEqual({
      enabled: true,
      leadMinutes: 60,
      perCongregation: true,
    });
    s().updateExtras({ duha: true });
    expect(s().notifications.extras).toEqual({ sunrise: false, duha: true, lastThird: false });
  });

  it('resetAll restores defaults', () => {
    s().setAppearance('light');
    s().setHijriOffset(2);
    s().resetAll();
    expect(s().appearance).toBe('auto');
    expect(s().hijriOffsetDays).toBe(0);
  });
});

describe('persistence', () => {
  it('writes to MMKV and rehydrates', async () => {
    s().setAppearance('dark');
    s().setHijriOffset(-1);
    s().updateExtras({ sunrise: true });
    const raw = appStorage.getString(KEY);
    expect(raw).toBeDefined();
    expect(JSON.parse(raw as string).version).toBe(1);

    useSettings.setState({ ...defaults });
    appStorage.set(KEY, raw as string); // simulate a fresh app launch reading old storage
    expect(s().appearance).toBe('auto');
    await useSettings.persist.rehydrate();
    expect(s().appearance).toBe('dark');
    expect(s().hijriOffsetDays).toBe(-1);
    expect(s().notifications.extras.sunrise).toBe(true);
  });

  it('falls back to defaults on corrupt JSON', async () => {
    appStorage.set(KEY, '{not json');
    await useSettings.persist.rehydrate();
    expect(s().appearance).toBe('auto');
    expect(s().notifications.enabled).toBe(false);
  });

  it('falls back to defaults on schema-invalid state', async () => {
    appStorage.set(
      KEY,
      JSON.stringify({ state: { appearance: 'purple', hijriOffsetDays: 99 }, version: 1 }),
    );
    await useSettings.persist.rehydrate();
    expect(s().appearance).toBe('auto');
    expect(s().hijriOffsetDays).toBe(0);
  });
});

describe('migrations', () => {
  it('maps v0 to v1', () => {
    const out = migrateSettings({ appearance: 'dark', notificationsEnabled: true }, 0);
    expect(out.appearance).toBe('dark');
    expect(out.notifications.enabled).toBe(true);
    expect(out.duhaOffsetMinutes).toBe(20);
  });

  it('v0 with bad values falls back to defaults', () => {
    expect(migrateSettings({ appearance: 'nope' }, 0)).toEqual(defaults);
    expect(migrateSettings(null, 0)).toEqual(defaults);
  });

  it('rehydrating a v0 blob migrates it', async () => {
    appStorage.set(
      KEY,
      JSON.stringify({ state: { appearance: 'light', notificationsEnabled: true }, version: 0 }),
    );
    await useSettings.persist.rehydrate();
    expect(s().appearance).toBe('light');
    expect(s().notifications.enabled).toBe(true);
  });
});
