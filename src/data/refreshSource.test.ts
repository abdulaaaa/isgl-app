import { onlineManager, QueryClient } from '@tanstack/react-query';
import { Platform } from 'react-native';

import { createKhateebRefresh, REFRESH_TIMEOUT_MS, refreshUrl } from './refreshSource';
import { monthKey } from './useMonthSchedule';

const mockDemo = { current: false };
jest.mock('./demoSource', () => ({ demoScheduleEnabled: () => mockDemo.current }));
jest.mock('@react-native-community/netinfo', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

const reply = (body: unknown, ok = true) =>
  jest.fn(async () => ({ ok, json: async () => body }) as Response);

function setup(fetchImpl: jest.Mock) {
  const client = new QueryClient();
  const invalidate = jest.spyOn(client, 'invalidateQueries');
  let now = 1_000_000;
  const run = createKhateebRefresh(client, { fetchImpl, now: () => now });
  return { run, invalidate, advance: (ms: number) => (now += ms) };
}

const os = Platform.OS;
afterEach(() => {
  Platform.OS = os;
  mockDemo.current = false;
  onlineManager.setOnline(true);
  jest.useRealTimers();
});

it('asks the hosted site from a phone and its own address on web', () => {
  Platform.OS = 'ios';
  expect(refreshUrl()).toBe('https://isgl-prayer.web.app/api/refresh.json');
  Platform.OS = 'web';
  expect(refreshUrl()).toBe('/api/refresh.json');
});

it('invalidates exactly the months the server says changed', async () => {
  const fetchImpl = reply({ ok: true, changedMonths: ['2026-12', '2027-01'] });
  const { run, invalidate } = setup(fetchImpl);
  await run();
  expect(invalidate.mock.calls.map((c) => c[0]?.queryKey)).toEqual([
    monthKey('2026-12'),
    monthKey('2027-01'),
  ]);
});

it('calls at most once per 60 s', async () => {
  const fetchImpl = reply({ ok: true, changedMonths: [] });
  const { run, advance } = setup(fetchImpl);
  await Promise.all([run(), run()]);
  advance(59_000);
  await run();
  expect(fetchImpl).toHaveBeenCalledTimes(1);
  advance(1_000);
  await run();
  expect(fetchImpl).toHaveBeenCalledTimes(2);
});

it.each([
  ['an HTTP error', reply({ ok: true, changedMonths: ['2026-12'] }, false)],
  ['ok: false', reply({ ok: false, changedMonths: ['2026-12'] })],
  ['a bad month', reply({ ok: true, changedMonths: ['December'] })],
  [
    'a network error',
    jest.fn(async () => {
      throw new Error('offline');
    }),
  ],
])('stays silent and changes nothing on %s', async (_name, fetchImpl) => {
  const { run, invalidate } = setup(fetchImpl as jest.Mock);
  await expect(run()).resolves.toBeUndefined();
  expect(invalidate).not.toHaveBeenCalled();
});

it('gives up on a request that hangs', async () => {
  jest.useFakeTimers();
  const fetchImpl = jest.fn(
    (_url: string, init: RequestInit) =>
      new Promise<Response>((_resolve, reject) =>
        init.signal!.addEventListener('abort', () => reject(new Error('aborted'))),
      ),
  );
  const { run } = setup(fetchImpl);
  const done = run();
  await jest.advanceTimersByTimeAsync(REFRESH_TIMEOUT_MS);
  await expect(done).resolves.toBeUndefined();
});

it('does nothing in demo mode', async () => {
  mockDemo.current = true;
  const fetchImpl = reply({ ok: true, changedMonths: [] });
  await setup(fetchImpl).run();
  expect(fetchImpl).not.toHaveBeenCalled();
});

it('does not use up its turn while offline', async () => {
  const fetchImpl = reply({ ok: true, changedMonths: [] });
  const { run } = setup(fetchImpl);
  onlineManager.setOnline(false);
  await run();
  expect(fetchImpl).not.toHaveBeenCalled();
  onlineManager.setOnline(true);
  await run();
  expect(fetchImpl).toHaveBeenCalledTimes(1);
});
