import { render, screen } from '@testing-library/react-native';

import { fakeSource } from '../../data/testUtils';
import { appStorage } from '../../state/storage';
import { FAKE_TIMER_OPTS, makeWrap } from '../day/screenTestUtil.testutil';
import JumuahScreen from './JumuahScreen';

/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);
/* eslint-enable @typescript-eslint/no-require-imports */
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

beforeEach(() => {
  appStorage.clearAll();
  jest.useFakeTimers(FAKE_TIMER_OPTS);
});
afterEach(() => jest.useRealTimers());

describe('JumuahScreen', () => {
  it('shows the upcoming Friday with both congregations', async () => {
    await render(<JumuahScreen />, { wrapper: makeWrap() });
    expect(await screen.findByRole('header', { name: 'Friday 25 December' })).toBeTruthy();
    expect(await screen.findByLabelText("1st Jumu'ah at 12:45 PM")).toBeTruthy();
    expect(screen.getByLabelText("2nd Jumu'ah at 1:30 PM")).toBeTruthy();
    expect(screen.getByText(/1022 1st Street/)).toBeTruthy();
    expect(screen.queryByText(/khutbah/i)).toBeNull();
    expect(screen.queryByText(/Next congregation in/)).toBeNull();
  });

  it('is honest when the Friday is unpublished', async () => {
    jest.setSystemTime(new Date('2027-02-08T17:00:00Z'));
    await render(<JumuahScreen />, { wrapper: makeWrap(fakeSource({})) });
    expect(await screen.findByText(/hasn.t published times for this Friday yet/)).toBeTruthy();
  });
});
