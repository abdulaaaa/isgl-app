import { occasionsBetween } from '../../domain/occasions';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { fakeSource } from '../../data/testUtils';
import { appStorage } from '../../state/storage';
import DayScreen from './DayScreen';
import { FAKE_TIMER_OPTS, makeWrap } from './screenTestUtil.testutil';

/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);
/* eslint-enable @typescript-eslint/no-require-imports */
jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    navigate: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(),
  },
}));

beforeEach(() => {
  appStorage.clearAll();
  jest.clearAllMocks();
  jest.useFakeTimers(FAKE_TIMER_OPTS);
});
afterEach(() => jest.useRealTimers());

const renderDay = async (date: string | undefined) =>
  await render(<DayScreen date={date} />, { wrapper: makeWrap() });

describe('DayScreen', () => {
  it('renders the schedule for the route date', async () => {
    await renderDay('2026-12-23');
    expect(await screen.findByRole('header', { name: 'Wednesday 23 December' })).toBeTruthy();
    expect(screen.getByText(/14 Rajab 1448/)).toBeTruthy();
    expect(await screen.findByLabelText(/^Fajr\. Athan 6:46 AM, Iqamah 7:15 AM\./)).toBeTruthy();
  });

  it('shows Jumu\u2019ah congregations on a Friday and no khutbah line', async () => {
    await renderDay('2026-12-25');
    expect(await screen.findByText('12:45 PM')).toBeTruthy();
    expect(screen.getByText('1:30 PM')).toBeTruthy();
    expect(screen.queryByText(/khutbah/i)).toBeNull();
    expect(screen.getByText('Khateeb: Br. Example')).toBeTruthy();
    expect(screen.getByText('Khateeb: Unknown')).toBeTruthy();
    expect(
      screen.getByLabelText(
        /1st Jumu'ah 12:45 PM, khateeb Br\. Example; 2nd Jumu'ah 1:30 PM, khateeb Unknown\.$/,
      ),
    ).toBeTruthy();
  });

  it('shows placeholder rows and no times while loading', async () => {
    const source = fakeSource({});
    source.getMonth.mockReturnValue(new Promise(() => {}));
    await render(<DayScreen date="2026-12-23" />, { wrapper: makeWrap(source) });
    expect(screen.getByLabelText('Loading prayer times')).toBeTruthy();
    expect(screen.queryByText(/ AM| PM/)).toBeNull();
  });

  it('says so honestly when the date is unpublished', async () => {
    await renderDay('2027-02-10');
    expect(await screen.findByText(/hasn.t published times for this date yet/)).toBeTruthy();
    expect(screen.queryByText(/ AM| PM/)).toBeNull();
  });

  it('still shows the calculated Hijri date and occasions when times are unpublished', async () => {
    const eid = occasionsBetween('2027-01-01', '2027-12-31', { offsetDays: 0 })[0]!;
    await renderDay(eid.date);
    expect(await screen.findByText(/hasn.t published times for this date yet/)).toBeTruthy();
    expect(screen.getByText(/1448/)).toBeTruthy();
    expect(screen.getAllByText(/calculated/).length).toBeGreaterThanOrEqual(2); // Hijri + occasion
    expect(screen.getByText(eid.name)).toBeTruthy();
  });

  it('shows a friendly message for an invalid date', async () => {
    await renderDay('2026-13-45');
    expect(await screen.findByText('Invalid date')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Back to Today'));
    expect(router.replace).toHaveBeenCalledWith('/');
  });

  it('handles an absent date', async () => {
    await renderDay(undefined);
    expect(await screen.findByText('Invalid date')).toBeTruthy();
  });

  it('chevrons go to the adjacent days', async () => {
    await renderDay('2026-12-23');
    await screen.findByRole('header', { name: 'Wednesday 23 December' });
    await fireEvent.press(screen.getByLabelText('Next day'));
    expect(router.replace).toHaveBeenLastCalledWith('/day/2026-12-24');
    await fireEvent.press(screen.getByLabelText('Previous day'));
    expect(router.replace).toHaveBeenLastCalledWith('/day/2026-12-22');
  });

  it('back button goes back, or home when there is no history', async () => {
    await renderDay('2026-12-23');
    // Back is a circular glass button, labelled for screen readers and distinct from the day chevrons.
    expect(screen.getByLabelText('Back')).toBeTruthy();
    (router.canGoBack as jest.Mock).mockReturnValue(true);
    await fireEvent.press(screen.getByLabelText('Back'));
    expect(router.back).toHaveBeenCalled();
    (router.canGoBack as jest.Mock).mockReturnValue(false);
    await fireEvent.press(screen.getByLabelText('Back'));
    expect(router.replace).toHaveBeenCalledWith('/');
  });
});
