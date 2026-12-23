import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { getSkyState, type SkyState } from '../domain/sky';
import { useSkyState } from './useSkyState';

jest.mock('../data/useDaySchedule', () => ({
  useDaySchedule: () => ({ status: 'loading', day: null, nextDay: null }),
}));
jest.mock('../domain/sky', () => ({ getSkyState: jest.fn() }));

const T0 = new Date('2026-12-23T16:30:00Z');
const stateWith = (nextPhaseChangeAt: Date | null) =>
  ({ phase: 'midday', nextPhaseChangeAt }) as unknown as SkyState;

describe('useSkyState', () => {
  let handler: ((s: string) => void) | undefined;
  const mocked = getSkyState as jest.Mock;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(T0);
    handler = undefined;
    mocked.mockReset();
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, h: never) => {
      handler = h;
      return { remove: jest.fn() };
    }) as never);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('does not recompute every second, but at the next phase change', async () => {
    mocked.mockImplementation(({ now }: { now: Date }) =>
      stateWith(new Date(now.getTime() + 3 * 60_000)),
    );
    await renderHook(() => useSkyState());
    const afterMount = mocked.mock.calls.length;
    expect(afterMount).toBeGreaterThan(0);
    expect(afterMount).toBeLessThanOrEqual(3);

    await act(async () => {
      jest.advanceTimersByTime(2 * 60_000);
    });
    expect(mocked.mock.calls.length).toBe(afterMount);

    await act(async () => {
      jest.advanceTimersByTime(61_000);
    });
    expect(mocked.mock.calls.length).toBeGreaterThan(afterMount);
    expect(mocked.mock.calls.length).toBeLessThanOrEqual(afterMount + 2);
  });

  it('falls back to a five-minute refresh when no change is predicted', async () => {
    mocked.mockImplementation(() => stateWith(null));
    await renderHook(() => useSkyState());
    const afterMount = mocked.mock.calls.length;
    await act(async () => {
      jest.advanceTimersByTime(4 * 60_000);
    });
    expect(mocked.mock.calls.length).toBe(afterMount);
    await act(async () => {
      jest.advanceTimersByTime(61_000);
    });
    expect(mocked.mock.calls.length).toBeGreaterThan(afterMount);
  });

  it('recomputes when the app becomes active', async () => {
    mocked.mockImplementation(() => stateWith(null));
    await renderHook(() => useSkyState());
    const before = mocked.mock.calls.length;
    await act(async () => handler?.('active'));
    expect(mocked.mock.calls.length).toBeGreaterThan(before);
  });
});
