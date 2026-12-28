import { formatInTimeZone } from 'date-fns-tz';

import { appNow, demoTime } from './demoClock';

const local = (d: Date) =>
  formatInTimeZone(d, 'America/Indiana/Indianapolis', 'EEE yyyy-MM-dd HH:mm:ss');

describe('demoTime', () => {
  it('leaves December 2026 alone, to the last minute at the masjid', () => {
    for (const iso of [
      '2026-12-01T05:00:00.000Z',
      '2026-12-29T15:21:40.123Z',
      '2027-01-01T04:59:59.999Z',
    ]) {
      expect(demoTime(new Date(iso)).toISOString()).toBe(iso);
    }
  });

  it.each([
    ['2027-01-01T05:00:00.000Z', 'Fri 2026-12-04 00:00:00'],
    ['2027-07-15T17:30:05.000Z', 'Thu 2026-12-03 13:30:05'], // summer time
    ['2026-11-30T12:00:00.000Z', 'Mon 2026-12-28 07:00:00'],
  ])('moves %s to the same weekday and time of day in December', (iso, expected) => {
    expect(local(demoTime(new Date(iso)))).toBe(expected);
  });

  it('always leaves tomorrow inside the recorded month', () => {
    for (let i = 0; i < 400; i++) {
      const day = local(demoTime(new Date(Date.UTC(2027, 0, 2 + i, 12)))).slice(4, 14);
      expect(day >= '2026-12-01' && day <= '2026-12-28').toBe(true);
    }
  });
});

describe('appNow', () => {
  const saved = process.env.EXPO_PUBLIC_DEMO_SCHEDULE;
  beforeEach(() => jest.useFakeTimers({ now: new Date('2027-07-15T17:30:05.000Z') }));
  afterEach(() => {
    jest.useRealTimers();
    if (saved === undefined) delete process.env.EXPO_PUBLIC_DEMO_SCHEDULE;
    else process.env.EXPO_PUBLIC_DEMO_SCHEDULE = saved;
  });

  it('is the real time in the real app', () => {
    delete process.env.EXPO_PUBLIC_DEMO_SCHEDULE;
    expect(appNow().toISOString()).toBe('2027-07-15T17:30:05.000Z');
  });
  it('is in December 2026 in the demo', () => {
    process.env.EXPO_PUBLIC_DEMO_SCHEDULE = '1';
    expect(local(appNow())).toBe('Thu 2026-12-03 13:30:05');
  });
});
