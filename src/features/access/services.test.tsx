import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';

import type { MyServiceRequest } from '../../../shared/serviceReplies';
import type { ServiceKind } from '../../../shared/services';
import type { AuthState } from '../../auth';
import { appStorage } from '../../state/storage';
import { FAKE_TIMER_OPTS, makeWrap } from '../day/screenTestUtil.testutil';
import { AccessScreen } from './AccessScreen';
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
const refused = (reason: string) => Object.assign(new Error('x'), { details: { reason } });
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

describe('a maintenance report', () => {
  it('can be sent signed out, with a photo', async () => {
    mockAuth = { status: 'signedOut' };
    await open('maintenance');
    await type('Where is it?', 'Kitchen');
    await type('What\u2019s wrong?', 'The tap drips');
    await type('Your name', 'Zayd Example');
    await choose('Plumbing');
    await press(/^Choose a photo/);
    expect(await screen.findByLabelText('Chosen photo')).toBeOnTheScreen();
    await press('Send');
    await sent();
    expect(forms()).toEqual([
      {
        kind: 'maintenance',
        name: 'Zayd Example',
        email: '',
        location: 'Kitchen',
        details: 'The tap drips',
        category: 'plumbing',
        urgency: 'normal',
        photo: 'cGhvdG8=',
      },
    ]);
    await press('Done');
    expect(router.back).toHaveBeenCalled();
  });

  it('says to call when someone could get hurt', async () => {
    await open('maintenance');
    await screen.findByLabelText('Where is it?');
    expect(screen.queryByRole('link', { name: /Call the office/ })).toBeNull();
    await choose('Safety concern');
    expect(screen.getByRole('link', { name: /Call the office/ })).toBeOnTheScreen();
  });

  it('says what is missing and sends nothing', async () => {
    mockAuth = { status: 'signedOut' };
    await open('maintenance');
    await type('Email (optional)', 'not an address');
    await press('Send');
    for (const text of ['Say where it is.', 'Write a few words here.', 'Enter your name.']) {
      expect(await screen.findByText(text)).toBeOnTheScreen();
    }
    expect(screen.getByText(/Enter an email address/)).toBeOnTheScreen();
    expect(forms()).toEqual([]);
  });

  it('keeps what was typed when it is refused, and can be sent again', async () => {
    answer = () => {
      throw refused('too-many');
    };
    await open('maintenance');
    await type((await screen.findByLabelText('Where is it?')).props.accessibilityLabel, 'Hall');
    await type('What\u2019s wrong?', 'Broken light');
    await press('Send');
    expect(await screen.findByText(/That\u2019s a lot of requests/)).toBeOnTheScreen();
    expect(screen.getByDisplayValue('Broken light')).toBeOnTheScreen();
    expect(screen.getByRole('link', { name: /Call the office/ })).toBeOnTheScreen();
    answer = () => ({ tracked: true });
    await press('Send');
    await sent();
  });

  it('says to leave the photo out when there have been enough for the day', async () => {
    answer = () => {
      throw refused('photo-limit');
    };
    await open('maintenance');
    await screen.findByLabelText('Where is it?');
    await type('Where is it?', 'Hall');
    await type('What\u2019s wrong?', 'Broken light');
    await press('Send');
    expect((await screen.findAllByText(/send it without one/)).length).toBeGreaterThan(0);
    expect(screen.getByDisplayValue('Broken light')).toBeOnTheScreen();
  });

  it('is sent once on a double tap', async () => {
    await open('maintenance');
    await screen.findByLabelText('Where is it?');
    await type('Where is it?', 'Hall');
    await type('What\u2019s wrong?', 'Broken light');
    let finish = (_: unknown) => {};
    answer = () => new Promise((resolve) => (finish = resolve));
    await press('Send');
    await press('Send');
    finish({ tracked: true });
    await sent();
    expect(forms()).toHaveLength(1);
  });
});

describe('a space request', () => {
  it('asks people to sign in first', async () => {
    mockAuth = { status: 'signedOut' };
    await open('space');
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
  });

  it('sends the day, times and event answers', async () => {
    await open('space');
    await screen.findByText('Which space?');
    await choose('Kitchen');
    await choose('Event');
    await press('Next month');
    await press(/^Friday, January 8, 2027/);
    await press('Starts, Choose a time');
    await choose('6:00 PM');
    await press('Ends, Choose a time');
    expect(screen.queryByRole('radio', { name: '6:00 PM' })).toBeNull();
    await choose('8:30 PM');
    await type('Tell us about the event', 'A dinner');
    await type('How many people? (optional)', '40');
    await fireEvent(screen.getByLabelText('You may announce it'), 'valueChange', true);
    await press('Send');
    expect(await screen.findByText(/isn\u2019t reserved yet/)).toBeOnTheScreen();
    expect(forms()[0]).toMatchObject({
      kind: 'space',
      space: 'kitchen',
      use: 'event',
      date: '2027-01-08',
      start: '18:00',
      end: '20:30',
      people: 40,
      listPublicly: true,
      name: 'Amina Example',
      phone: '765 555 0100',
    });
  });

  it('refuses a time that has passed, and forgets event answers for personal use', async () => {
    await open('space');
    await screen.findByText('Which space?');
    await choose('Kitchen');
    await choose('Event');
    await type('Name of the event (optional)', 'Dinner');
    await choose('Personal use');
    await press(/^Wednesday, December 23, 2026/);
    await press('Starts, Choose a time');
    await choose('8:00 AM');
    await press('Ends, Choose a time');
    await choose('9:00 PM');
    await type('What will you use it for?', 'Study');
    await press('Send');
    expect(await screen.findByText('Choose a time that hasn\u2019t passed.')).toBeOnTheScreen();
    expect(forms()).toEqual([]);
    await press('Starts, 8:00 AM');
    await choose('6:00 PM');
    await press('Send');
    await sent();
    expect(forms()[0]).toMatchObject({ eventName: '', listPublicly: false });
  });

  it('points out what has not been chosen', async () => {
    await open('space');
    await screen.findByText('Which space?');
    await press('Send');
    for (const text of ['Choose a space.', 'Choose a date.', 'Choose a start time.']) {
      expect(await screen.findByText(text)).toBeOnTheScreen();
    }
  });
});

describe('feedback', () => {
  it('goes without a name unless they share it', async () => {
    await open('friday');
    await screen.findByText('Which Jumu\u2019ah?');
    await choose('First Jumu\u2019ah');
    await fireEvent.press(screen.getAllByRole('radio', { name: 'Good' })[0]!);
    await type('What went well, or could be better?', 'Clear and short');
    await press('Send');
    await sent();
    expect(forms()[0]).toMatchObject({
      share: false,
      name: '',
      email: '',
      session: 'first',
      ratings: { overall: 'good' },
    });
  });

  it('is one form, which keeps what was typed when the subject changes', async () => {
    await open('general');
    await screen.findByText('What is it about?');
    await type('What would you like to tell us?', 'Thank you');
    await choose('Jumu\u2019ah');
    await choose('First Jumu\u2019ah');
    expect(screen.getByLabelText('What went well, or could be better?').props.value).toBe(
      'Thank you',
    );
    await press('Send');
    await sent();
    expect(forms()).toMatchObject([{ kind: 'friday', session: 'first', details: 'Thank you' }]);
  });

  it('needs a name once they choose to share', async () => {
    mockAuth = { status: 'signedOut' };
    await open('general');
    await type('What would you like to tell us?', 'Thank you');
    await fireEvent(screen.getByLabelText('Share my name'), 'valueChange', true);
    await press('Send');
    expect(await screen.findByText('Enter your name.')).toBeOnTheScreen();
    await type('Your name', 'Zayd Example');
    await press('Send');
    await sent();
    expect(forms()).toMatchObject([{ kind: 'general', share: true, name: 'Zayd Example' }]);
  });
});

it('needs a volunteer\u2019s email when signed out', async () => {
  mockAuth = { status: 'signedOut' };
  await open('volunteer');
  await type('When are you free, and what can you do?', 'Weekends');
  await type('Your name', 'Zayd Example');
  await press('Send');
  expect(await screen.findByText(/Enter an email address/)).toBeOnTheScreen();
  await type('Email', 'zayd@example.com');
  await press('Send');
  await sent();
});

describe('on the Services tab', () => {
  const base = {
    name: 'Amina Example',
    email: 'amina@example.com',
    phone: '',
    details: 'Study',
    message: null,
    createdAt: 1,
    updatedAt: 1,
  };
  const booking = (patch: object): MyServiceRequest => ({
    ...base,
    id: 's1',
    kind: 'space',
    status: 'approved',
    space: 'kitchen',
    date: '2027-01-08',
    start: '18:00',
    end: '20:30',
    use: 'personal',
    eventName: '',
    organization: '',
    people: null,
    help: '',
    listPublicly: false,
    ...patch,
  });
  const show = () => render(<AccessScreen />, { wrapper: makeWrap() });

  it('offers every form, signed in or not', async () => {
    mockAuth = { status: 'signedOut' };
    await show();
    for (const [group, kinds] of [
      ['Ask, report or help', ['maintenance', 'space', 'volunteer', 'general']],
      ['Ceremonies and support', ['nikah', 'janazah', 'housing']],
      ['Email list and teams', ['emailList', 'reimbursement', 'media']],
    ] as const) {
      await fireEvent.press(screen.getByRole('button', { name: group }));
      for (const kind of kinds)
        expect(screen.getByTestId(`link:/access/service?kind=${kind}`)).toBeOnTheScreen();
    }
  });

  it('shows the manager links that fit their areas', async () => {
    mockCall.mockImplementation(async (name: string) =>
      name === 'fobMember' ? homeReply([], { managerAreas: ['spaces'] }) : { requests: [] },
    );
    await show();
    expect(await screen.findByTestId('link:/access/manage-services')).toBeOnTheScreen();
    expect(screen.queryByTestId('link:/access/manage')).toBeNull();
  });

  it('cancels a coming booking after asking, and keeps past ones closed', async () => {
    mine = [
      booking({ message: 'Lock up after' }),
      booking({ id: 's2', date: '2026-12-01', space: 'lawn' }),
    ];
    await show();
    const [row] = await screen.findAllByTestId('my-service');
    expect(within(row!).getByText('From ISGL: Lock up after')).toBeOnTheScreen();
    expect(screen.queryByText('Outdoor lawn')).toBeNull();
    await press('Cancel booking');
    expect(mockCall).not.toHaveBeenCalledWith(
      'serviceMember',
      expect.objectContaining({ requestId: 's1' }),
    );
    await press('Cancel booking');
    await waitFor(() =>
      expect(mockCall).toHaveBeenCalledWith('serviceMember', {
        action: 'cancelSpace',
        requestId: 's1',
      }),
    );
    await press('Finished requests');
    expect(screen.getByText('Outdoor lawn')).toBeOnTheScreen();
    expect(screen.queryAllByRole('button', { name: 'Cancel booking' })).toHaveLength(1);
  });
});
