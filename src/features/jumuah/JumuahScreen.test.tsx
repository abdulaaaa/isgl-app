import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Linking } from 'react-native';

import { fakeSource } from '../../data/testUtils';
import { appStorage } from '../../state/storage';
import { decMonth, FAKE_TIMER_OPTS, makeWrap } from '../day/screenTestUtil.testutil';
import JumuahScreen from './JumuahScreen';

/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);
/* eslint-enable @typescript-eslint/no-require-imports */
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-symbols', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: MockView } = require('react-native');
  return { SymbolView: (props: object) => <MockView testID="symbol" {...props} /> };
});
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
}));

beforeEach(() => {
  appStorage.clearAll();
  jest.useFakeTimers(FAKE_TIMER_OPTS);
});
afterEach(() => jest.useRealTimers());

describe('JumuahScreen', () => {
  it('shows the upcoming Friday with both congregations', async () => {
    await render(<JumuahScreen />, { wrapper: makeWrap() });
    expect(await screen.findByRole('header', { name: 'Friday 25 December' })).toBeTruthy();
    expect(
      await screen.findByLabelText("1st Jumu'ah at 12:45 PM, khateeb Br. Example"),
    ).toBeTruthy();
    expect(screen.getByLabelText("2nd Jumu'ah at 1:30 PM, khateeb Unknown")).toBeTruthy();
    expect(screen.getByText('Khateeb: Br. Example')).toBeTruthy();
    expect(screen.getByText('Khateeb: Unknown')).toBeTruthy();
    expect(screen.getByText(/1022 1st Street/)).toBeTruthy();
    expect(screen.queryByText(/khutbah|topic/i)).toBeNull();
    expect(screen.queryByText(/Next congregation in/)).toBeNull();
  });

  it('shows the topic under both congregations when there is one', async () => {
    const month = decMonth();
    for (const d of month.days) for (const j of d.jumuah) j.topic = 'Example topic';
    await render(<JumuahScreen />, { wrapper: makeWrap(fakeSource({ '2026-12': month })) });
    expect(await screen.findAllByText('Topic: Example topic')).toHaveLength(2);
    expect(
      screen.getByLabelText("2nd Jumu'ah at 1:30 PM, khateeb Unknown, topic Example topic"),
    ).toBeTruthy();
  });

  it('has a Directions link that opens maps for the masjid address', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
    await render(<JumuahScreen />, { wrapper: makeWrap() });
    const link = await screen.findByRole('link', { name: 'Directions to ISGL' });
    fireEvent.press(link);
    expect(open).toHaveBeenCalledWith(
      expect.stringContaining('google.com/maps/search/?api=1&query=1022%201st%20Street'),
    );
    open.mockRestore();
  });

  it('is honest when the Friday is unpublished', async () => {
    jest.setSystemTime(new Date('2027-02-08T17:00:00Z'));
    await render(<JumuahScreen />, { wrapper: makeWrap(fakeSource({})) });
    expect(await screen.findByText(/hasn.t published times for this Friday yet/)).toBeTruthy();
  });

  it('has its own Back control (the app hides the default header)', async () => {
    await render(<JumuahScreen />, { wrapper: makeWrap() });
    await screen.findByRole('header', { name: 'Friday 25 December' });
    expect(screen.getByRole('header', { name: 'Jumu\u2019ah' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(router.back).toHaveBeenCalled();
  });
});
