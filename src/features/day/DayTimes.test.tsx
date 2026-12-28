import { occasionsBetween } from '../../domain/occasions';
import { render, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { createQueryClient } from '../../data/queryClient';
import { fakeSource, wrapper } from '../../data/testUtils';
import { monthKey } from '../../data/useMonthSchedule';
import { appStorage } from '../../state/storage';
import { ThemeProvider } from '../../ui/theme';
import { DayOccasions, DayTimes, linkedDate } from './DayTimes';
import { decMonth, FAKE_TIMER_OPTS, makeWrap } from './screenTestUtil.testutil';

/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);
/* eslint-enable @typescript-eslint/no-require-imports */

beforeEach(() => {
  appStorage.clearAll();
  jest.clearAllMocks();
  jest.useFakeTimers(FAKE_TIMER_OPTS);
});
afterEach(() => jest.useRealTimers());

const NOON = new Date('2026-12-23T17:00:00Z');
const renderDay = (date: string, source?: ReturnType<typeof fakeSource>) =>
  render(
    <>
      <DayOccasions date={date} />
      <DayTimes date={date} now={NOON} />
    </>,
    { wrapper: makeWrap(source) },
  );

describe('DayTimes', () => {
  it('shows the times of the day asked for', async () => {
    await renderDay('2026-12-23');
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
    await renderDay('2026-12-23', source);
    expect(screen.getByLabelText('Loading prayer times')).toBeTruthy();
    expect(screen.queryByText(/ AM| PM/)).toBeNull();
  });

  it('says so honestly when the date is unpublished', async () => {
    await renderDay('2027-02-10');
    expect(await screen.findByText(/hasn.t published times for this date yet/)).toBeTruthy();
    expect(screen.queryByText(/ AM| PM/)).toBeNull();
  });

  it('still shows occasions when times are unpublished', async () => {
    const eid = occasionsBetween('2027-01-01', '2027-12-31', { offsetDays: 0 })[0]!;
    await renderDay(eid.date);
    expect(await screen.findByText(/hasn.t published times for this date yet/)).toBeTruthy();
    expect(screen.getByText(eid.name)).toBeTruthy();
  });

  it('shows saved times when fresh ones can\u2019t be loaded', async () => {
    const client = createQueryClient();
    client.setDefaultOptions({ queries: { retry: false } });
    client.setQueryData(monthKey('2026-12'), decMonth(), { updatedAt: 1 });
    const source = fakeSource({});
    source.getMonth.mockRejectedValue(new Error('offline'));
    const { W } = wrapper(source, client);
    const Wrap = ({ children }: { children: ReactNode }) => (
      <ThemeProvider appearance="light" skyPhase="midday">
        <W>{children}</W>
      </ThemeProvider>
    );
    await render(<DayTimes date="2026-12-23" now={NOON} />, { wrapper: Wrap });
    await waitFor(() => expect(source.getMonth).toHaveBeenCalled());
    expect(await screen.findByLabelText(/^Fajr\. Athan 6:46 AM/)).toBeTruthy();
  });
});

describe('a date in a link', () => {
  it.each(['2026-13-45', '2026-02-30', '1999-01-01', 'soon', '', undefined])('ignores %s', (date) =>
    expect(linkedDate(date)).toBeUndefined(),
  );
  it('keeps a real one', () => expect(linkedDate('2028-02-29')).toBe('2028-02-29'));
});
