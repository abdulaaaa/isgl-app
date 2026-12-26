import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import type { AuthState } from '../../auth';
import { FAKE_TIMER_OPTS, makeWrap } from '../day/screenTestUtil.testutil';
import { CodeScreen } from './CodeScreen';
import { USER } from './testUtils.testutil';

let mockAuth: AuthState;
const mockCall = jest.fn();
const mockToken = jest.fn();
let mockCanGoBack = true;

/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('../../auth', () => ({
  useAuth: () => mockAuth,
  callFunction: (...args: unknown[]) => mockCall(...args),
  signInWithToken: (token: string) => mockToken(token),
}));
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => {
  const { Text } = require('react-native');
  return {
    router: {
      push: jest.fn(),
      back: jest.fn(),
      replace: jest.fn(),
      canGoBack: () => mockCanGoBack,
    },
    Redirect: ({ href }: { href: string }) => <Text>{`to ${href}`}</Text>,
  };
});
/* eslint-enable @typescript-eslint/no-require-imports */

const refused = (reason: string) => Object.assign(new Error('x'), { details: { reason } });
const show = () => render(<CodeScreen />, { wrapper: makeWrap() });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const press = (name: string | RegExp) => fireEvent.press(button(name));
const type = (label: string, text: string) =>
  fireEvent.changeText(screen.getByLabelText(label), text);
const toCode = async () => {
  await show();
  await type('Email', ' Musa@Example.com ');
  await press('Email me a code');
};

beforeEach(() => {
  jest.useFakeTimers(FAKE_TIMER_OPTS);
  jest.clearAllMocks();
  mockCanGoBack = true;
  mockAuth = { status: 'signedOut' };
  mockToken.mockReset().mockResolvedValue(undefined);
  mockCall
    .mockReset()
    .mockImplementation(async (_: string, a: { action: string }) =>
      a.action === 'send' ? { id: 'id1' } : { token: 'token1' },
    );
});
afterEach(() => jest.useRealTimers());

it('emails a code, then signs in with it', async () => {
  await toCode();
  expect(mockCall).toHaveBeenCalledWith('visitorCode', {
    action: 'send',
    email: 'musa@example.com',
  });
  expect(screen.getByRole('header', { name: 'Check your email' })).toBeOnTheScreen();
  expect(screen.getByText(/musa@example.com/)).toBeOnTheScreen();
  await type('6-digit code', '123 456');
  await press('Sign in');
  expect(mockCall).toHaveBeenLastCalledWith('visitorCode', {
    action: 'check',
    id: 'id1',
    email: 'musa@example.com',
    code: '123456',
  });
  expect(mockToken).toHaveBeenCalledWith('token1');
});

it('sends nothing for something that is not an address or a whole code', async () => {
  await show();
  await type('Email', 'musa');
  await press('Email me a code');
  expect(screen.getByText(/Enter an email address/)).toBeOnTheScreen();
  expect(mockCall).not.toHaveBeenCalled();
  await type('Email', 'musa@example.com');
  await press('Email me a code');
  await type('6-digit code', '123');
  await press('Sign in');
  expect(screen.getByText('Enter the 6 digits from the email.')).toBeOnTheScreen();
  expect(mockCall).toHaveBeenCalledTimes(1);
});

it.each([
  ['too-many', /Too many codes/],
  ['not-sent', /couldn.t send the email/],
  ['', /Check your connection/],
])('explains why no code was sent (%s)', async (reason, text) => {
  mockCall.mockRejectedValue(refused(reason));
  await toCode();
  expect(screen.getByText(text)).toBeOnTheScreen();
  expect(button('Email me a code')).toBeEnabled();
});

it('lets them try again after a wrong code', async () => {
  await toCode();
  mockCall.mockRejectedValueOnce(refused('bad-code'));
  await type('6-digit code', '000000');
  await press('Sign in');
  expect(screen.getByText(/isn.t right/)).toBeOnTheScreen();
  expect(mockToken).not.toHaveBeenCalled();
  expect(button('Sign in')).toBeEnabled();
});

it('sends a new code after a minute, and uses the new one', async () => {
  await toCode();
  expect(button(/^Send a new code in/)).toBeDisabled();
  // The countdown's own timer is real here; only the clock is moved.
  jest.setSystemTime(Date.now() + 60_000);
  const again = await screen.findByRole('button', { name: 'Send a new code' }, { timeout: 3000 });
  mockCall.mockResolvedValueOnce({ id: 'id2' });
  await fireEvent.press(again);
  expect(button(/^Send a new code in/)).toBeDisabled();
  await type('6-digit code', '654321');
  await press('Sign in');
  expect(mockCall.mock.lastCall![1]).toMatchObject({ action: 'check', id: 'id2' });
});

it('goes back to the address to change it', async () => {
  await toCode();
  await press('Use a different email');
  expect(screen.getByLabelText('Email').props.value).toBe('musa@example.com');
});

it('leaves once signed in: back, or to Services when there is nothing to go back to', async () => {
  mockAuth = { status: 'signedIn', user: USER };
  const { unmount } = await show();
  expect(router.back).toHaveBeenCalledTimes(1);
  await unmount();
  mockCanGoBack = false;
  await show();
  expect(screen.getByText('to /access')).toBeOnTheScreen();
  expect(router.back).toHaveBeenCalledTimes(1);
});
