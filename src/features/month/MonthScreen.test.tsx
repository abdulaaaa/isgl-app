import { FlatList, PixelRatio, StyleSheet } from 'react-native';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { DEFAULT_CONTENT } from '../../../shared/content';
import { withSchoolDhuhr } from '../../../shared/school';
import { appStorage } from '../../state/storage';
import { fakeSource, makeDay, makeMonth, SYNC_META, wrapper } from '../../data/testUtils';
import { createQueryClient } from '../../data/queryClient';
import { monthKey, SYNC_META_KEY } from '../../data/useMonthSchedule';
import { light, ThemeProvider } from '../../ui/theme';
import { MonthScreen } from './MonthScreen';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@react-native-community/netinfo', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

const days = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const NOON = (date: string) => new Date(`${date}T17:00:00Z`);

function DEC() {
  const m = makeMonth('2026-12', days(31));
  // Dec 15: Fajr iqamah moves 7:05 -> 7:15 from the 15th onwards.
  m.days = m.days.map((d) => ({
    ...d,
    iqamah: { ...d.iqamah, fajr: d.date >= '2026-12-15' ? '07:15' : '07:05' },
  }));
  m.days[24] = {
    ...makeDay('2026-12-25'),
    iqamah: m.days[24]!.iqamah,
    jumuah: [
      { label: 'First Jumu\u2019ah', time: '12:45' },
      { label: 'Second Jumu\u2019ah', time: '13:30' },
    ],
  };
  return m;
}

async function setup(months: Record<string, unknown>, now = NOON('2026-12-23')) {
  const { W } = wrapper(fakeSource(months));
  const Wrap = ({ children }: { children: ReactNode }) => (
    <ThemeProvider appearance="light" skyPhase="midday">
      <W>{children}</W>
    </ThemeProvider>
  );
  await render(<MonthScreen now={now} />, { wrapper: Wrap });
}

let fontScale: jest.SpyInstance;
beforeEach(() => {
  // Jest's phone has its text set to double size.
  fontScale = jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(1);
  appStorage.clearAll();
});

// The first test pays for loading the screen and rendering a 31-row table; on a busy CI
// runner that has crept past Jest's 5 s default.
jest.setTimeout(15_000);

const rowCount = () => screen.queryAllByTestId(/^row-\d{4}-\d{2}-\d{2}$/).length;

describe('MonthScreen', () => {
  it('scrolls to today on the current month only', async () => {
    const spy = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => {});
    await setup({ '2026-12': DEC(), '2027-01': makeMonth('2027-01', days(31)) });
    await waitFor(() => expect(rowCount()).toBe(31));
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]![0]).toMatchObject({ index: 22 });
    spy.mockClear();
    fireEvent.press(screen.getByLabelText('Next month'));
    await waitFor(() => expect(screen.queryByTestId('row-2027-01-05')).toBeTruthy());
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('starts each other month at the top, and goes back to today', async () => {
    const spy = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => {});
    await setup({ '2026-12': DEC(), '2027-01': makeMonth('2027-01', days(31)) });
    await waitFor(() => expect(rowCount()).toBe(31));
    const december = screen.getByTestId('month-list');
    await fireEvent.press(screen.getByLabelText('Next month'));
    await waitFor(() => expect(screen.queryByTestId('row-2027-01-05')).toBeTruthy());
    expect(screen.getByTestId('month-list')).not.toBe(december);
    spy.mockClear();
    await fireEvent.press(screen.getByLabelText('Back to this month'));
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(spy.mock.calls[0]![0]).toMatchObject({ index: 22 });
    spy.mockRestore();
  });

  it('scrolls to today again once the list has laid out, and only once', async () => {
    const spy = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => {});
    await setup({ '2026-12': DEC() });
    await waitFor(() => expect(rowCount()).toBe(31));
    expect(spy).toHaveBeenCalledTimes(1);
    const list = screen.getByTestId('month-list');
    await fireEvent(list, 'contentSizeChange', 390, 2400);
    expect(spy).toHaveBeenCalledTimes(2);
    expect(spy.mock.calls[1]![0]).toMatchObject({ index: 22 });
    await fireEvent(list, 'contentSizeChange', 390, 2500);
    expect(spy).toHaveBeenCalledTimes(2);
    spy.mockRestore();
  });

  it('labels weekdays with two letters so Tuesday/Thursday and Saturday/Sunday differ', async () => {
    await setup({ '2026-12': DEC() });
    await waitFor(() => expect(rowCount()).toBe(31));
    const row = (d: string) => screen.getByTestId(`row-${d}`);
    expect(within(row('2026-12-01')).getByText(/^Tu/)).toBeTruthy();
    expect(within(row('2026-12-03')).getByText(/^Th/)).toBeTruthy();
    expect(within(row('2026-12-05')).getByText(/^Sa/)).toBeTruthy();
    expect(within(row('2026-12-06')).getByText(/^Su/)).toBeTruthy();
  });

  it.each([
    ['2027-02', 28, '2027-02-10'],
    ['2028-02', 29, '2028-02-10'],
    ['2026-11', 30, '2026-11-10'],
    ['2026-12', 31, '2026-12-10'],
  ])('renders every day of %s (%i rows)', async (month, n, now) => {
    const doc = month === '2026-12' ? DEC() : makeMonth(month, days(n));
    await setup({ [month]: doc }, NOON(now));
    await waitFor(() => expect(rowCount()).toBe(n));
  });

  it('shows the month title and hijri span', async () => {
    await setup({ '2026-12': DEC() });
    expect(await screen.findByText('December 2026')).toBeTruthy();
    expect(await screen.findByText('Rajab 1448')).toBeTruthy(); // appears once data loads
  });

  it('switches columns with the Athan/Iqamah/Both segment', async () => {
    await setup({ '2026-12': DEC() });
    await screen.findByTestId('row-2026-12-01');
    expect(screen.getByText('Sunrise')).toBeTruthy();
    expect(screen.queryByTestId('cell-2026-12-01-fajr-iqamah')).toBeNull();
    expect(screen.getByTestId('cell-2026-12-01-sunrise-athan')).toBeTruthy();

    await fireEvent.press(screen.getByRole('tab', { name: 'Iqamah' }));
    expect(screen.queryByText('Sunrise')).toBeNull();
    expect(screen.queryByTestId('cell-2026-12-01-sunrise-athan')).toBeNull();
    expect(screen.queryByTestId('cell-2026-12-01-fajr-athan')).toBeNull();
    expect(screen.getByTestId('cell-2026-12-01-fajr-iqamah')).toHaveTextContent('7:05');

    await fireEvent.press(screen.getByRole('tab', { name: 'Both' }));
    expect(screen.getByText('Sunrise')).toBeTruthy();
    expect(screen.getByTestId('cell-2026-12-01-fajr-athan')).toHaveTextContent('6:08');
    expect(screen.getByTestId('cell-2026-12-01-fajr-iqamah')).toHaveTextContent('7:05');
    expect(screen.getByRole('tab', { name: 'Both' })).toBeSelected();
  });

  it('shows the Athan of a month whose Iqamah is not out yet, and says so', async () => {
    const none = { fajr: null, dhuhr: null, asr: null, maghrib: null, isha: null };
    const february = makeMonth('2027-02', days(28));
    february.days = february.days.map((d) => ({ ...d, iqamah: none, jumuah: [] }));
    await setup({ '2027-02': february }, NOON('2027-02-10'));
    expect(await screen.findByTestId('cell-2027-02-01-fajr-athan')).toHaveTextContent('6:08');
    expect(screen.queryByText(/aren\u2019t out yet/)).toBeNull();
    await fireEvent.press(screen.getByRole('tab', { name: 'Both' }));
    expect(screen.getByText(/^Iqamah times for February aren\u2019t out yet/)).toBeTruthy();
    expect(rowCount()).toBe(28);
    await fireEvent.press(screen.getByRole('tab', { name: 'Iqamah' }));
    expect(screen.getByText('Iqamah times for February aren\u2019t out yet')).toBeTruthy();
    expect(rowCount()).toBe(0);
    await fireEvent.press(screen.getByRole('tab', { name: 'Athan' }));
    await fireEvent.press(screen.getByLabelText(/^Tuesday, February 2\./));
    expect(await screen.findByText('Iqamah times aren\u2019t out yet')).toBeTruthy();
  });

  it('shows the Jumu\u2019ah times under Fridays', async () => {
    await setup({ '2026-12': DEC() });
    expect(await screen.findByText('Jumu\u2019ah \u00b7 12:45 \u00b7 1:30')).toBeTruthy();
    expect(within(screen.getByTestId('row-2026-12-24')).queryByText(/Jumu/)).toBeNull();
  });

  it('marks iqamah-change days (Dec 15 Fajr) in iqamah views only', async () => {
    await setup({ '2026-12': DEC() });
    await screen.findByTestId('row-2026-12-15');
    expect(screen.queryByTestId('iqamah-change-2026-12-15-fajr')).toBeNull();
    await fireEvent.press(screen.getByRole('tab', { name: 'Iqamah' }));
    expect(screen.getByTestId('iqamah-change-2026-12-15-fajr')).toBeTruthy();
    expect(screen.queryByTestId('iqamah-change-2026-12-14-fajr')).toBeNull();
    expect(screen.queryByTestId('iqamah-change-2026-12-16-fajr')).toBeNull();
    expect(screen.getAllByTestId(/^iqamah-change-/)).toHaveLength(1);
    expect(screen.getByText('Iqamah changes')).toBeTruthy();
    expect(screen.getByLabelText(/Wednesday, December 16.*/)).toBeTruthy();
    expect(screen.getByLabelText(/Tuesday, December 15\..*Iqamah changes: Fajr/)).toBeTruthy();
  });

  it('highlights and labels today, and the Today pill returns to the current month', async () => {
    await setup({ '2026-12': DEC(), '2027-01': makeMonth('2027-01', days(31)) });
    await screen.findByTestId('row-2026-12-23');
    expect(screen.getAllByTestId('today-date')).toHaveLength(1);
    expect(screen.getByLabelText(/^Today\. Wednesday, December 23\./)).toBeTruthy();
    expect(screen.queryByLabelText('Back to this month')).toBeNull();

    await fireEvent.press(screen.getByLabelText('Next month'));
    expect(await screen.findByText('January 2027')).toBeTruthy();
    await waitFor(() => expect(rowCount()).toBe(31));
    expect(screen.queryByTestId('today-date')).toBeNull();

    await fireEvent.press(screen.getByLabelText('Back to this month'));
    expect(await screen.findByText('December 2026')).toBeTruthy();
    expect(screen.queryByLabelText('Back to this month')).toBeNull();
  });

  it('is easy to scan: a solid sheet, Fridays banded, today bold, sunrise set back', async () => {
    await setup({ '2026-12': DEC() });
    await screen.findByTestId('row-2026-12-23');
    const style = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);
    expect(style('month-sheet').backgroundColor).toBe(light.surface);
    expect(style('row-2026-12-25').backgroundColor).toBe(light.surfaceMuted);
    expect(style('row-2026-12-24').backgroundColor).toBe('transparent');
    // Soft, like the calendar: highlights are rounded and stand clear of the sheet's edge, and the
    // faint lines between plain days stop short of them.
    for (const row of ['row-2026-12-23', 'row-2026-12-25']) {
      expect(style(row).borderRadius).toBeGreaterThanOrEqual(12);
      expect(style(row).marginHorizontal).toBeGreaterThan(0);
    }
    expect(screen.getByTestId('divider-2026-12-22')).toBeTruthy();
    for (const day of ['01', '23', '24', '25', '26'])
      expect(screen.queryByTestId(`divider-2026-12-${day}`)).toBeNull();
    expect(style('cell-2026-12-23-fajr-athan').fontFamily).toMatch(/SemiBold/);
    expect(style('cell-2026-12-24-fajr-athan').fontFamily).not.toMatch(/SemiBold/);
    expect(style('cell-2026-12-24-fajr-athan').color).toBe(light.ink);
    expect(style('cell-2026-12-24-sunrise-athan').color).toBe(light.inkMuted);
    // A scrollbar would push the times out from under their headings on the web.
    expect(screen.getByTestId('month-list').props.showsVerticalScrollIndicator).toBe(false);
  });

  it('stacks each day when the text is large, with every time named and nothing off to the side', async () => {
    fontScale.mockReturnValue(1.6);
    await setup({ '2026-12': DEC() });
    const row = within(await screen.findByTestId('row-2026-12-24'));
    expect(row.getByText(/^Thursday/)).toBeTruthy();
    for (const name of ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'])
      expect(row.getByText(name)).toBeTruthy();
    // The column headings have nothing to head.
    expect(screen.queryByText('Date')).toBeNull();
    // The title and tabs stop growing where the times do, or they would leave no room for them.
    for (const text of ['December 2026', 'Iqamah', 'Back', 'Prayer times'])
      expect(screen.getByText(text).props.maxFontSizeMultiplier).toBe(1.6);
  });

  it('gives each row a full date-and-times label', async () => {
    await setup({ '2026-12': DEC() });
    const row = await screen.findByLabelText(/^Friday, December 25\./);
    const label = row.props.accessibilityLabel as string;
    expect(label).toContain('10 Rajab');
    expect(label).toContain('Fajr athan 6:08 AM');
    expect(label).toContain('Sunrise 7:48 AM');
    expect(label).toContain('Jumu\u2019ah 12:45 PM and 1:30 PM');
  });

  it('opens a day in place, with everything about it, and closes it again', async () => {
    await setup({ '2026-12': DEC() });
    const row = await screen.findByLabelText(/^Friday, December 25\./);
    expect(row).toBeCollapsed();
    await fireEvent.press(row);
    const day = within(screen.getByTestId('day-2026-12-25'));
    expect(await day.findByText('First Jumu\u2019ah')).toBeTruthy();
    expect(day.getByLabelText(/^Fajr\. Athan/)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(/^Friday, December 25\./));
    expect(screen.queryByTestId('day-2026-12-25')).toBeNull();
  });

  it('shows skeleton rows with no times while loading', async () => {
    const source = fakeSource({});
    source.getMonth.mockImplementation(() => new Promise(() => {}));
    const { W } = wrapper(source);
    await render(
      <ThemeProvider appearance="light" skyPhase="midday">
        <W>
          <MonthScreen now={NOON('2026-12-23')} />
        </W>
      </ThemeProvider>,
    );
    expect(screen.getAllByTestId('skeleton-row').length).toBeGreaterThan(0);
    expect(screen.queryByText(/\d:\d\d/)).toBeNull();
  });

  it('says so when the month is unpublished', async () => {
    await setup({ '2026-12': null });
    expect(await screen.findByText('ISGL hasn\u2019t published December yet')).toBeTruthy();
    expect(rowCount()).toBe(0);
    expect(screen.queryByText(/\d:\d\d/)).toBeNull();
  });

  it('shows an error without times when nothing is cached', async () => {
    const source = fakeSource({});
    source.getMonth.mockRejectedValue(new Error('boom'));
    const { W, client } = wrapper(source);
    client.setDefaultOptions({ queries: { retry: false } });
    await render(
      <ThemeProvider appearance="light" skyPhase="midday">
        <W>
          <MonthScreen now={NOON('2026-12-23')} />
        </W>
      </ThemeProvider>,
    );
    expect(
      await screen.findByText(/Couldn\u2019t load the schedule/, {}, { timeout: 8000 }),
    ).toBeTruthy();
    expect(screen.queryByText(/\d:\d\d/)).toBeNull();
  }, 15000);

  describe('saved-times banner', () => {
    async function setupCached(lastSyncedAt: string) {
      const client = createQueryClient();
      client.setQueryData(monthKey('2026-12'), DEC());
      client.setQueryData(SYNC_META_KEY, { ...SYNC_META, lastSyncedAt });
      const source = fakeSource({});
      source.getMonth.mockRejectedValue(new Error('offline'));
      source.getSyncMeta.mockRejectedValue(new Error('offline'));
      const { W } = wrapper(source, client);
      const Wrap = ({ children }: { children: ReactNode }) => (
        <ThemeProvider appearance="light" skyPhase="midday">
          <W>{children}</W>
        </ThemeProvider>
      );
      await render(<MonthScreen now={NOON('2026-12-23')} />, { wrapper: Wrap });
      await waitFor(() => expect(rowCount()).toBe(31));
    }

    it('is hidden for recent saved times', async () => {
      await setupCached('2026-12-23T08:00:00Z');
      expect(screen.queryByText(/Showing saved times/)).toBeNull();
    });

    it('shows for saved times over 36 hours old', async () => {
      await setupCached('2026-12-20T08:00:00Z');
      expect(screen.getByText(/^Showing saved times/)).toBeTruthy();
    });
  });
});

it('says under a Sunday that its Dhuhr iqamah is due to Sunday School', async () => {
  const m = DEC();
  m.days = m.days.map((d) => withSchoolDhuhr(d, DEFAULT_CONTENT.school));
  await setup({ '2026-12': m });
  await waitFor(() => expect(rowCount()).toBe(31));
  const note = within(screen.getByTestId('row-2026-12-13'));
  expect(note.getByText('Dhuhr iqamah 2:10 due to Sunday School')).toBeTruthy();
  expect(within(screen.getByTestId('row-2026-12-20')).queryByText(/School/)).toBeNull();
});
