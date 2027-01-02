import { QueryClient } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DEFAULT_CONTENT, published } from '../../../shared/content';
import type { MonthScheduleDoc } from '../../../shared/schema';
import { createQueryClient } from '../../data/queryClient';
import { fakeSource, SYNC_META, wrapper } from '../../data/testUtils';
import { monthKey, SYNC_META_KEY } from '../../data/useMonthSchedule';
import { decDays } from '../../notifications/fixtures.testutil';
import { appStorage } from '../../state/storage';
import { ThemeProvider } from '../../ui/theme';
import TodayScreen from './TodayScreen';
import { formatTime } from './viewModel';

/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('@shopify/react-native-skia', () => require('../../ui/sky/testMocks').skiaMock());
jest.mock('react-native-reanimated', () => require('../../ui/sky/testMocks').reanimatedMock());
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);
/* eslint-enable @typescript-eslint/no-require-imports */
jest.mock('expo-symbols', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: MockView } = require('react-native');
  return { SymbolView: (props: object) => <MockView testID="symbol" {...props} /> };
});
// The skyline's trees only move while this tab is in front.
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useIsFocused: () => true,
}));
const mockWeather = { current: null as null | Record<string, unknown> };
jest.mock('../../hooks/useWeather', () => ({ useWeather: () => mockWeather.current }));

/** Visible text of the rolling countdown: digits and units, in order. */
function rolledText(root: ReturnType<typeof screen.getByTestId>): string {
  return within(root)
    .getAllByTestId('rn-char', { includeHiddenElements: true })
    .map((n) => String(n.props.children))
    .join('');
}

// Wednesday 23 Dec 2026, 11:30 in Indianapolis (UTC-5).
const NOW = new Date('2026-12-23T16:30:00Z');

const hhmm = (d: Date | null) => {
  if (!d) return null;
  const t = formatTime(d);
  const m = /^(\d+):(\d+) (AM|PM)$/.exec(t)!;
  const h = (Number(m[1]) % 12) + (m[3] === 'PM' ? 12 : 0);
  return `${String(h).padStart(2, '0')}:${m[2]}`;
};

function decMonth(): MonthScheduleDoc {
  return {
    month: '2026-12',
    timezone: 'America/Indiana/Indianapolis',
    days: decDays.map((d) => ({
      date: d.date,
      hijri: null,
      athan: {
        fajr: hhmm(d.athan.fajr),
        sunrise: hhmm(d.athan.sunrise),
        dhuhr: hhmm(d.athan.dhuhr),
        asr: hhmm(d.athan.asr),
        maghrib: hhmm(d.athan.maghrib),
        isha: hhmm(d.athan.isha),
      },
      iqamah: {
        fajr: hhmm(d.iqamah.fajr),
        dhuhr: hhmm(d.iqamah.dhuhr),
        asr: hhmm(d.iqamah.asr),
        maghrib: hhmm(d.iqamah.maghrib),
        isha: hhmm(d.iqamah.isha),
      },
      jumuah: d.jumuah.map((j, i) => ({
        label: j.label,
        time: hhmm(j.at)!,
        // Only the 1st congregation has a name in the fixture; the 2nd shows Unknown.
        khateeb: i === 0 ? 'Br. Example' : null,
      })),
    })),
    hash: 'h-2026-12',
    fetchedAt: '2026-12-22T05:00:00.000Z',
    schemaVersion: 1,
  };
}

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

async function renderToday(client?: QueryClient, source = fakeSource({ '2026-12': decMonth() })) {
  const { W } = wrapper(source, client);
  const Wrap = ({ children }: { children: ReactNode }) => (
    <SafeAreaProvider initialMetrics={METRICS}>
      <W>
        <ThemeProvider appearance="light" skyPhase="midday">
          {children}
        </ThemeProvider>
      </W>
    </SafeAreaProvider>
  );
  return await render(<TodayScreen />, { wrapper: Wrap });
}

beforeEach(() => {
  appStorage.clearAll();
  jest.clearAllMocks();
  jest.useFakeTimers({
    now: NOW,
    doNotFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'setImmediate',
      'clearImmediate',
      'nextTick',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
      'performance',
      'hrtime',
    ],
  });
});
afterEach(() => jest.useRealTimers());

afterEach(() => {
  mockWeather.current = null;
});

describe('TodayScreen', () => {
  it('lists the five prayers, with a rail filled to now', async () => {
    await renderToday();
    await screen.findByLabelText(/^Fajr\. /);
    const names = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
    const list = within(screen.getByTestId('prayer-list'));
    for (const name of names) expect(list.getByLabelText(new RegExp(`^${name}\\. `))).toBeTruthy();
    expect(list.queryByText('Sunrise')).toBeNull();
    expect(list.queryByText('Duha')).toBeNull();
    // In words as well as in colour.
    expect(within(list.getByLabelText(/^Dhuhr\. /)).getByText('Next')).toBeTruthy();
    // 11:30, in Duha: Fajr has passed, and the dot waits above Dhuhr.
    expect(list.getAllByTestId('rail-solid', { includeHiddenElements: true })).toHaveLength(1);
    expect(list.getAllByTestId('rail-now', { includeHiddenElements: true })).toHaveLength(1);
  });

  it('keeps passed prayer times readable', async () => {
    await renderToday();
    const fajr = await screen.findByLabelText(/^Fajr\. .*Time has passed\.$/);
    expect(within(fajr).getByText('6:46 AM')).toBeTruthy();
    expect(within(fajr).getByText('7:15 AM')).toBeTruthy();
  });

  it('draws no rail on another day', async () => {
    await renderToday();
    await screen.findByLabelText(/^Fajr\. /);
    await fireEvent.press(screen.getByLabelText('Next day'));
    await screen.findByText('Thursday 24 December');
    expect(screen.queryByTestId('rail-now', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByTestId('rail-solid', { includeHiddenElements: true })).toBeNull();
  });

  it('leaves the weather out until it is known', async () => {
    await renderToday();
    await screen.findByLabelText(/^Fajr\. /);
    expect(screen.queryByTestId('weather-chip')).toBeNull();
  });

  // Sunrise is at 8:08 and sunset at 5:27 on this day.
  it.each([
    ['before sunrise', '2026-12-23T12:45:00Z', true],
    ['after sunrise', '2026-12-23T13:30:00Z', false],
    ['at midday', '2026-12-23T17:48:00Z', false],
    ['before sunset', '2026-12-23T22:00:00Z', false],
    ['after sunset', '2026-12-23T22:45:00Z', true],
    ['late at night', '2026-12-24T04:00:00Z', true],
  ])('names the moon only at night: %s', async (_, at, shown) => {
    jest.setSystemTime(new Date(at));
    await renderToday();
    await screen.findByLabelText(/^Fajr\. /);
    expect(screen.queryAllByLabelText(/moon, \d+ percent lit$/)).toHaveLength(shown ? 1 : 0);
    if (!shown) return;
    const page = JSON.stringify(screen.toJSON());
    const found = ['"prayer-list"', '"moon-row"', '"skyline"'].map((id) => page.indexOf(id));
    expect(found).toEqual([...found].sort((a, b) => a - b));
  });

  it('shows a weather chip with temperature and conditions', async () => {
    mockWeather.current = {
      condition: 'snow',
      intensity: 'light',
      freezing: false,
      cloudCover: 1,
      temperatureF: 28.4,
      isDay: true,
      observedAt: NOW,
    };
    await renderToday();
    expect(
      await screen.findByLabelText('Weather at the masjid: Light snow, 28 degrees Fahrenheit'),
    ).toBeTruthy();
  });

  it('shows Arabic prayer names under the English ones', async () => {
    await renderToday();
    await screen.findByLabelText(/^Fajr\. /);
    expect(
      screen.getByText('\u0627\u0644\u0641\u062c\u0631', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(
      screen.getByText(/\u0627\u0644\u0645\u063a\u0631\u0628/, { includeHiddenElements: true }),
    ).toBeTruthy();
  });

  it('shows the live countdown and row states', async () => {
    await renderToday();
    // 11:30 -> Dhuhr athan 12:47 = 1h 17m
    expect(await screen.findByRole('header', { name: 'Duha' })).toBeTruthy();
    expect(screen.getByLabelText('Dhuhr Athan in 1 hour, 17 minutes, at 12:47 PM')).toBeTruthy();
    expect(rolledText(screen.getByTestId('countdown-time', { includeHiddenElements: true }))).toBe(
      '1h 17m 00s',
    );

    expect(
      screen.getByLabelText('Fajr. Athan 6:46 AM, Iqamah 7:15 AM. Time has passed.'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Dhuhr. Athan 12:47 PM, Iqamah 1:30 PM. Next.')).toBeTruthy();
    expect(screen.getByLabelText('Asr. Athan 3:08 PM, Iqamah 3:30 PM.')).toBeTruthy();
    expect(screen.getByText('Athan', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('Iqamah', { includeHiddenElements: true })).toBeTruthy();
    // Past prayers are dimmed, not ticked: a tick reads as "prayed", not "time has passed".
    expect(screen.queryByText('\u2713')).toBeNull();
  });

  it('splits the countdown into a small label and a larger time', async () => {
    await renderToday();
    const label = await screen.findByTestId('countdown-label', { includeHiddenElements: true });
    const root = screen.getByTestId('countdown-time', { includeHiddenElements: true });
    expect(label.props.children).toBe('Dhuhr Athan in');
    expect(rolledText(root)).toBe('1h 17m 00s');
    // The first rolled character is a digit, drawn larger than the label.
    const time = within(root).getAllByTestId('rn-char', { includeHiddenElements: true })[0]!;
    const size = (n: { props: Record<string, any> }) =>
      (Object.assign({}, ...[n.props.style].flat(5).filter(Boolean)) as { fontSize: number })
        .fontSize;
    expect(size(time)).toBeGreaterThan(size(label));
    // Screen readers still hear one sentence, exactly as before the visual split.
    expect(screen.getByLabelText('Dhuhr Athan in 1 hour, 17 minutes, at 12:47 PM')).toBeTruthy();
  });

  it.each([
    ['below the timetable', false],
    ['above it when important', true],
  ])('puts the timetable after the date, with an announcement %s', async (_, important) => {
    const source = fakeSource({ '2026-12': decMonth() });
    const announcement = {
      id: 'a1',
      title: 'Example notice',
      body: 'Example words.',
      from: '2026-12-20',
      until: null,
      important,
      linkUrl: '',
      linkLabel: '',
    };
    source.getContent = jest.fn(async () => ({
      ...published(DEFAULT_CONTENT, '', 0),
      announcements: [announcement],
    }));
    await renderToday(undefined, source);
    await screen.findByText('Example notice');
    await screen.findByLabelText(/^Fajr\. /);
    expect(screen.getAllByText('Example notice')).toHaveLength(1);
    const page = JSON.stringify(screen.toJSON());
    const times = ['Wednesday 23 December', '"prayer-list"'];
    const order = ['"countdown-time"', ...times, '"skyline"'];
    order.splice(important ? 1 : 3, 0, 'Example notice');
    const found = order.map((text) => page.indexOf(text));
    expect(found).not.toContain(-1);
    expect(found).toEqual([...found].sort((a, b) => a - b));
  });

  it('says that the Fajr after Isha is tomorrow', async () => {
    jest.setSystemTime(new Date('2026-12-23T20:30:00-05:00'));
    await renderToday();
    expect(await screen.findByLabelText(/^Fajr Athan in .*, tomorrow at 6:47 AM$/)).toBeTruthy();
  });

  it('counts the seconds', async () => {
    await renderToday();
    const time = () =>
      rolledText(screen.getByTestId('countdown-time', { includeHiddenElements: true }));
    await screen.findByTestId('countdown-time', { includeHiddenElements: true });
    jest.setSystemTime(new Date(NOW.getTime() + 5000));
    await waitFor(() => expect(time()).toBe('1h 16m 55s'), { timeout: 3000 });
  });

  it('keeps the countdown smaller than a page title', async () => {
    await renderToday();
    const root = await screen.findByTestId('countdown-time', { includeHiddenElements: true });
    const digit = within(root).getAllByTestId('rn-char', { includeHiddenElements: true })[0]!;
    const style = StyleSheet.flatten(digit.props.style) as { fontSize: number };
    expect(style.fontSize).toBeLessThan(36);
  });

  it('shows the Gregorian and calculated Hijri date', async () => {
    await renderToday();
    expect(await screen.findByText('Wednesday 23 December')).toBeTruthy();
    expect(await screen.findByText(/14 Rajab 1448/)).toBeTruthy();
    expect(screen.getByText(/1448 · calculated$/)).toBeTruthy();
    expect(screen.queryByLabelText('Back to today')).toBeNull();
  });

  it('browses dates with the arrows and returns with Today, leaving the countdown on now', async () => {
    await renderToday();
    await screen.findByText('Wednesday 23 December');
    await fireEvent.press(screen.getByLabelText('Next day'));
    expect(await screen.findByText('Thursday 24 December')).toBeTruthy();
    // Other dates carry no row state.
    expect(screen.getByLabelText('Dhuhr. Athan 12:47 PM, Iqamah 1:30 PM.')).toBeTruthy();
    expect(screen.queryByLabelText(/Next\.$/)).toBeNull();
    // The header still counts down to today's Dhuhr.
    expect(screen.getByLabelText(/^Dhuhr Athan in /)).toBeTruthy();

    // Friday has the Jumu'ah card and row.
    await fireEvent.press(screen.getByLabelText('Next day'));
    expect(await screen.findByText('Friday 25 December')).toBeTruthy();
    expect(screen.getByLabelText(/^Jumu.ah\. Dhuhr Athan 12:48 PM\. Congregations/)).toBeTruthy();
    expect(screen.getByText('Khateeb: Br. Example')).toBeTruthy();
    expect(screen.getByText('Khateeb: Unknown')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Previous day'));
    await fireEvent.press(screen.getByLabelText('Previous day'));
    await fireEvent.press(screen.getByLabelText('Previous day'));
    expect(await screen.findByText('Tuesday 22 December')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Back to today'));
    expect(await screen.findByText('Wednesday 23 December')).toBeTruthy();
    expect(screen.queryByLabelText('Back to today')).toBeNull();
  });

  it('opens and closes the upcoming Jumu\u2019ah in place', async () => {
    const month = decMonth();
    for (const d of month.days) for (const j of d.jumuah) j.topic = 'Example topic';
    await renderToday(undefined, fakeSource({ '2026-12': month }));
    const row = () => screen.findByRole('button', { name: /^Jumu.ah, Fri 25 Dec, / });
    expect((await row()).props.accessibilityLabel).toMatch(/12:45 PM and 1:30 PM$/);
    expect((await row()).props.accessibilityState).toEqual({ expanded: false });
    expect(screen.getByText(/Fri 25 Dec · 12:45 PM · 1:30 PM/)).toBeTruthy();
    expect(screen.queryByText(/^Khateeb/)).toBeNull();

    await fireEvent.press(await row());
    expect((await row()).props.accessibilityState).toEqual({ expanded: true });
    expect(
      screen.getByLabelText("1st Jumu'ah 12:45 PM, khateeb Br. Example, topic Example topic"),
    ).toBeTruthy();
    expect(
      screen.getByLabelText("2nd Jumu'ah 1:30 PM, khateeb Unknown, topic Example topic"),
    ).toBeTruthy();
    // The times are listed below now, so the row doesn't repeat them.
    expect(screen.getAllByText(/12:45 PM/)).toHaveLength(1);

    await fireEvent.press(await row());
    expect(screen.queryByText(/^Khateeb/)).toBeNull();
  });

  it('shows everything on the Friday itself, with nothing to open', async () => {
    jest.setSystemTime(new Date('2026-12-25T16:30:00Z'));
    await renderToday();
    expect(await screen.findByText('Khateeb: Br. Example')).toBeTruthy();
    expect(screen.getByText('Khateeb: Unknown')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Jumu.ah/ })).toBeNull();
  });

  it('links to the timetable of the month', async () => {
    await renderToday();
    await screen.findByLabelText(/^Fajr\. /);
    expect(screen.getByRole('link', { name: 'Prayer times for the month' })).toBeTruthy();
  });

  it('shows sunrise, Duha and the night times on a card of their own', async () => {
    await renderToday();
    const other = within(await screen.findByTestId('other-times'));
    for (const name of ['Sunrise', 'Duha', 'Islamic midnight', 'Last third of the night'])
      expect(other.getByText(name)).toBeTruthy();
    expect(other.getByLabelText(/^Duha\. .*, calculated\. Now\.$/)).toBeTruthy();
    expect(other.getByText('Now')).toBeTruthy();
    expect(screen.queryByLabelText('More times')).toBeNull();
  });

  function cachedOnly(lastSyncedAt: string) {
    const client = createQueryClient();
    client.setQueryData(monthKey('2026-12'), decMonth());
    client.setQueryData(SYNC_META_KEY, { ...SYNC_META, lastSyncedAt });
    const source = fakeSource({});
    source.getMonth.mockRejectedValue(new Error('offline'));
    source.getSyncMeta.mockRejectedValue(new Error('offline'));
    return { client, source };
  }

  it('shows a saved-times banner when the saved times are over 36 hours old', async () => {
    const { client, source } = cachedOnly('2026-12-21T16:30:00Z'); // 48 hours before NOW
    await renderToday(client, source);
    expect(await screen.findByText('Showing saved times · updated 2 days ago')).toBeTruthy();
    expect(screen.getByLabelText(/^Dhuhr\. Athan 12:47 PM/)).toBeTruthy();
  });

  it('has no banner for recent saved times', async () => {
    const { client, source } = cachedOnly(SYNC_META.lastSyncedAt); // 35.5 hours before NOW
    await renderToday(client, source);
    await waitFor(() => expect(screen.getByLabelText(/^Dhuhr\. Athan 12:47 PM/)).toBeTruthy());
    expect(screen.queryByText(/Showing saved times/)).toBeNull();
  });

  it('has no banner for fresh live data', async () => {
    await renderToday();
    await screen.findByText('Wednesday 23 December');
    await waitFor(() => expect(screen.getByLabelText(/^Fajr\. /)).toBeTruthy());
    expect(screen.queryByText(/Showing saved times/)).toBeNull();
  });

  it('shows placeholder rows and no times while nothing is saved yet', async () => {
    const source = fakeSource({});
    source.getMonth.mockReturnValue(new Promise(() => {}));
    await renderToday(undefined, source);
    expect(screen.getByLabelText('Loading prayer times')).toBeTruthy();
    expect(screen.queryByText(/ AM| PM/)).toBeNull();
  });

  it('shows saved times at once, with no placeholder, while checking for newer ones', async () => {
    const { client, source } = cachedOnly(SYNC_META.lastSyncedAt);
    source.getMonth.mockReturnValue(new Promise(() => {}));
    await renderToday(client, source);
    expect(screen.getByLabelText(/^Dhuhr\. Athan 12:47 PM/)).toBeTruthy();
    expect(screen.queryByLabelText('Loading prayer times')).toBeNull();
  });

  it('says so, with no times, when the month is not published', async () => {
    await renderToday(undefined, fakeSource({}));
    expect(
      await screen.findByText(
        'Prayer times for Wednesday 23 December have not been published yet.',
      ),
    ).toBeTruthy();
    expect(screen.queryByLabelText(/Athan/)).toBeNull();
    expect(screen.queryByText(/ AM| PM/)).toBeNull();
  });

  it('says so when loading fails and nothing is cached', async () => {
    // The query retries twice with backoff (1 s + 2 s) before surfacing the error.
    const source = fakeSource({});
    source.getMonth.mockRejectedValue(new Error('boom'));
    source.getSyncMeta.mockRejectedValue(new Error('boom'));
    const client = createQueryClient();
    await renderToday(client, source);
    expect(await screen.findByText(/could not be loaded/, {}, { timeout: 8000 })).toBeTruthy();
    await act(async () => {});
    expect(screen.queryByText(/ AM| PM/)).toBeNull();
  }, 15_000);
});
