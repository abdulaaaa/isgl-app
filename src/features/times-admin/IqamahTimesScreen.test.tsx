import { render, screen } from '@testing-library/react-native';

import type { HomeReply } from '../../../shared/fobReplies';
import type { MonthScheduleDoc } from '../../../shared/schema';
import type { AuthState } from '../../auth';
import { fakeSource } from '../../data/testUtils';
import { appStorage } from '../../state/storage';
import { AccessScreen } from '../access/AccessScreen';
import { homeReply, USER } from '../access/testUtils.testutil';
import { decMonth, FAKE_TIMER_OPTS, makeWrap } from '../day/screenTestUtil.testutil';
import IqamahTimesScreen from './IqamahTimesScreen';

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
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('../../ui/sky/Sky', () => ({ Sky: () => null }));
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

/** The recorded month, with Asr's Athan passing its Iqamah from Dec 28. */
function lateAsr(): MonthScheduleDoc {
  const month = decMonth();
  return {
    ...month,
    days: month.days.map((d) =>
      d.date >= '2026-12-28' ? { ...d, athan: { ...d.athan, asr: '15:41' } } : d,
    ),
  };
}
const as = (patch: Partial<HomeReply>) =>
  mockCall.mockImplementation(async (_fn: string, a: { action: string }) =>
    a.action === 'home' ? homeReply([], patch) : { requests: [] },
  );
const LEAD = { isLead: true, isManager: true, managerAreas: ['fobs'] } as Partial<HomeReply>;
const wrapFor = (month: MonthScheduleDoc) => ({
  wrapper: makeWrap(fakeSource({ '2026-12': month })),
});

beforeEach(() => {
  appStorage.clearAll();
  jest.useFakeTimers(FAKE_TIMER_OPTS);
  mockAuth = { status: 'signedIn', user: USER };
  as(LEAD);
});
afterEach(() => jest.useRealTimers());

it('tells a lead what is wrong and what would work', async () => {
  await render(<IqamahTimesScreen />, wrapFor(lateAsr()));
  await screen.findByText('Asr at 3:30 PM');
  expect(screen.getByText('Before the Athan')).toBeTruthy();
  expect(screen.getByText(/^From Mon 28 Dec to .* 3:30 PM is not after the Athan/)).toBeTruthy();
  expect(screen.getByText('4:00 PM')).toBeTruthy();
  expect(screen.getByText('4:30 PM')).toBeTruthy();
  expect(screen.getByText(/classes end at 4:20 PM/)).toBeTruthy();
});

it('says when nothing needs changing', async () => {
  await render(<IqamahTimesScreen />, wrapFor(decMonth()));
  await screen.findByText('Nothing to change');
});

it('is only for leads', async () => {
  as({ ...LEAD, isLead: false });
  await render(<IqamahTimesScreen />, wrapFor(lateAsr()));
  await screen.findByText('Only leads can open this page.');
  expect(screen.queryByText('Asr at 3:30 PM')).toBeNull();
});

it('asks someone signed out to sign in', async () => {
  mockAuth = { status: 'signedOut' };
  await render(<IqamahTimesScreen />, wrapFor(lateAsr()));
  await screen.findByText('Sign in to check the Iqamah times');
});

describe('the row on Services', () => {
  it('tells a lead that something needs changing', async () => {
    await render(<AccessScreen />, wrapFor(lateAsr()));
    await screen.findByText('1 time needs changing');
    expect(screen.getByTestId('link:/access/manage-times')).toBeTruthy();
  });

  it('is not there for other managers', async () => {
    as({ ...LEAD, isLead: false });
    await render(<AccessScreen />, wrapFor(lateAsr()));
    await screen.findByText('Manage key fobs');
    expect(screen.queryByText('Iqamah times')).toBeNull();
  });
});
