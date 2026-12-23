import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { useNow } from './useNow';

describe('useNow', () => {
  let handler: ((s: string) => void) | undefined;
  const remove = jest.fn();

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-25T12:00:00.400Z'));
    handler = undefined;
    remove.mockClear();
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, h: never) => {
      handler = h;
      return { remove };
    }) as never);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('ticks aligned to whole seconds', async () => {
    const { result } = await renderHook(() => useNow());
    await act(async () => {
      jest.advanceTimersByTime(600);
    });
    expect(result.current.toISOString()).toBe('2026-12-25T12:00:01.000Z');
    await act(async () => {
      jest.advanceTimersByTime(2000);
    });
    expect(result.current.toISOString()).toBe('2026-12-25T12:00:03.000Z');
  });

  it('recomputes immediately when the app becomes active', async () => {
    const { result } = await renderHook(() => useNow());
    await act(async () => handler?.('background'));
    jest.setSystemTime(new Date('2026-12-25T12:10:00.000Z'));
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    expect(result.current.toISOString()).toBe('2026-12-25T12:00:00.400Z');
    await act(async () => handler?.('active'));
    expect(result.current.getTime()).toBeGreaterThanOrEqual(
      new Date('2026-12-25T12:10:00.000Z').getTime(),
    );
  });

  it('clears timers and listener on unmount', async () => {
    const { unmount } = await renderHook(() => useNow());
    const clear = jest.spyOn(globalThis, 'clearTimeout');
    await unmount();
    expect(remove).toHaveBeenCalled();
    expect(clear).toHaveBeenCalled();
  });
});
