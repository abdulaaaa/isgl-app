import { Linking, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { DEFAULT_CONTENT } from '../../../shared/content';
import { withSchoolDhuhr } from '../../../shared/school';
import type { PublicEvent } from '../../../shared/services';
import { appStorage } from '../../state/storage';
import { fakeSource, makeMonth, wrapper } from '../../data/testUtils';
import { light, ThemeProvider } from '../../ui/theme';
import { CalendarScreen } from './CalendarScreen';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@react-native-community/netinfo', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

type MsaState = import('../../hooks/useMsaEvents').MsaEventsState;
const msaEvent = (id: string, startDate: string, name: string, extra = {}) => ({
  id,
  name,
  start: `${startDate}T23:00:00.000Z`, // 6:00 PM in Indiana (EST)
  end: `${startDate}T23:59:00.000Z`,
  startDate,
  endDate: startDate,
  location: 'ISGL Masjid',
  url: `https://boilerlink.purdue.edu/event/${id}`,
  ...extra,
});
const mockMsa: { current: (month: string) => MsaState } = {
  current: (month) =>
    month === '2026-12'
      ? {
          status: 'ready',
          events: [
            msaEvent('1', '2026-12-05', 'Bake Sale'),
            msaEvent('2', '2026-12-28', 'Winter Halaqa'),
          ],
        }
      : { status: 'ready', events: [] },
};
jest.mock('../../hooks/useMsaEvents', () => ({
  useMsaEvents: (month: string) => mockMsa.current(month),
}));

const days = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const NOON = (date: string) => new Date(`${date}T17:00:00Z`);

async function setup(
  months: Record<string, unknown> = {},
  nowDate = '2026-12-23',
  getEvents?: () => Promise<PublicEvent[]>,
  asked?: string,
) {
  const { W } = wrapper({ ...fakeSource(months), getEvents });
  const Wrap = ({ children }: { children: ReactNode }) => (
    <ThemeProvider appearance="light" skyPhase="midday">
      <W>{children}</W>
    </ThemeProvider>
  );
  await render(<CalendarScreen now={NOON(nowDate)} asked={asked} />, { wrapper: Wrap });
  // Let the background schedule queries settle so no state update lands after the test.
  await act(async () => {
    await new Promise((r) => setTimeout(r, 50));
  });
}

beforeEach(() => {
  appStorage.clearAll();
});

/** Opens one of the lists that start closed. */
const openList = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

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
    expect(screen.queryByLabelText('Back to this month')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Next month'));
    expect(screen.getByText('January 2027')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Previous month'));
    await fireEvent.press(screen.getByLabelText('Previous month'));
    expect(screen.getByText('November 2026')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Back to this month'));
    expect(screen.getByText('December 2026')).toBeTruthy();
    expect(screen.queryByLabelText('Back to this month')).toBeNull();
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
    expect(circle).toHaveStyle({ borderRadius: 17 });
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

  it('keeps the grid quiet: one accent for today, muted for the rest', async () => {
    await setup();
    const colorIn = (date: string, day: string) =>
      StyleSheet.flatten(within(screen.getByTestId(`cell-${date}`)).getByText(day).props.style)
        .color;
    // The other calendar's dates sit back, and so do days that have gone.
    expect(colorIn('2026-12-24', '15')).toBe(light.inkMuted);
    expect(colorIn('2026-12-24', '24')).toBe(light.ink);
    expect(colorIn('2026-12-22', '22')).toBe(light.inkMuted);
    // A solid sheet, so clouds and stars do not show through the numbers.
    expect(screen.getByTestId('calendar-sheet')).toHaveStyle({ backgroundColor: light.surface });
  });

  it('lists the month on one sheet, without fading past rows', async () => {
    await setup();
    await openList('Purdue calendar');
    const agenda = within(screen.getByTestId('month-agenda'));
    for (const id of ['occasion-list', 'isgl-list', 'msa-list', 'purdue-list'])
      expect(agenda.getByTestId(id)).toBeTruthy();
    const past = StyleSheet.flatten(screen.getByTestId('purdue-row-2026-12-12-past').props.style);
    expect(past.opacity ?? 1).toBe(1);
  });

  it('dates occasion rows the same way', async () => {
    await setup();
    await fireEvent.press(screen.getByRole('tab', { name: 'Hijri' }));
    for (let i = 0; i < 2; i++) await fireEvent.press(screen.getByLabelText('Next month'));
    const list = within(screen.getByTestId('occasion-list'));
    const row = list.getAllByTestId(/^occasion-row-\d{4}-\d{2}-\d{2}$/)[0]!;
    expect(within(row).getByText(/^\d{1,2} [A-Z][a-z]{2}$/)).toBeTruthy();
    expect(within(row).getByText('Start of Ramadan')).toBeTruthy();
  });

  it('dates agenda rows, and marks those that already ended', async () => {
    await setup();
    await openList('Purdue calendar');
    const list = within(screen.getByTestId('purdue-list'));
    expect(list.getByText('12 Dec')).toBeTruthy();
    expect(list.getByText('14–19 Dec')).toBeTruthy();
    expect(screen.getByTestId('purdue-row-2026-12-12-past')).toBeTruthy();
    expect(screen.getByTestId('purdue-row-2026-12-14-past')).toBeTruthy();
    expect(screen.getByTestId('purdue-row-2026-12-24')).toBeTruthy();
  });

  it('mutes a row that ended yesterday but not one ending today or still running', async () => {
    await setup({}, '2026-12-21');
    await openList('Purdue calendar');
    expect(screen.getByTestId('purdue-row-2026-12-20-past')).toBeTruthy();
    expect(screen.getByTestId('purdue-row-2026-12-21')).toBeTruthy();
    await screen.unmount();
    await setup({}, '2026-12-29');
    await openList('Purdue calendar');
    expect(screen.getByTestId('purdue-row-2026-12-28')).toBeTruthy();
    expect(screen.queryByTestId('purdue-row-2026-12-28-past')).toBeNull();
  });

  it('shows a plain empty state when a month has no occasions', async () => {
    await setup();
    expect(screen.getByText('No occasions this month')).toBeTruthy();
  });

  it("shows Purdue's official dates with their source", async () => {
    await setup();
    expect(screen.getByTestId('dot-2026-12-24')).toBeTruthy();
    expect(screen.getByTestId('dot-2026-12-29')).toBeTruthy();
    expect(screen.queryByTestId('dot-2026-12-26')).toBeNull();
    await openList('Purdue calendar');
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

  it('opens a day below the grid with its prayer times, and closes it again', async () => {
    await setup({ '2026-12': makeMonth('2026-12', days(31)) });
    expect(screen.queryByTestId('day-panel')).toBeNull();
    await fireEvent.press(screen.getByTestId('cell-2026-12-24'));
    const panel = within(screen.getByTestId('day-panel'));
    expect(panel.getByRole('header', { name: 'Thursday 24 December' })).toBeTruthy();
    expect(await panel.findByLabelText(/^Fajr\. Athan/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('cell-2026-12-24'));
    expect(screen.queryByTestId('day-panel')).toBeNull();
  });

  it('goes from day to day, into the next month too', async () => {
    await setup({ '2026-12': makeMonth('2026-12', days(31)) });
    await fireEvent.press(screen.getByTestId('cell-2026-12-31'));
    await fireEvent.press(screen.getByLabelText('Next day'));
    expect(screen.getByRole('header', { name: 'Friday 1 January' })).toBeTruthy();
    expect(screen.getByText('January 2027')).toBeTruthy();
    expect(await screen.findByText(/hasn\u2019t published times for this date yet/)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Previous day'));
    expect(screen.getByRole('header', { name: 'Thursday 31 December' })).toBeTruthy();
  });

  it('opens the day a link asked for', async () => {
    await setup({}, '2026-12-23', undefined, '2027-03-05');
    expect(screen.getByRole('header', { name: 'Friday 5 March' })).toBeTruthy();
  });

  describe('MSA events', () => {
    it("lists the month's MSA events with time and place, and marks their days", async () => {
      await setup();
      await openList('MSA events');
      const list = within(screen.getByTestId('msa-list'));
      expect(list.getByText('MSA events')).toBeTruthy();
      expect(screen.getByTestId('msa-row-1-past')).toBeTruthy(); // 5 Dec is before 23 Dec
      expect(screen.getByTestId('msa-row-2')).toBeTruthy();
      expect(list.getByText('Winter Halaqa')).toBeTruthy();
      expect(list.getAllByText('6:00 PM \u2013 6:59 PM \u00B7 ISGL Masjid')).toHaveLength(2);
      expect(screen.getByTestId('dot-2026-12-28')).toBeTruthy();
      expect(screen.queryByTestId('dot-2026-12-27')).toBeNull();
      expect(screen.getByLabelText(/^Monday 28 December 2026.*MSA: Winter Halaqa/)).toBeTruthy();
    });

    it("shows a selected day's MSA events and opens one on BoilerLink", async () => {
      const mockOpenURL = jest.spyOn(Linking, 'openURL').mockResolvedValue();
      await setup();
      await fireEvent.press(screen.getByTestId('cell-2026-12-28'));
      const panel = within(screen.getByTestId('day-panel'));
      expect(
        panel.getByText('Purdue MSA \u00B7 6:00 PM \u2013 6:59 PM \u00B7 ISGL Masjid'),
      ).toBeTruthy();
      await fireEvent.press(screen.getByTestId('msa-day-row-2'));
      expect(mockOpenURL).toHaveBeenCalledWith('https://boilerlink.purdue.edu/event/2');
    });

    it('says when MSA events cannot be loaded, and still links to BoilerLink', async () => {
      const mockOpenURL = jest.spyOn(Linking, 'openURL').mockResolvedValue();
      const saved = mockMsa.current;
      mockMsa.current = () => ({ status: 'unavailable', events: [] });
      try {
        await setup();
        await openList('MSA events');
        const list = within(screen.getByTestId('msa-list'));
        expect(list.getByText('MSA events could not be loaded here.')).toBeTruthy();
        await fireEvent.press(list.getByRole('link', { name: 'All MSA events on BoilerLink' }));
        expect(mockOpenURL).toHaveBeenCalledWith(
          'https://boilerlink.purdue.edu/organization/msa/events',
        );
      } finally {
        mockMsa.current = saved;
      }
    });

    it('says so when MSA has nothing that month', async () => {
      await setup({}, '2027-01-15');
      await openList('MSA events');
      expect(
        within(screen.getByTestId('msa-list')).getByText('No MSA events this month'),
      ).toBeTruthy();
    });
  });
});

describe('ISGL events', () => {
  const event = (id: string, date: string): PublicEvent => ({
    id,
    title: `Event ${id}`,
    organization: 'Example Club',
    place: 'Kitchen',
    date,
    start: '18:00',
    end: '20:30',
  });
  const events = [event('a', '2026-12-05'), event('b', '2026-12-26'), event('c', '2027-01-02')];

  it('are listed for the month, marked on their day and read out with it', async () => {
    await setup({}, '2026-12-23', async () => events);
    const list = within(screen.getByTestId('isgl-list'));
    expect(list.getByText('Event b')).toBeTruthy();
    expect(
      list.getAllByText('6:00 PM \u2013 8:30 PM \u00B7 Kitchen \u00B7 Example Club'),
    ).toHaveLength(2);
    expect(list.queryByText('Event c')).toBeNull();
    expect(screen.getByTestId('isgl-row-a-past')).toBeTruthy();
    expect(screen.getByTestId('dot-2026-12-26')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(/26 December 2026.*ISGL: Event b/));
    expect(screen.getByTestId('isgl-day-row-b')).toBeTruthy();
  });

  it('say when there are none', async () => {
    await setup({}, '2026-07-15');
    expect(screen.getByText('No ISGL events this month')).toBeTruthy();
  });
});

describe('Sunday School', () => {
  it('is on each Sunday of the term, with its times, and stops for the break', async () => {
    const m = makeMonth('2026-12', days(31));
    m.days = m.days.map((d) => withSchoolDhuhr(d, DEFAULT_CONTENT.school));
    await setup({ '2026-12': m });
    const list = within(screen.getByTestId('isgl-list'));
    expect(list.getAllByText('Sunday School')).toHaveLength(2); // Dec 6 and 13
    expect(list.getAllByText('Sundays 10:45 AM \u2013 2:00 PM')).toHaveLength(2);
    expect(list.getByText(/can change in Ramadan/)).toBeTruthy();
    expect(screen.getByTestId('dot-2026-12-13')).toBeTruthy();
    expect(screen.queryByLabelText(/20 December 2026.*Sunday School/)).toBeNull();
    await fireEvent.press(screen.getByLabelText(/13 December 2026.*ISGL: Sunday School/));
    const panel = within(screen.getByTestId('day-panel'));
    expect(panel.getByText('Sunday School')).toBeTruthy();
    expect(await panel.findByText('2:10 PM')).toBeTruthy();
    expect(panel.getByText('Iqamah due to Sunday School')).toBeTruthy();
  });

  it('sits among ISGL\u2019s events in date order', async () => {
    const event: PublicEvent = {
      id: 'x',
      title: 'Dinner',
      organization: '',
      place: 'Hall',
      date: '2026-12-09',
      start: '18:00',
      end: '20:00',
    };
    await setup({}, '2026-12-23', async () => [event]);
    const list = within(screen.getByTestId('isgl-list'));
    const titles = list.getAllByText(/^(Sunday School|Dinner)$/).map((t) => t.props.children);
    expect(titles).toEqual(['Sunday School', 'Dinner', 'Sunday School']);
  });
});
