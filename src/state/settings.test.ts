import { getDefaults, migrateSettings, SETTINGS_VERSION } from './settings';

describe('migrateSettings', () => {
  it('keeps a version 1 user’s choices and adds the new options with their defaults', () => {
    const v1 = getDefaults() as Record<string, unknown> & ReturnType<typeof getDefaults>;
    const { calendarFeed: _c, ...withoutFeed } = v1;
    const { timeChanges: _t, ...oldNotifications } = v1.notifications;
    const persisted = {
      ...withoutFeed,
      appearance: 'dark',
      notifications: {
        ...oldNotifications,
        enabled: true,
        prayers: {
          ...oldNotifications.prayers,
          fajr: { athan: true, athanLeadMinutes: 15, iqamah: true, iqamahLeadMinutes: 30 },
        },
      },
    };
    const s = migrateSettings(persisted, 1);
    expect(SETTINGS_VERSION).toBe(2);
    expect(s.appearance).toBe('dark');
    expect(s.notifications.enabled).toBe(true);
    expect(s.notifications.prayers.fajr.iqamahLeadMinutes).toBe(30);
    expect(s.notifications.timeChanges).toBe(true);
    expect(s.calendarFeed).toEqual(getDefaults().calendarFeed);
  });

  it('keeps the Purdue colours, off for anyone who never turned them on', () => {
    const { purdue: _p, ...before } = getDefaults();
    expect(migrateSettings(before, 2).purdue).toBe(false);
    expect(migrateSettings({ ...before, purdue: true }, 2).purdue).toBe(true);
  });

  it('accepts the longer reminder leads', () => {
    const d = getDefaults();
    d.notifications.prayers.isha.iqamahLeadMinutes = 60;
    expect(migrateSettings(d, 2).notifications.prayers.isha.iqamahLeadMinutes).toBe(60);
  });

  it('falls back to defaults for unusable calendar options', () => {
    const bad = { ...getDefaults(), calendarFeed: { items: [], anchor: 'iqamah' } };
    expect(migrateSettings(bad, 2)).toEqual(getDefaults());
  });
});
