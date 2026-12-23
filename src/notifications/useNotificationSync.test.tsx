import { act, render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { fakeSource, makeMonth, wrapper } from '../data/testUtils';
import { getDefaults, useSettings } from '../state/settings';
import { appStorage } from '../state/storage';
import type { ReplanInput } from './replan';
import { REPLAN_DEBOUNCE_MS, useNotificationSync } from './useNotificationSync';

jest.mock('@react-native-community/netinfo', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

const NOW = new Date('2026-12-23T17:00:00Z');

function Probe(props: Parameters<typeof useNotificationSync>[0]) {
  useNotificationSync(props);
  return null;
}

async function setup(
  replan: jest.Mock<Promise<{ status: 'disabled' }>, [ReplanInput]>,
  register?: jest.Mock,
  months: Parameters<typeof fakeSource>[0] = { '2026-12': makeMonth('2026-12', [22, 23, 24]) },
) {
  const { W } = wrapper(fakeSource(months));
  const Wrap = ({ children }: { children: ReactNode }) => <W>{children}</W>;
  const now = () => NOW;
  await render(<Probe replan={replan} register={register} now={now} />, { wrapper: Wrap });
}

beforeEach(() => {
  appStorage.clearAll(); // no persisted schedule cache leaks between tests
  jest.useFakeTimers();
  useSettings.setState(getDefaults());
});
afterEach(() => jest.useRealTimers());

describe('useNotificationSync', () => {
  it('replans (debounced) on launch and again when settings change; never requests permission', async () => {
    const replan = jest.fn(async (_input: ReplanInput) => ({ status: 'disabled' as const }));
    await setup(replan);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(REPLAN_DEBOUNCE_MS + 50);
    });
    expect(replan).toHaveBeenCalled();
    replan.mockClear();
    await act(async () => {
      useSettings.getState().setNotificationsEnabled(true);
      await jest.advanceTimersByTimeAsync(REPLAN_DEBOUNCE_MS + 50);
    });
    expect(replan).toHaveBeenCalledTimes(1);
    expect(replan.mock.calls[0]![0].settings.enabled).toBe(true);
  });

  it('registers the background top-up only once notifications are enabled', async () => {
    const replan = jest.fn(async (_input: ReplanInput) => ({ status: 'disabled' as const }));
    const register = jest.fn(async () => {});
    await setup(replan, register);
    expect(register).not.toHaveBeenCalled();
    await act(async () => {
      useSettings.getState().setNotificationsEnabled(true);
      await jest.advanceTimersByTimeAsync(10);
    });
    expect(register).toHaveBeenCalledTimes(1);
  });

  it('keeps existing reminders while no schedule data is available', async () => {
    useSettings.getState().setNotificationsEnabled(true);
    const replan = jest.fn(async (_input: ReplanInput) => ({ status: 'disabled' as const }));
    await setup(replan, undefined, {});
    await act(async () => {
      await jest.advanceTimersByTimeAsync(REPLAN_DEBOUNCE_MS * 3);
    });
    expect(replan).not.toHaveBeenCalled();
  });

  it('still cancels reminders when notifications are off, even without data', async () => {
    const replan = jest.fn(async (_input: ReplanInput) => ({ status: 'disabled' as const }));
    await setup(replan, undefined, {});
    await act(async () => {
      await jest.advanceTimersByTimeAsync(REPLAN_DEBOUNCE_MS * 3);
    });
    expect(replan).toHaveBeenCalled();
    expect(replan.mock.calls[0]![0].settings.enabled).toBe(false);
  });
});
