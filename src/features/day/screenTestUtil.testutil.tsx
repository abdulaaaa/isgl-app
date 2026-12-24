// Test helper shared by the Day and Jumu'ah screen tests. Not shipped code.
import type { ReactNode } from 'react';

import type { MonthScheduleDoc } from '../../../shared/schema';
import { fakeSource, wrapper } from '../../data/testUtils';
import { decDays } from '../../notifications/fixtures.testutil';
import { ThemeProvider } from '../../ui/theme';
import { formatTime } from '../today/viewModel';

export const NOW = new Date('2026-12-23T16:30:00Z');

const hhmm = (d: Date | null) => {
  if (!d) return null;
  const m = /^(\d+):(\d+) (AM|PM)$/.exec(formatTime(d))!;
  const h = (Number(m[1]) % 12) + (m[3] === 'PM' ? 12 : 0);
  return `${String(h).padStart(2, '0')}:${m[2]}`;
};

export function decMonth(): MonthScheduleDoc {
  return {
    month: '2026-12',
    timezone: 'America/Indiana/Indianapolis',
    days: decDays.map((d) => ({
      date: d.date,
      hijri: null,
      athan: {
        fajr: hhmm(d.athan.fajr),
        sunrise: hhmm(d.athan.sunrise),
        dhuhr: hhmm(d.athan.dhuhr),
        asr: hhmm(d.athan.asr),
        maghrib: hhmm(d.athan.maghrib),
        isha: hhmm(d.athan.isha),
      },
      iqamah: {
        fajr: hhmm(d.iqamah.fajr),
        dhuhr: hhmm(d.iqamah.dhuhr),
        asr: hhmm(d.iqamah.asr),
        maghrib: hhmm(d.iqamah.maghrib),
        isha: hhmm(d.iqamah.isha),
      },
      jumuah: d.jumuah.map((j, i) => ({
        label: j.label,
        time: hhmm(j.at)!,
        // Only the 1st congregation has a name in the fixture; the 2nd shows Unknown.
        khateeb: i === 0 ? 'Br. Example' : null,
      })),
    })),
    hash: 'h-2026-12',
    fetchedAt: '2026-12-22T05:00:00.000Z',
    schemaVersion: 1,
  };
}

export function makeWrap(source = fakeSource({ '2026-12': decMonth() })) {
  const { W } = wrapper(source);
  const Wrap = ({ children }: { children: ReactNode }) => (
    <W>
      <ThemeProvider appearance="light" skyPhase="midday">
        {children}
      </ThemeProvider>
    </W>
  );
  return Wrap;
}

export const FAKE_TIMER_OPTS: Parameters<typeof jest.useFakeTimers>[0] = {
  now: NOW,
  doNotFake: [
    'setTimeout',
    'clearTimeout',
    'setInterval',
    'clearInterval',
    'setImmediate',
    'clearImmediate',
    'nextTick',
    'queueMicrotask',
    'requestAnimationFrame',
    'cancelAnimationFrame',
    'requestIdleCallback',
    'cancelIdleCallback',
    'performance',
    'hrtime',
  ],
};
