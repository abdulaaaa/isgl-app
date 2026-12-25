import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import type { AuthState } from '../../auth';
import { FAKE_TIMER_OPTS, makeWrap } from '../day/screenTestUtil.testutil';
import BookingsScreen from './BookingsScreen';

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

beforeEach(() => {
  jest.useFakeTimers(FAKE_TIMER_OPTS);
  jest.clearAllMocks();
});
afterEach(() => jest.useRealTimers());

const booking = {
  source: 'app',
  requestId: 'r1',
  waiting: true,
  space: 'kitchen',
  place: 'Kitchen',
  title: 'Community iftar',
  date: '2027-01-08',
  start: '18:00',
  end: '20:00',
};
const older = {
  ...booking,
  source: 'portal',
  requestId: null,
  waiting: false,
  title: 'Class',
  start: '20:00',
  end: '21:00',
};

it('marks the days with bookings, lists one day and opens a request', async () => {
  mockCall.mockImplementation(async (_: string, { month }: { month: string }) => ({
    bookings: month === '2027-01' ? [booking, older] : [],
    portalChecked: true,
  }));
  await render(<BookingsScreen />, { wrapper: makeWrap() });
  await screen.findByText('Nothing booked.');
  await fireEvent.press(screen.getByRole('button', { name: 'Next month' }));
  await screen.findByText('2 bookings this month. Tap a day.');
  await fireEvent.press(screen.getByRole('button', { name: /January 8, 2027.*2 bookings/ }));
  expect(screen.getByText('Older portal')).toBeTruthy();
  await fireEvent.press(
    screen.getByRole('button', { name: /^Community iftar.*Waiting for approval$/ }),
  );
  expect(router.push).toHaveBeenCalledWith('/access/manage-services/r1');
});

it('says when the older portal could not be read', async () => {
  mockCall.mockResolvedValue({ bookings: [], portalChecked: false });
  await render(<BookingsScreen />, { wrapper: makeWrap() });
  expect(await screen.findByText(/older portal\u2019s bookings could not be read/)).toBeTruthy();
});
