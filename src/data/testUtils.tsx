import type { QueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import type { MonthScheduleDoc, SyncMetaDoc } from '../../shared/schema';
import { createAppPersister } from './persist';
import { createQueryClient } from './queryClient';
import { QueryProvider } from './QueryProvider';
import type { ScheduleSource } from './scheduleSource';

export function makeDay(date: string) {
  return {
    date,
    hijri: { day: 10, month: 7, monthName: 'Rajab', year: 1448 },
    athan: {
      fajr: '06:08',
      sunrise: '07:48',
      dhuhr: '12:20',
      asr: '14:30',
      maghrib: '16:57',
      isha: '18:19',
    },
    iqamah: { fajr: '06:30', dhuhr: '13:30', asr: '15:00', maghrib: '17:02', isha: '19:30' },
    jumuah: [{ label: 'Jumu\u2019ah', time: '13:30' }],
  };
}

export function makeMonth(month: string, dayNums: number[]): MonthScheduleDoc {
  return {
    month,
    timezone: 'America/Indiana/Indianapolis',
    days: dayNums.map((d) => makeDay(`${month}-${String(d).padStart(2, '0')}`)),
    hash: `h-${month}`,
    fetchedAt: '2026-12-20T05:00:00.000Z',
    schemaVersion: 1,
  };
}

export const SYNC_META: SyncMetaDoc = {
  lastSyncedAt: '2026-12-22T05:00:00.000Z',
  months: { '2026-12': { hash: 'h-2026-12' } },
  schemaVersion: 1,
};

export function fakeSource(months: Record<string, unknown>): jest.Mocked<ScheduleSource> {
  return {
    getMonth: jest.fn(async (m: string) => (months[m] ?? null) as MonthScheduleDoc | null),
    getSyncMeta: jest.fn(async () => SYNC_META),
  };
}

export function wrapper(source: ScheduleSource, client?: QueryClient) {
  const c = client ?? createQueryClient();
  const persister = createAppPersister();
  const W = ({ children }: { children: ReactNode }) => (
    <QueryProvider source={source} client={c} persister={persister}>
      {children}
    </QueryProvider>
  );
  return { W, client: c };
}
