import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import type { MyServiceRequest } from '../../../shared/serviceReplies';
import type { ServiceKind } from '../../../shared/services';
import type { AuthState } from '../../auth';
import { appStorage } from '../../state/storage';
import { FAKE_TIMER_OPTS, makeWrap } from '../day/screenTestUtil.testutil';
import { moneyText } from './CaseFields';
import { MyServices } from './MyServices';
import { ServiceRows } from './rows';
import { ServiceScreen } from './ServiceScreen';
import { homeReply, USER } from './testUtils.testutil';

let mockAuth: AuthState;
const mockCall = jest.fn();

/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('../../auth', () => ({
  useAuth: () => mockAuth,
  callFunction: (...args: unknown[]) => mockCall(...args),
  onSignedOut: () => () => undefined,
  preloadAuth: () => undefined,
  signInAvailability: () => 'ready',
}));
jest.mock('../../ui/photo', () => ({
  preloadPhotoTools: async () => undefined,
  pickPhoto: async () => 'file:///photo.jpg',
  preparePhoto: async () => 'cGhvdG8=',
  forgetPhoto: () => undefined,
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
  const React = require('react');
  return {
    router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
    Link: ({ href, children }: { href: string; children: React.ReactElement }) =>
      React.cloneElement(children, { testID: `link:${href}` }),
    useFocusEffect: () => undefined,
  };
});
/* eslint-enable @typescript-eslint/no-require-imports */

let mine: MyServiceRequest[];
let answer: () => unknown;
const forms = () =>
  mockCall.mock.calls.filter(([, a]) => a.action === 'submit').map(([, a]) => a.form);

beforeEach(() => {
  appStorage.clearAll();
  jest.useFakeTimers(FAKE_TIMER_OPTS);
  jest.clearAllMocks();
  mockAuth = { status: 'signedIn', user: USER };
  mine = [];
  answer = () => ({ tracked: true });
  mockCall.mockImplementation(async (name: string, a: { action: string }) => {
    if (name === 'fobMember') return homeReply();
    return a.action === 'mine' ? { requests: mine } : answer();
  });
});
afterEach(() => jest.useRealTimers());

const open = async (kind: ServiceKind) => {
  await render(<ServiceScreen kind={kind} />, { wrapper: makeWrap() });
};
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const choose = (name: string) => fireEvent.press(screen.getByRole('radio', { name }));
const type = (label: string, text: string) =>
  fireEvent.changeText(screen.getByLabelText(label), text);
const sent = () => screen.findByText(/^Sent\./);

describe('a Nikah request', () => {
  it('can be sent signed out, with times that follow each other', async () => {
    mockAuth = { status: 'signedOut' };
    await open('nikah');
    await choose('The bride');
    await type('Groom\u2019s full name', 'Zayd Example');
    await type('Bride\u2019s full name', 'Amina Example');
    await press(/^Which day\?/);
    await press('Next month');
    await press(/January 8, 2027/);
    // The month closes, and the field says what was chosen.
    expect(screen.queryByRole('button', { name: 'Next month' })).toBeNull();
    expect(screen.getByRole('button', { name: /^Which day\?, Friday, Jan 8, 2027/ })).toBeTruthy();
    await press(/^Starts/);
    await choose('2:00 PM');
    await press(/^Ends/);
    expect(screen.queryByRole('radio', { name: '2:00 PM' })).toBeNull();
    await choose('3:00 PM');
    await choose('We need the Imam\u2019s guidance');
    await choose('No');
    await type('Your name', 'Amina Example');
    await type('Email', 'amina@example.com');
    await type('Phone', '765-555-0101');
    await press('Send');
    await sent();
    expect(forms()).toEqual([
      {
        kind: 'nikah',
        name: 'Amina Example',
        email: 'amina@example.com',
        phone: '765-555-0101',
        details: '',
        answers: {
          relation: 'bride',
          groom: 'Zayd Example',
          bride: 'Amina Example',
          date: '2027-01-08',
          start: '14:00',
          end: '15:00',
          wali: 'guidance',
          basement: 'no',
        },
      },
    ]);
  });

  it('says what is missing beside each question', async () => {
    mockAuth = { status: 'signedOut' };
    await open('nikah');
    await press('Send');
    expect(await screen.findAllByText('Choose one.')).toHaveLength(3);
    expect(screen.getAllByText('Write an answer.')).toHaveLength(2);
    expect(screen.getByText('Choose a day.')).toBeTruthy();
    expect(screen.getByText('Enter your name.')).toBeTruthy();
    expect(screen.getByText(/Enter an email address/)).toBeTruthy();
    expect(screen.getByText(/Enter a phone number/)).toBeTruthy();
    expect(forms()).toEqual([]);
  });
});

it('lets a family send a Janazah request with only a phone number', async () => {
  mockAuth = { status: 'signedOut' };
  await open('janazah');
  expect(screen.getByRole('link', { name: /Call the office/ })).toBeTruthy();
  await type('How are you related to them?', 'Son');
  await type('Name of the person who passed away', 'Example Person');
  for (const yes of screen.getAllByRole('radio', { name: 'Yes' })) await fireEvent.press(yes);
  await type('Your name', 'Zayd Example');
  await type('Phone', '765-555-0101');
  await press('Send');
  await screen.findByText('Sent');
  expect(forms()[0].answers).toEqual({
    relation: 'Son',
    deceased: 'Example Person',
    kafan: 'yes',
    imam: 'yes',
  });
});

describe('a reimbursement', () => {
  it('asks people to sign in first', async () => {
    mockAuth = { status: 'signedOut' };
    await open('reimbursement');
    expect(screen.getByText(/Sign in to send this/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
  });

  it('takes a past day and an amount as people type it', async () => {
    await open('reimbursement');
    await screen.findByLabelText('Your role or committee');
    await type('Your role or committee', 'Events');
    await press(/^When did you pay\?/);
    await press('Previous month');
    await press(/November 20, 2026/);
    await type('Amount in dollars', '$1,240.5');
    await choose('Food');
    await type('What was it for?', 'Dates and water');
    await press('Send');
    await sent();
    expect(forms()[0].answers).toEqual({
      committee: 'Events',
      date: '2026-11-20',
      amount: '1240.50',
      category: 'food',
    });
  });

  it.each([
    ['12', '12'],
    ['$12.', '12'],
    ['12.5', '12.50'],
    ['twelve', 'twelve'],
  ])('reads %s as %s', (typed, kept) => expect(moneyText(typed)).toBe(kept));
});

it('keeps an approved request in front, with its dates', async () => {
  mine = [
    {
      id: 'c1',
      kind: 'housing',
      status: 'approved',
      name: 'Amina Example',
      email: 'amina@example.com',
      phone: '',
      details: '',
      message: 'Room is ready',
      answers: { gender: 'female', date: '2026-12-30', until: '2027-01-02', tenant: 'no' },
      hasPhoto: false,
      createdAt: 1,
      updatedAt: 1,
    },
  ];
  await render(<MyServices quiet={false} />, { wrapper: makeWrap() });
  expect(await screen.findByText('Housing request')).toBeTruthy();
  expect(screen.getByText('Wednesday, Dec 30 to Saturday, Jan 2, 2027')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Finished requests' })).toBeNull();
});

it.each([
  ['nikah', 'How to arrange a Nikah'],
  ['janazah', 'What happens next, burial site and costs'],
] as const)('links the %s form to ISGL\u2019s own page about it', async (kind, label) => {
  const site = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
  await open(kind);
  await fireEvent.press(await screen.findByLabelText(label));
  expect(site).toHaveBeenCalledWith(`https://www.masjidisgl.org/services/${kind}`);
});

it('links Welfare to ISGL\u2019s own page about it', async () => {
  const site = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
  await render(<ServiceRows />, { wrapper: makeWrap() });
  await fireEvent.press(await screen.findByLabelText('Ceremonies and support'));
  await fireEvent.press(await screen.findByLabelText('Welfare'));
  expect(site).toHaveBeenCalledWith('https://www.masjidisgl.org/services/welfare');
});
