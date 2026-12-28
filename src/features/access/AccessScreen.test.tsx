import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AppState, Linking, type AppStateStatus } from 'react-native';

import type { AuthState } from '../../auth';
import { appStorage } from '../../state/storage';
import { FAKE_TIMER_OPTS, makeWrap, NOW } from '../day/screenTestUtil.testutil';
import { AccessScreen } from './AccessScreen';
import { homeReply, req, USER, visit } from './testUtils.testutil';

let mockAuth: AuthState;
let mockAvailability: 'ready' | 'use-web' | 'unavailable';
const mockCall = jest.fn();
const mockSignIn = jest.fn();
const mockSignOut = jest.fn();
const mockPreload = jest.fn();
const mockBlurs = new Set<() => void>();

/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('../../auth', () => ({
  useAuth: () => mockAuth,
  callFunction: (...args: unknown[]) => mockCall(...args),
  onSignedOut: () => () => undefined,
  preloadAuth: () => mockPreload(),
  signInWithGoogle: () => mockSignIn(),
  signOut: () => mockSignOut(),
  signInAvailability: () => mockAvailability,
}));
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => {
  const React = require('react');
  return {
    router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
    Link: ({ href, children }: { href: string; children: React.ReactElement }) =>
      React.cloneElement(children, { testID: `link:${href}` }),
    useFocusEffect: (effect: () => () => void) => {
      React.useEffect(() => {
        const blur = effect();
        mockBlurs.add(blur);
        return () => {
          mockBlurs.delete(blur);
          blur?.();
        };
      }, [effect]);
    },
  };
});
/* eslint-enable @typescript-eslint/no-require-imports */

const appStateListeners = new Set<(s: AppStateStatus) => void>();
const calls = (action: string) =>
  mockCall.mock.calls.filter(([, a]) => a.action === action).map(([, a]) => a);
const refused = (reason: string) => Object.assign(new Error('x'), { details: { reason } });

/** Answers `home` with the reply, and other actions with `others`. */
function serve(reply: unknown, others: Record<string, () => unknown> = {}) {
  mockCall.mockImplementation(async (_name: string, a: { action: string }) =>
    a.action === 'mine' ? { requests: [] } : a.action === 'home' ? reply : others[a.action]?.(),
  );
}

const show = () => render(<AccessScreen />, { wrapper: makeWrap() });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const noButton = (name: string | RegExp) => screen.queryByRole('button', { name });
const press = (name: string | RegExp) => fireEvent.press(button(name));

beforeEach(() => {
  appStorage.clearAll();
  jest.useFakeTimers(FAKE_TIMER_OPTS);
  jest.clearAllMocks();
  appStateListeners.clear();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, cb) => {
    appStateListeners.add(cb as (s: AppStateStatus) => void);
    return { remove: () => appStateListeners.delete(cb as (s: AppStateStatus) => void) } as never;
  });
  mockAuth = { status: 'signedIn', user: USER };
  mockAvailability = 'ready';
  mockCall.mockReset();
  mockSignIn.mockReset().mockResolvedValue('ok');
  mockSignOut.mockReset().mockResolvedValue(undefined);
  serve(homeReply());
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('before signing in', () => {
  it('shows a placeholder while sign-in loads', async () => {
    mockAuth = { status: 'loading' };
    await show();
    expect(screen.getByRole('header', { name: 'Services' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Loading')).toBeOnTheScreen();
  });

  it('offers Google sign-in, the visitor code page and the office', async () => {
    mockAuth = { status: 'signedOut' };
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
    await show();
    expect(mockPreload).toHaveBeenCalled();
    expect(screen.getByText(/Sign in to request a key fob or a space/)).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Sign in' })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Need help? Ask the office' })).toBeOnTheScreen();
    await press('Continue with Google');
    expect(mockSignIn).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('link', { name: 'Visitors: use an email code' }));
    expect(router.push).toHaveBeenCalledWith('/access/code');
    await fireEvent.press(screen.getByRole('link', { name: /^Call/ }));
    await fireEvent.press(screen.getByRole('link', { name: /^Email/ }));
    expect(open.mock.calls.map(([u]) => u)).toEqual([
      'tel:+17652332878',
      'mailto:admin@masjidisgl.org',
    ]);
    expect(mockCall).not.toHaveBeenCalled();
  });

  it.each([
    ['popup-blocked', /Your browser blocked the sign-in window/],
    ['network', /Check your connection/],
    ['unavailable', /Sign-in isn.t available right now/],
    ['unknown', /Sign-in didn.t work/],
  ])('explains a %s sign-in failure', async (code, text) => {
    mockAuth = { status: 'signedOut' };
    mockSignIn.mockRejectedValue(Object.assign(new Error(), { code }));
    await show();
    await press('Continue with Google');
    expect(await screen.findByText(text)).toBeOnTheScreen();
  });

  it('says nothing when sign-in is cancelled', async () => {
    mockAuth = { status: 'signedOut' };
    mockSignIn.mockResolvedValue('cancelled');
    await show();
    await press('Continue with Google');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(button('Continue with Google')).toBeEnabled();
  });

  it('opens one sign-in window for a double tap', async () => {
    mockAuth = { status: 'signedOut' };
    mockSignIn.mockReturnValue(new Promise(() => undefined));
    await show();
    await press('Continue with Google');
    await press('Continue with Google');
    expect(mockSignIn).toHaveBeenCalledTimes(1);
  });

  it.each(['use-web', 'unavailable'] as const)('sends %s devices to the web page', async (a) => {
    mockAuth = { status: 'signedOut' };
    mockAvailability = a;
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
    await show();
    expect(noButton('Continue with Google')).toBeNull();
    await fireEvent.press(screen.getByRole('link', { name: /isgl-prayer\.web\.app\/access/ }));
    expect(open).toHaveBeenCalledWith('https://isgl-prayer.web.app/access');
    // An emailed code needs nothing from the device.
    expect(screen.getByRole('link', { name: 'Visitors: use an email code' })).toBeEnabled();
  });
});

it('offers someone with an emailed code a visit, not a key fob', async () => {
  const user = { ...USER, uid: 'visitor-1', email: null, emailVerified: false, name: null };
  mockAuth = { status: 'signedIn', user };
  serve(homeReply([], { visitorEmail: 'musa@example.com' }));
  await show();
  expect(await screen.findByRole('button', { name: /visiting/ })).toBeOnTheScreen();
  expect(noButton('Request a key fob')).toBeNull();
  expect(screen.getByText('musa@example.com')).toBeOnTheScreen();
});

describe('loading the requests', () => {
  it('shows a placeholder, then an error that can be retried', async () => {
    let fail = () => {};
    const down = new Promise((_, reject) => {
      fail = () => reject(new Error('down'));
    });
    mockCall.mockReturnValue(down);
    await show();
    expect(screen.getByLabelText('Loading')).toBeOnTheScreen();
    fail();
    expect(await screen.findByText(/couldn.t load your requests/)).toBeOnTheScreen();
    expect(button('Sign out')).toBeOnTheScreen();
    serve(homeReply());
    await press('Try again');
    expect(await screen.findByRole('button', { name: 'Request a key fob' })).toBeOnTheScreen();
  });

  it('keeps old data when a re-read fails', async () => {
    let fail = false;
    mockCall.mockImplementation(async (_n: string, a: { action: string }) => {
      if (a.action === 'home' && fail) throw new Error('down');
      if (a.action === 'mine') return { requests: [] };
      return homeReply([req()]);
    });
    await show();
    await screen.findByText('Key fob request');
    fail = true;
    await press('Cancel request');
    await press('Cancel request');
    expect(await screen.findByText(/couldn.t load your requests/)).toBeOnTheScreen();
    expect(screen.getByText('Key fob request')).toBeOnTheScreen();
  });

  it('says when the device is offline', async () => {
    const { onlineManager } = jest.requireActual('@tanstack/react-query');
    mockCall.mockRejectedValue(new Error('down'));
    onlineManager.setOnline(false);
    try {
      await show();
      expect(await screen.findByText('You\u2019re offline')).toBeOnTheScreen();
    } finally {
      await act(async () => onlineManager.setOnline(true));
    }
  });
});

describe('a key fob', () => {
  const card = async (patch: Parameters<typeof req>[0], text: string | RegExp) => {
    serve(homeReply([req(patch)]));
    await show();
    await screen.findByText(text);
  };

  it('waiting for approval can be cancelled, not requested twice', async () => {
    await card({}, 'Key fob request');
    expect(screen.getByText(/A key fob manager will review it/)).toBeOnTheScreen();
    expect(noButton('Request a key fob')).toBeNull();
    expect(button('I\u2019m visiting')).toBeOnTheScreen();
    expect(button('Cancel request')).toBeOnTheScreen();
  });

  it('ready for pickup is confirmed once, even on a double tap', async () => {
    serve(homeReply([req({ status: 'ready' })]), {
      confirmPickup: () => new Promise(() => undefined),
    });
    await show();
    await screen.findByText('Your key fob is ready');
    expect(screen.getByText(/key fob locker outside the office/)).toBeOnTheScreen();
    await press('I\u2019ve picked it up');
    await press('I\u2019ve picked it up');
    expect(calls('confirmPickup')).toEqual([{ action: 'confirmPickup', requestId: 'r1' }]);
  });

  it('active shows the number, the end date and a replacement', async () => {
    const fob = { number: '0777', issuedAt: 0, expiresAt: '2027-01-04' };
    await card({ status: 'active', fob }, 'Your key fob');
    expect(screen.getByText('Fob number 0777')).toBeOnTheScreen();
    expect(screen.getByText('Ends Monday, Jan 4, 2027')).toBeOnTheScreen();
    expect(noButton('Cancel request')).toBeNull();
    await press('Request a replacement');
    expect(router.push).toHaveBeenCalledWith('/access/request?reason=lost');
  });

  it('asks before reporting a fob lost', async () => {
    serve(homeReply([req({ status: 'active' })]), { reportLost: () => ({}) });
    await show();
    await screen.findByText('Your key fob');
    await press('Report it lost');
    expect(screen.getByText(/keeps opening the door until a manager removes it/)).toBeOnTheScreen();
    await press('Keep it');
    expect(calls('reportLost')).toEqual([]);
    await press('Report it lost');
    await press('Report it lost');
    await waitFor(() =>
      expect(calls('reportLost')).toEqual([{ action: 'reportLost', requestId: 'r1' }]),
    );
  });

  it('asks before cancelling and shows a refusal in plain words', async () => {
    serve(homeReply([req()]), {
      cancelRequest: () => {
        throw refused('wrong-status');
      },
    });
    await show();
    await screen.findByText('Key fob request');
    await press('Cancel request');
    expect(screen.getByText('Cancel this request?')).toBeOnTheScreen();
    await press('Keep it');
    expect(calls('cancelRequest')).toEqual([]);
    await press('Cancel request');
    await press('Cancel request');
    expect(await screen.findByText(/This has changed since you opened it/)).toBeOnTheScreen();
    expect(calls('cancelRequest')).toEqual([{ action: 'cancelRequest', requestId: 'r1' }]);
  });

  it('says so while the number is being confirmed', async () => {
    await card({ status: 'active', numberMissing: true }, /office is confirming/);
    expect(screen.queryByText(/Fob number/)).toBeNull();
  });

  it('rejected gives the reason and a way to ask again', async () => {
    await card({ status: 'rejected', message: 'Please bring your ID' }, 'Please bring your ID');
    expect(noButton('Request a key fob')).toBeNull();
    await press('Ask again');
    expect(router.push).toHaveBeenCalledWith('/access/request');
  });

  it('lost offers a replacement and makes no promise about the door', async () => {
    await card({ status: 'lost' }, 'Reported lost');
    expect(screen.getByText('Ask for a new one when you need it.')).toBeOnTheScreen();
    expect(button('Request a replacement')).toBeOnTheScreen();
    expect(screen.queryByText(/switched off|turned off|deactivated|email.*sent/i)).toBeNull();
  });

  it('expired offers a new request', async () => {
    await card({ status: 'expired' }, 'Your key fob has expired');
    await press('Request a key fob');
    expect(router.push).toHaveBeenCalledWith('/access/request');
  });

  it('keeps finished requests under Earlier, five at a time', async () => {
    const old = [1, 2, 3, 4, 5, 6].map((n) =>
      req({ id: `o${n}`, status: n % 2 ? 'returned' : 'cancelled', createdAt: n }),
    );
    serve(homeReply(old));
    await show();
    await screen.findByRole('button', { name: 'Earlier' });
    expect(screen.queryByTestId('earlier-row')).toBeNull();
    await press('Earlier');
    expect(screen.getAllByTestId('earlier-row')).toHaveLength(5);
    await press('Show all');
    expect(screen.getAllByTestId('earlier-row')).toHaveLength(6);
  });
});

describe('a visit', () => {
  const serveVisit = (patch = {}, home = {}, others = {}) =>
    serve(homeReply([visit(patch)], home), others);
  const pinReply = (ms = 60_000) => ({ pin: '4821', validUntil: NOW.getTime() + ms });
  const showPin = async (
    others = { viewPin: () => pinReply() } as Record<string, () => unknown>,
  ) => {
    serveVisit({}, { canViewPinToday: 'v1' }, others);
    await show();
    await screen.findByText('Your visit');
    await press('Show today\u2019s door PIN');
  };

  it.each([
    [
      { status: 'pending' as const, visitStart: '2027-01-04', visitEnd: '2027-01-08' },
      /manager will review/,
    ],
    [{ status: 'pending' as const }, /manager needs to approve today/],
    [
      { visitStart: '2027-01-04', visitEnd: '2027-01-08' },
      /Come back here on Monday, Jan 4 for the door PIN/,
    ],
    [{ status: 'rejected' as const, message: 'The hall is closed' }, 'The hall is closed'],
    [{ status: 'expired' as const }, 'Your visit has ended'],
  ])('explains visit %#', async (patch, text) => {
    serveVisit(patch);
    await show();
    expect(await screen.findByText(text)).toBeOnTheScreen();
    expect(noButton('Show today\u2019s door PIN')).toBeNull();
  });

  it('writes the dates in words and allows cancelling an approved visit', async () => {
    serveVisit(
      { visitStart: '2027-01-04', visitEnd: '2027-01-08' },
      {},
      {
        cancelRequest: () => ({}),
      },
    );
    await show();
    expect(await screen.findByText('Monday, Jan 4 to Friday, Jan 8')).toBeOnTheScreen();
    expect(noButton('I\u2019m visiting')).toBeNull();
    await press('Cancel request');
    await press('Cancel request');
    await waitFor(() => expect(calls('cancelRequest')).toHaveLength(1));
  });

  it('shows the PIN, reads it digit by digit, and hides it', async () => {
    await showPin();
    expect(await screen.findByText('4821')).toBeOnTheScreen();
    expect(screen.getByLabelText(/Door PIN 4 8 2 1/)).toBeOnTheScreen();
    expect(screen.getByText('Valid until 11:31 AM')).toBeOnTheScreen();
    await press('Hide');
    expect(screen.queryByText('4821')).toBeNull();
    expect(JSON.stringify(jest.mocked(router.push).mock.calls)).not.toContain('4821');
  });

  it('writes a PIN that lasts until midnight as 11:59 PM', async () => {
    const midnight = Date.parse('2026-12-24T05:00:00Z');
    await showPin({ viewPin: () => ({ pin: '4821', validUntil: midnight }) });
    expect(await screen.findByText('Valid until 11:59 PM')).toBeOnTheScreen();
  });

  it('asks once for a double tap', async () => {
    await showPin({ viewPin: () => new Promise(() => undefined) });
    await press('Show today\u2019s door PIN');
    expect(calls('viewPin')).toEqual([{ action: 'viewPin', requestId: 'v1' }]);
  });

  it('clears the PIN when it stops being valid', async () => {
    await showPin({ viewPin: () => pinReply(300) });
    await screen.findByText('4821');
    await waitFor(() => expect(screen.queryByText('4821')).toBeNull());
  });

  it('clears the PIN when the screen loses focus', async () => {
    await showPin();
    await screen.findByText('4821');
    await act(async () => mockBlurs.forEach((blur) => blur()));
    expect(screen.queryByText('4821')).toBeNull();
  });

  it('clears the PIN when the app goes to the background', async () => {
    await showPin();
    await screen.findByText('4821');
    await act(async () => appStateListeners.forEach((cb) => cb('background')));
    expect(screen.queryByText('4821')).toBeNull();
  });

  it('drops a PIN that arrives after the screen was left', async () => {
    let answer: (v: unknown) => void = () => undefined;
    await showPin({ viewPin: () => new Promise((resolve) => (answer = resolve)) });
    await act(async () => appStateListeners.forEach((cb) => cb('background')));
    await act(async () => answer(pinReply()));
    expect(screen.queryByText('4821')).toBeNull();
    expect(button('Show today\u2019s door PIN')).toBeEnabled();
  });

  it('explains a refused PIN', async () => {
    await showPin({
      viewPin: () => {
        throw refused('no-pin-now');
      },
    });
    expect(await screen.findByText(/no door PIN right now/)).toBeOnTheScreen();
  });
});

describe('manager and account', () => {
  it('links managers to the manage screen, and nobody else', async () => {
    serve(homeReply([], { isManager: true, managerAreas: ['fobs'] }));
    await show();
    expect(await screen.findByTestId('link:/access/manage')).toBeOnTheScreen();
    expect(screen.getByText('Manage key fobs')).toBeOnTheScreen();
  });

  it('has no manage row for members, and can sign out', async () => {
    await show();
    await screen.findByRole('button', { name: 'Request a key fob' });
    expect(screen.queryByText('Manage key fobs')).toBeNull();
    expect(screen.getByText('amina@example.com')).toBeOnTheScreen();
    await press('I\u2019m visiting');
    expect(router.push).toHaveBeenCalledWith('/access/visit');
    await press('Sign out');
    expect(mockSignOut).toHaveBeenCalled();
  });

  it('deletes the account only after a confirmation, then signs out', async () => {
    serve(homeReply(), { deleteAccount: () => ({ deleted: true }) });
    await show();
    await screen.findByRole('button', { name: 'Request a key fob' });
    await press('Delete my account');
    expect(screen.getByText(/removes your sign-in and your details/)).toBeOnTheScreen();
    await press('Keep it');
    expect(calls('deleteAccount')).toEqual([]);
    await press('Delete my account');
    await press('Delete my account');
    await waitFor(() => expect(mockSignOut).toHaveBeenCalled());
    expect(calls('deleteAccount')).toEqual([{ action: 'deleteAccount', confirm: 'DELETE' }]);
  });

  it('says the account is gone if only the sign-out fails', async () => {
    serve(homeReply(), { deleteAccount: () => ({ deleted: true }) });
    mockSignOut.mockRejectedValue(new Error('x'));
    await show();
    await screen.findByRole('button', { name: 'Request a key fob' });
    await press('Delete my account');
    await press('Delete my account');
    expect(await screen.findByText(/Your account was deleted/)).toBeOnTheScreen();
  });

  it('stays signed in when the account cannot be deleted', async () => {
    serve(homeReply(), {
      deleteAccount: () => {
        throw refused('manager-account');
      },
    });
    await show();
    await screen.findByRole('button', { name: 'Request a key fob' });
    await press('Delete my account');
    await press('Delete my account');
    expect(await screen.findByText(/a manager.s account/)).toBeOnTheScreen();
    expect(mockSignOut).not.toHaveBeenCalled();
  });
});
