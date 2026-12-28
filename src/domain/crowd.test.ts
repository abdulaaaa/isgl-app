import { buildTimeline } from './countdown';
import { crowdAt } from './crowd';
import type { ResolvedDay } from './types';

const at = (date: string, time: string) => new Date(`${date}T${time}:00-05:00`);
const day = (date: string, friday = false): ResolvedDay => ({
  date,
  weekday: friday ? 5 : 3,
  isFriday: friday,
  hijri: null,
  athan: {
    fajr: at(date, '06:45'),
    sunrise: at(date, '08:08'),
    dhuhr: at(date, '12:47'),
    asr: at(date, '15:08'),
    maghrib: at(date, '17:27'),
    isha: at(date, '18:47'),
  },
  iqamah: {
    fajr: at(date, '07:15'),
    dhuhr: at(date, '13:30'),
    asr: at(date, '15:30'),
    maghrib: at(date, '17:37'),
    isha: at(date, '19:30'),
  },
  jumuah: friday ? [{ label: "1st Jumu'ah", at: at(date, '12:30'), khateeb: null }] : [],
});

const D = '2026-12-23';
const timeline = buildTimeline([day('2026-12-22'), day(D), day('2026-12-24')]);

describe('crowdAt', () => {
  it.each([
    ['02:30', 'night'],
    ['06:29', 'night'],
    ['06:30', 'few'],
    ['07:30', 'few'],
    ['10:00', 'day'],
    ['13:00', 'some'],
    ['14:30', 'day'],
    ['15:30', 'some'],
    ['17:12', 'full'],
    ['18:35', 'full'], // between Maghrib and Isha people stay
    ['20:09', 'full'],
    ['20:10', 'night'],
    ['23:59', 'night'],
  ])('at %s it is %s', (time, crowd) => {
    expect(crowdAt(at(D, time), timeline)).toBe(crowd);
  });

  it("is full for Jumu'ah, even while it is only Dhuhr by the clock", () => {
    const friday = buildTimeline([day('2026-12-25', true)]);
    expect(crowdAt(at('2026-12-25', '12:20'), friday)).toBe('full');
    expect(crowdAt(at('2026-12-25', '13:00'), friday)).toBe('full');
    expect(crowdAt(at('2026-12-25', '10:00'), friday)).toBe('day');
  });

  it('copes with missing times', () => {
    expect(crowdAt(at(D, '12:00'), [])).toBe('some');
    const noIqamah = day(D);
    noIqamah.iqamah.asr = null;
    expect(crowdAt(at(D, '16:00'), buildTimeline([noIqamah]))).toBe('some');
    expect(crowdAt(at(D, '16:10'), buildTimeline([noIqamah]))).toBe('day');
  });
});
