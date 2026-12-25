import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import type { AuthState } from '../../auth';
import { FAKE_TIMER_OPTS, makeWrap } from '../day/screenTestUtil.testutil';
import AddEventScreen from './AddEventScreen';

/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));
/* eslint-enable @typescript-eslint/no-require-imports */
const mockAuth = {
  status: 'signedIn',
  user: { uid: 'm1', email: 'boss@example.com', emailVerified: true, name: 'Boss Example' },
} as AuthState;
const mockCall = jest.fn();
jest.mock('../../auth', () => ({
  useAuth: () => mockAuth,
  callFunction: (...args: unknown[]) => mockCall(...args),
  onSignedOut: () => () => undefined,
}));

const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const choose = (name: string | RegExp) => fireEvent.press(screen.getByRole('radio', { name }));

beforeEach(() => {
  jest.useFakeTimers(FAKE_TIMER_OPTS);
  jest.clearAllMocks();
});
afterEach(() => jest.useRealTimers());

async function fill() {
  await render(<AddEventScreen />, { wrapper: makeWrap() });
  await fireEvent.changeText(screen.getByLabelText('Name of the event'), 'Quran night');
  await choose('Main prayer hall');
  await press('Next month');
  await press(/January 8, 2027/);
  await press(/^Starts/);
  await choose('7:00 PM');
  await press(/^Ends/);
  await choose('8:30 PM');
}

it('says what is missing and sends nothing', async () => {
  await render(<AddEventScreen />, { wrapper: makeWrap() });
  await press('Add event');
  for (const text of ['Give it a name.', 'Choose a space.', 'Choose a day.']) {
    expect(screen.getByText(text)).toBeTruthy();
  }
  expect(mockCall).not.toHaveBeenCalled();
});

it('adds it and opens the booking', async () => {
  mockCall.mockResolvedValue({ request: { id: 'e1' }, events: [], sameDay: [] });
  await fill();
  await press('Add event');
  expect(mockCall).toHaveBeenCalledWith('serviceAdmin', {
    action: 'addEvent',
    event: {
      eventName: 'Quran night',
      details: '',
      space: 'mainHall',
      date: '2027-01-08',
      start: '19:00',
      end: '20:30',
      listPublicly: true,
    },
  });
  expect(router.replace).toHaveBeenCalledWith('/access/manage-services/e1');
});

it('explains a clash, and asks for a check by hand when the portal can\u2019t be read', async () => {
  const refuse = (reason: string) => Object.assign(new Error('x'), { details: { reason } });
  mockCall.mockRejectedValueOnce(refuse('space-taken'));
  await fill();
  await press('Add event');
  await screen.findByText('That space is already booked at that time.');
  mockCall.mockRejectedValueOnce(refuse('portal-unreadable'));
  await press('Add event');
  const checked = 'I checked the older portal and the space is free';
  await fireEvent(await screen.findByLabelText(checked), 'valueChange', true);
  mockCall.mockResolvedValue({ request: { id: 'e1' }, events: [], sameDay: [] });
  await press('Add event');
  expect(mockCall.mock.lastCall[1]).toMatchObject({ checkedByHand: true });
});
