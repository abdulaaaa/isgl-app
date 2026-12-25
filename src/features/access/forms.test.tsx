import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Platform, TextInput } from 'react-native';

import type { AuthState } from '../../auth';
import { appStorage } from '../../state/storage';
import { FAKE_TIMER_OPTS, makeWrap } from '../day/screenTestUtil.testutil';
import { RequestScreen } from './RequestScreen';
import { homeReply, USER } from './testUtils.testutil';
import { VisitScreen } from './VisitScreen';

let mockAuth: AuthState;
const mockCall = jest.fn();

/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('../../auth', () => ({
  useAuth: () => mockAuth,
  callFunction: (...args: unknown[]) => mockCall(...args),
  onSignedOut: () => () => undefined,
}));
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('../../hooks/useWeather', () => ({ useWeather: () => null }));
jest.mock('expo-router', () => {
  const { Text } = require('react-native');
  return {
    router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
    Redirect: ({ href }: { href: string }) => <Text>{`redirect:${href}`}</Text>,
  };
});
/* eslint-enable @typescript-eslint/no-require-imports */

const sent = (action: string) =>
  mockCall.mock.calls.filter(([, a]) => a.action === action).map(([, a]) => a);

function serve(reply: unknown = homeReply(), other: () => unknown = () => ({})) {
  mockCall.mockImplementation(async (_n: string, a: { action: string }) =>
    a.action === 'home' ? reply : other(),
  );
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const press = (name: string | RegExp) => fireEvent.press(button(name));
const type = (label: string, text: string) =>
  fireEvent.changeText(screen.getByLabelText(label), text);
const day = (words: string) => screen.getByRole('button', { name: new RegExp(`^${words}`) });
const wrap = () => ({ wrapper: makeWrap() });

afterEach(() => jest.restoreAllMocks());
beforeEach(() => {
  appStorage.clearAll();
  jest.useFakeTimers(FAKE_TIMER_OPTS);
  jest.clearAllMocks();
  mockAuth = { status: 'signedIn', user: USER };
  mockCall.mockReset();
  serve();
});
afterEach(() => jest.useRealTimers());

describe.each([
  ['request', () => <RequestScreen reason="new" />],
  ['visit', () => <VisitScreen />],
] as const)('the %s form', (_name, element) => {
  it('sends a signed-out person to Access', async () => {
    mockAuth = { status: 'signedOut' };
    await render(element(), wrap());
    expect(screen.getByText('redirect:/access')).toBeOnTheScreen();
  });

  it('sends the person to Access when their details cannot be loaded', async () => {
    mockCall.mockRejectedValue(new Error('down'));
    await render(element(), wrap());
    expect(await screen.findByText('redirect:/access')).toBeOnTheScreen();
  });

  it('is prefilled and has a Back control', async () => {
    await render(element(), wrap());
    expect((await screen.findByLabelText('Name')).props.value).toBe('Amina Example');
    expect(screen.getByLabelText('Phone').props.value).toBe('765 555 0100');
    expect(button('Back')).toBeOnTheScreen();
  });
});

describe('requesting a key fob', () => {
  const open = async (reason: 'new' | 'lost' = 'new') => {
    await render(<RequestScreen reason={reason} />, wrap());
    await screen.findByLabelText('Name');
  };

  const choose = (gender: 'Male' | 'Female') =>
    fireEvent.press(screen.getByRole('radio', { name: gender }));

  it('asks for a gender, choosing none itself', async () => {
    await open();
    for (const name of ['Male', 'Female'])
      expect(screen.getByRole('radio', { name })).not.toBeChecked();
    await press('Send request');
    expect(screen.getByText('Choose male or female.')).toBeOnTheScreen();
    expect(sent('requestFob')).toEqual([]);
    await choose('Male');
    expect(screen.getByRole('radio', { name: 'Male' })).toBeChecked();
    expect(screen.queryByText('Choose male or female.')).toBeNull();
    await press('Send request');
    await waitFor(() => expect(sent('requestFob')).toHaveLength(1));
    expect(sent('requestFob')[0].gender).toBe('male');
  });

  it('starts from the gender given last time', async () => {
    const reply = homeReply();
    serve({ ...reply, profile: { ...reply.profile, gender: 'female' } });
    await open();
    expect(screen.getByRole('radio', { name: 'Female' })).toBeChecked();
  });

  it('sends once on a double tap and goes back', async () => {
    await open();
    await choose('Female');
    await type('Note (optional)', 'For Fajr');
    await press('Send request');
    await press('Send request');
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
    expect(sent('requestFob')).toEqual([
      {
        action: 'requestFob',
        name: 'Amina Example',
        phone: '765 555 0100',
        gender: 'female',
        reason: 'new',
        note: 'For Fajr',
      },
    ]);
  });

  it('does not send when return closes the keyboard on a phone', async () => {
    await open();
    await fireEvent(screen.getByLabelText('Name'), 'submitEditing');
    expect(sent('requestFob')).toHaveLength(0);
  });

  it('warns that a replacement reports the old fob lost, and Enter sends on the web', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await open('lost');
    expect(screen.getByText(/sending this reports it as lost/)).toBeOnTheScreen();
    await choose('Female');
    await fireEvent(screen.getByLabelText('Phone'), 'submitEditing');
    await waitFor(() => expect(sent('requestFob')).toHaveLength(1));
    expect(sent('requestFob')[0].reason).toBe('lost');
  });

  it('marks bad fields and focuses the first', async () => {
    const focus = jest.spyOn(TextInput.prototype, 'focus');
    await open();
    await type('Name', ' ');
    await type('Phone', '12');
    await press('Send request');
    expect(screen.getByText('Enter your name.')).toBeOnTheScreen();
    expect(screen.getByText(/at least 7 digits/)).toBeOnTheScreen();
    expect(sent('requestFob')).toEqual([]);
    expect(focus.mock.instances).toHaveLength(1);
    focus.mockRestore();
  });

  it('counts the note only near the limit', async () => {
    await open();
    await type('Note (optional)', 'x'.repeat(100));
    expect(screen.queryByText(/of 500/)).toBeNull();
    await type('Note (optional)', 'x'.repeat(450));
    expect(screen.getByText('450 of 500 characters')).toBeOnTheScreen();
  });

  it('shows why the server refused and lets the person try again', async () => {
    serve(homeReply(), () => {
      throw Object.assign(new Error(), { details: { reason: 'already-open' } });
    });
    await open();
    await choose('Male');
    await press('Send request');
    expect(await screen.findByText(/already have a request/)).toBeOnTheScreen();
    expect(router.back).not.toHaveBeenCalled();
    expect(button('Send request')).toBeEnabled();
  });
});

describe('visiting', () => {
  const open = async () => {
    await render(<VisitScreen />, wrap());
    await screen.findByLabelText('Name');
  };
  const otherDates = () => fireEvent.press(screen.getByRole('tab', { name: 'Other dates' }));
  const fill = () => type('What is your visit for?', 'Friday prayer');

  it('sends today on the masjid calendar with the party size', async () => {
    await open();
    expect(screen.getByText('You can usually see the door PIN right away.')).toBeOnTheScreen();
    await fill();
    await press('Increase Number of people');
    await press('Send');
    await press('Send');
    await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
    expect(sent('requestVisit')).toEqual([
      {
        action: 'requestVisit',
        name: 'Amina Example',
        phone: '765 555 0100',
        visitStart: '2026-12-23',
        visitEnd: '2026-12-23',
        partySize: 2,
        purpose: 'Friday prayer',
      },
    ]);
  });

  it('keeps the party between 1 and 20', async () => {
    await open();
    expect(button('Decrease Number of people')).toBeDisabled();
    for (let i = 0; i < 25; i++) await press('Increase Number of people');
    expect(screen.getByText('20')).toBeOnTheScreen();
    expect(button('Increase Number of people')).toBeDisabled();
  });

  it('asks for dates and a purpose', async () => {
    await open();
    await otherDates();
    await press('Send');
    expect(screen.getByText('Choose your dates.')).toBeOnTheScreen();
    expect(screen.getByText('Say what your visit is for.')).toBeOnTheScreen();
    expect(sent('requestVisit')).toEqual([]);
  });

  it('picks a range on the calendar and writes it in words', async () => {
    await open();
    await otherDates();
    expect(screen.getByText('A manager approves longer or later visits.')).toBeOnTheScreen();
    expect(day('Tuesday, December 22, 2026')).toBeDisabled();
    expect(button('Previous month')).toBeDisabled();
    await press('Next month');
    await fireEvent.press(day('Monday, January 4, 2027'));
    expect(screen.getByText(/Monday, Jan 4\. Tap the day you leave/)).toBeOnTheScreen();
    await fireEvent.press(day('Friday, January 8, 2027'));
    expect(screen.getByText('Monday, Jan 4 to Friday, Jan 8 (5 days)')).toBeOnTheScreen();
    expect(day('Monday, January 4, 2027')).toBeSelected();
    expect(day('Wednesday, January 6, 2027')).toBeSelected();
    await fill();
    await press('Send');
    await waitFor(() =>
      expect(sent('requestVisit')[0]).toMatchObject({
        visitStart: '2027-01-04',
        visitEnd: '2027-01-08',
      }),
    );
  });

  it('limits a visit to 30 days and a start to 60 days ahead', async () => {
    await open();
    await otherDates();
    await press('Next month');
    await fireEvent.press(day('Monday, January 4, 2027'));
    await press('Next month');
    expect(day('Tuesday, February 2, 2027')).toBeEnabled();
    expect(day('Wednesday, February 3, 2027')).toBeDisabled();
    await fireEvent.press(day('Tuesday, February 2, 2027'));
    expect(day('Sunday, February 21, 2027')).toBeEnabled();
    expect(day('Monday, February 22, 2027')).toBeDisabled();
  });

  it('shows why the server refused', async () => {
    serve(homeReply(), () => {
      throw Object.assign(new Error(), { details: { reason: 'blocked' } });
    });
    await open();
    await fill();
    await press('Send');
    expect(await screen.findByText(/Visitor access isn.t available/)).toBeOnTheScreen();
  });
});
