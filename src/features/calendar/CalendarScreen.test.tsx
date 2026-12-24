import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { appStorage } from '../../state/storage';
import { fakeSource, makeMonth, wrapper } from '../../data/testUtils';
import { ThemeProvider } from '../../ui/theme';
import { CalendarScreen } from './CalendarScreen';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@react-native-community/netinfo', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

const days = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const NOON = (date: string) => new Date(`${date}T17:00:00Z`);

async function setup(months: Record<string, unknown> = {}, nowDate = '2026-12-23') {
  const { W } = wrapper(fakeSource(months));
  const Wrap = ({ children }: { children: ReactNode }) => (
    <ThemeProvider appearance="light" skyPhase="midday">
      <W>{children}</W>
    </ThemeProvider>
  );
  await render(<CalendarScreen now={NOON(nowDate)} />, { wrapper: Wrap });
  // Let the background schedule queries settle so no state update lands after the test.
  await act(async () => {
    await new Promise((r) => setTimeout(r, 50));
  });
}

beforeEach(() => {
  appStorage.clearAll();
  mockPush.mockClear();
});

describe('CalendarScreen', () => {
  it('renders the Gregorian month immediately with a Hijri subtitle and weekday header', async () => {
    await setup();
    expect(screen.getByText('December 2026')).toBeTruthy();
    expect(screen.getByText('Jumada al-Thani \u2013 Rajab 1448')).toBeTruthy();
    expect(screen.getByLabelText('Wednesday')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Gregorian' })).toBeSelected();
    expect(screen.getAllByTestId(/^cell-2026-12-\d\d$/)).toHaveLength(31);
    const today = screen.getByLabelText(/^Wednesday 23 December 2026, 14 Rajab 1448, Today/);
    expect(today).toBeTruthy();
  });

  it('toggles Gregorian and Hijri', async () => {
    await setup();
    await fireEvent.press(screen.getByRole('tab', { name: 'Hijri' }));
    expect(screen.getByText('Rajab 1448')).toBeTruthy();
    expect(screen.getByText('December 2026 \u2013 January 2027')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Hijri' })).toBeSelected();
    // Month boundaries are calculated (Umm al-Qura); say so rather than imply an official start.
    expect(screen.getByText(/Month start calculated/)).toBeTruthy();
    expect(screen.getByTestId('cell-2026-12-23')).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: 'Gregorian' }));
    expect(screen.getByText('December 2026')).toBeTruthy();
  });

  it('navigates months, across the year boundary, and returns with the Today pill', async () => {
    await setup();
    expect(screen.queryByLabelText('Go to current month')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Next month'));
    expect(screen.getByText('January 2027')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Previous month'));
    await fireEvent.press(screen.getByLabelText('Previous month'));
    expect(screen.getByText('November 2026')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Go to current month'));
    expect(screen.getByText('December 2026')).toBeTruthy();
    expect(screen.queryByLabelText('Go to current month')).toBeNull();
  });

  it('navigates Hijri months across the year end', async () => {
    await setup();
    await fireEvent.press(screen.getByRole('tab', { name: 'Hijri' }));
    for (let i = 0; i < 6; i++) await fireEvent.press(screen.getByLabelText('Next month'));
    expect(screen.getByText('Muharram 1449')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Previous month'));
    expect(screen.getByText('Dhul-Hijjah 1448')).toBeTruthy();
  });

  it('jumps via the month and year picker', async () => {
    await setup();
    await fireEvent.press(screen.getByLabelText('Choose month and year'));
    await fireEvent.press(screen.getByLabelText('Next year'));
    await fireEvent.press(screen.getByLabelText('March 2027'));
    expect(screen.getByText('March 2027')).toBeTruthy();
    expect(screen.queryByTestId('month-picker')).toBeNull();
  });

  it('marks occasions as calculated', async () => {
    await setup();
    await fireEvent.press(screen.getByRole('tab', { name: 'Hijri' }));
    for (let i = 0; i < 2; i++) await fireEvent.press(screen.getByLabelText('Next month'));
    expect(screen.getByText('Ramadan 1448')).toBeTruthy();
    const list = within(screen.getByTestId('occasion-list'));
    expect(list.getByText('Start of Ramadan')).toBeTruthy();
    expect(list.getAllByText(/calculated/).length).toBeGreaterThan(0);
    const cell = screen.getByLabelText(/, 1 Ramadan 1448, 1 occasion$/);
    expect(cell).toBeTruthy();
    await fireEvent.press(cell);
    const panel = within(screen.getByTestId('day-panel'));
    expect(panel.getByText('Start of Ramadan')).toBeTruthy();
    expect(panel.getByText('calculated')).toBeTruthy();
  });

  it('marks today with a filled circle', async () => {
    await setup();
    const circle = screen.getByTestId('today-2026-12-23');
    expect(circle).toHaveStyle({ borderRadius: 15 });
    expect(StyleSheet.flatten(circle.props.style).backgroundColor).not.toBe('transparent');
    expect(
      StyleSheet.flatten(screen.getByTestId('cell-2026-12-22').props.style).backgroundColor,
    ).toBe('transparent');
    // The old 2 px ring on the whole cell is gone.
    expect(
      StyleSheet.flatten(screen.getByTestId('cell-2026-12-23').props.style).borderWidth ?? 0,
    ).toBe(0);
    expect(screen.queryByTestId('today-2026-12-22')).toBeNull();
  });

  it('gives occasion rows the same date column', async () => {
    await setup();
    await fireEvent.press(screen.getByRole('tab', { name: 'Hijri' }));
    for (let i = 0; i < 2; i++) await fireEvent.press(screen.getByLabelText('Next month'));
    const list = within(screen.getByTestId('occasion-list'));
    const row = list.getAllByTestId(/^occasion-row-\d{4}-\d{2}-\d{2}$/)[0]!;
    expect(within(row).getByText(/^\d{1,2} [A-Z][a-z]{2}$/)).toBeTruthy();
    expect(within(row).getByText('Start of Ramadan')).toBeTruthy();
  });

  it('shows a date column and mutes agenda rows that already ended', async () => {
    await setup();
    const list = within(screen.getByTestId('purdue-list'));
    expect(list.getByText('12 Dec')).toBeTruthy();
    expect(list.getByText('14–19 Dec')).toBeTruthy();
    expect(screen.getByTestId('purdue-row-2026-12-12-past')).toBeTruthy();
    expect(screen.getByTestId('purdue-row-2026-12-14-past')).toBeTruthy();
    expect(screen.getByTestId('purdue-row-2026-12-24')).toBeTruthy();
  });

  it('mutes a row that ended yesterday but not one ending today or still running', async () => {
    await setup({}, '2026-12-21');
    expect(screen.getByTestId('purdue-row-2026-12-20-past')).toBeTruthy();
    expect(screen.getByTestId('purdue-row-2026-12-21')).toBeTruthy();
    await screen.unmount();
    await setup({}, '2026-12-29');
    expect(screen.getByTestId('purdue-row-2026-12-28')).toBeTruthy();
    expect(screen.queryByTestId('purdue-row-2026-12-28-past')).toBeNull();
  });

  it('shows a plain empty state when a month has no occasions', async () => {
    await setup();
    expect(screen.getByText('No occasions this month')).toBeTruthy();
    expect(screen.queryByTestId(/^dot-occasion-/)).toBeNull();
  });

  it("shows Purdue's official dates with their source", async () => {
    await setup();
    expect(screen.getByTestId('dot-purdue-2026-12-24')).toBeTruthy();
    expect(screen.getByTestId('dot-purdue-2026-12-29')).toBeTruthy();
    expect(screen.queryByTestId('dot-purdue-2026-12-26')).toBeNull();
    const list = within(screen.getByTestId('purdue-list'));
    expect(list.getByText('Winter recess (university closed)')).toBeTruthy();
    expect(list.getByText('28–30 Dec')).toBeTruthy();
    expect(list.getByText(/subject to change/)).toBeTruthy();
    expect(list.getByRole('link', { name: 'Purdue Registrar academic calendar' })).toBeTruthy();
    await fireEvent.press(screen.getByTestId('cell-2026-12-25'));
    const panel = within(screen.getByTestId('day-panel'));
    expect(panel.getByText('Christmas holiday (university closed)')).toBeTruthy();
    expect(
      screen.getByLabelText(/^Friday 25 December 2026, .*, Purdue: Christmas holiday/),
    ).toBeTruthy();
  });

  it('prefers the masjid hijri date once the month schedule loads', async () => {
    await setup({ '2026-12': makeMonth('2026-12', days(31)) }); // fixture says 10 Rajab everywhere
    await waitFor(() =>
      expect(screen.getByLabelText(/^Wednesday 23 December 2026, 10 Rajab 1448/)).toBeTruthy(),
    );
  });

  it('selects a date, then Open day pushes the day route', async () => {
    await setup();
    await fireEvent.press(screen.getByTestId('cell-2026-12-23'));
    expect(mockPush).not.toHaveBeenCalled();
    expect(screen.getByTestId('day-panel')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Open day'));
    expect(mockPush).toHaveBeenCalledWith('/day/2026-12-23');
  });

  it('a second tap on the selected date also opens the day', async () => {
    await setup();
    await fireEvent.press(screen.getByTestId('cell-2026-12-24'));
    await fireEvent.press(screen.getByTestId('cell-2026-12-24'));
    expect(mockPush).toHaveBeenCalledWith('/day/2026-12-24');
  });
});
