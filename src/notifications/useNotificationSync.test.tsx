import { act, render } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { fakeSource, makeMonth, wrapper } from '../data/testUtils';
import { getDefaults, useSettings } from '../state/settings';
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
) {
  const { W } = wrapper(fakeSource({ '2026-12': makeMonth('2026-12', [22, 23, 24]) }));
  const Wrap = ({ children }: { children: ReactNode }) => <W>{children}</W>;
  const now = () => NOW;
  await render(<Probe replan={replan} register={register} now={now} />, { wrapper: Wrap });
}

beforeEach(() => {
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
});
