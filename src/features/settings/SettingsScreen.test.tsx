import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Linking, Platform, Share, Text } from 'react-native';

import { fakeSource, makeMonth, wrapper } from '../../data/testUtils';
import { PERSIST_KEY } from '../../data/persist';
import { MASJID } from '../../config/masjid';
import { localDateOf, monthOf } from '../../domain/time';
import { ensurePermission } from '../../notifications/permissions';
import { replan } from '../../notifications/replan';
import { remindersSupported } from '../../notifications/support';
import { ICONS } from '../../ui/Icon';
import { getDefaults, useSettings } from '../../state/settings';
import { appStorage } from '../../state/storage';
import { dark, ThemeProvider, useTheme } from '../../ui/theme';
import { SettingsScreen } from './SettingsScreen';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@react-native-community/netinfo', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);
jest.mock('expo-symbols', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: MockView } = require('react-native');
  return { SymbolView: (props: object) => <MockView testID="symbol" {...props} /> };
});
jest.mock('../../notifications/permissions', () => ({ ensurePermission: jest.fn() }));
jest.mock('../../notifications/support', () => ({ remindersSupported: jest.fn(() => true) }));
jest.mock('../../notifications/replan', () => ({
  ...jest.requireActual('../../notifications/replan'),
  replan: jest.fn(),
}));

const mockEnsure = ensurePermission as jest.Mock;
const mockReplan = replan as jest.Mock;

function ThemeFromStore({ children }: { children: ReactNode }) {
  const appearance = useSettings((s) => (s.purdue ? 'purdue' : s.appearance));
  return (
    <ThemeProvider appearance={appearance} skyPhase="midday">
      {children}
    </ThemeProvider>
  );
}

function SchemeProbe() {
  return <Text testID="scheme">{useTheme().palette.name}</Text>;
}

async function setup(
  months: Parameters<typeof fakeSource>[0] = { '2026-12': makeMonth('2026-12', [23]) },
) {
  const { W } = wrapper(fakeSource(months));
  const Wrap = ({ children }: { children: ReactNode }) => (
    <ThemeFromStore>
      <W>{children}</W>
    </ThemeFromStore>
  );
  await render(
    <>
      <SchemeProbe />
      <SettingsScreen />
    </>,
    { wrapper: Wrap },
  );
}

/** Opens rows that start closed. */
const unfold = async (...names: string[]) => {
  for (const name of names) await fireEvent.press(screen.getByTestId(name));
};

beforeEach(() => {
  useSettings.setState(getDefaults());
  mockEnsure.mockReset();
  mockReplan.mockReset().mockResolvedValue({ status: 'disabled' });
});

describe('SettingsScreen', () => {
  it('turning reminders on requests permission, stores enabled and replans', async () => {
    mockEnsure.mockResolvedValue('granted');
    await setup();
    expect(screen.queryByTestId('switch-fajr-athan')).toBeNull();
    await act(async () => {
      await fireEvent(screen.getByTestId('switch-reminders'), 'valueChange', true);
    });
    expect(mockEnsure).toHaveBeenCalledTimes(1);
    expect(useSettings.getState().notifications.enabled).toBe(true);
    await waitFor(() => expect(mockReplan).toHaveBeenCalled());
    expect(mockReplan.mock.calls[0][0].settings.enabled).toBe(true);
    await unfold('fold-fajr');
    expect(screen.getByTestId('switch-fajr-athan')).toBeTruthy();
  });

  it('stays off with an explanation and Open Settings when permission is denied', async () => {
    mockEnsure.mockResolvedValue('denied');
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await setup();
    await act(async () => {
      await fireEvent(screen.getByTestId('switch-reminders'), 'valueChange', true);
    });
    expect(useSettings.getState().notifications.enabled).toBe(false);
    expect(screen.getByText(/turned off for ISGL in your device settings/)).toBeTruthy();
    expect(mockReplan).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText('Open Settings'));
    expect(open).toHaveBeenCalled();
  });

  it('turning reminders off replans without asking for permission', async () => {
    useSettings.getState().setNotificationsEnabled(true);
    await setup();
    await act(async () => {
      await fireEvent(screen.getByTestId('switch-reminders'), 'valueChange', false);
    });
    expect(mockEnsure).not.toHaveBeenCalled();
    expect(useSettings.getState().notifications.enabled).toBe(false);
    expect(mockReplan).toHaveBeenCalled();
  });

  it('per-prayer toggles and lead stepper update the store', async () => {
    useSettings.getState().setNotificationsEnabled(true);
    await setup();
    await unfold('fold-asr', 'fold-more');
    await fireEvent(screen.getByTestId('switch-asr-iqamah'), 'valueChange', true);
    expect(useSettings.getState().notifications.prayers.asr.iqamah).toBe(true);
    await fireEvent.press(screen.getByTestId('lead-asr-iqamah-inc'));
    expect(useSettings.getState().notifications.prayers.asr.iqamahLeadMinutes).toBe(15);
    await fireEvent(screen.getByTestId('switch-duha'), 'valueChange', true);
    expect(useSettings.getState().notifications.extras.duha).toBe(true);
    await fireEvent.press(screen.getByTestId('sound-silent'));
    expect(useSettings.getState().notifications.sound).toBe('silent');
  });

  it('the appearance control changes the store and the live theme', async () => {
    await setup();
    expect(screen.getByTestId('scheme')).toHaveTextContent('midday');
    await fireEvent.press(screen.getByTestId('appearance-dark'));
    expect(useSettings.getState().appearance).toBe('dark');
    expect(screen.getByTestId('scheme')).toHaveTextContent(dark.name);
  });

  describe('five quick taps on Dark', () => {
    let now = 0;
    beforeEach(() => {
      now = Date.now();
      jest.spyOn(Date, 'now').mockImplementation(() => now);
    });
    afterEach(() => jest.restoreAllMocks());
    const tap = async (key: string, gapMs = 200) => {
      now += gapMs;
      await fireEvent.press(screen.getByTestId(`appearance-${key}`));
    };

    it('turn on the Purdue colours, and one later tap leaves them', async () => {
      await setup();
      for (let i = 0; i < 4; i++) await tap('dark');
      expect(screen.getByTestId('scheme')).toHaveTextContent('dark');
      await tap('dark');
      expect(screen.getByTestId('scheme')).toHaveTextContent('purdue');
      // A sixth tap of the same burst does not undo it.
      await tap('dark');
      expect(screen.getByTestId('scheme')).toHaveTextContent('purdue');
      await tap('dark', 3000);
      expect(screen.getByTestId('scheme')).toHaveTextContent('dark');
    });

    it('leave for Light or Auto straight away', async () => {
      await setup();
      for (let i = 0; i < 5; i++) await tap('dark');
      await tap('light');
      expect(useSettings.getState()).toMatchObject({ appearance: 'light', purdue: false });
    });

    it('do nothing when slow, or with another choice in between', async () => {
      await setup();
      for (let i = 0; i < 7; i++) await tap('dark', 600);
      for (const key of ['dark', 'dark', 'dark', 'light', 'dark', 'dark']) await tap(key, 100);
      expect(useSettings.getState().purdue).toBe(false);
    });
  });

  it('duha stepper stays within 10-30 in 5 minute steps', async () => {
    await setup();
    await unfold('fold-adjust');
    await fireEvent.press(screen.getByTestId('stepper-duha-inc'));
    expect(useSettings.getState().duhaOffsetMinutes).toBe(25);
    await fireEvent.press(screen.getByTestId('stepper-duha-inc'));
    await fireEvent.press(screen.getByTestId('stepper-duha-inc'));
    expect(useSettings.getState().duhaOffsetMinutes).toBe(30);
    for (let i = 0; i < 6; i++) await fireEvent.press(screen.getByTestId('stepper-duha-dec'));
    expect(useSettings.getState().duhaOffsetMinutes).toBe(10);
  });

  it('hijri stepper is bounded -2..2 and the preview follows it', async () => {
    await setup();
    await unfold('fold-adjust');
    const hijri = () => screen.getByText(/^Today: /).props.children as string;
    const before = hijri();
    for (let i = 0; i < 4; i++) await fireEvent.press(screen.getByTestId('stepper-hijri-inc'));
    expect(useSettings.getState().hijriOffsetDays).toBe(2);
    expect(hijri()).not.toBe(before);
    for (let i = 0; i < 6; i++) await fireEvent.press(screen.getByTestId('stepper-hijri-dec'));
    expect(useSettings.getState().hijriOffsetDays).toBe(-2);
  });

  it('the hijri preview starts from the date the masjid publishes for today', async () => {
    const today = localDateOf(new Date(), MASJID.timeZone);
    const month = monthOf(today);
    // Earlier tests save their own version of this month; start without it.
    appStorage.remove(PERSIST_KEY);
    // The fixture says 10 Rajab 1448, whatever today is.
    await setup({ [month]: makeMonth(month, [Number(today.slice(8, 10))]) });
    await unfold('fold-adjust');
    expect(await screen.findByText('Today: 10 Rajab 1448')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('stepper-hijri-inc'));
    expect(screen.getByText('Today: 11 Rajab 1448')).toBeTruthy();
  });

  it('night convention updates the store', async () => {
    await setup();
    await unfold('fold-adjust');
    await fireEvent.press(screen.getByTestId('night-sunset-sunrise'));
    expect(useSettings.getState().nightConvention).toBe('sunset-sunrise');
  });

  it('about opens the address in maps', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await setup();
    await unfold('fold-about');
    await fireEvent.press(screen.getByRole('link', { name: MASJID.address }));
    expect(open).toHaveBeenCalledWith(MASJID.gettingHere.mapUrl);
    open.mockRestore();
  });

  it('about shows the masjid and the privacy line', async () => {
    await setup();
    await unfold('fold-about');
    expect(screen.getByText(MASJID.name)).toBeTruthy();
    expect(screen.getByText(MASJID.address)).toBeTruthy();
    expect(screen.getByText('Times from ISGL via Masjidal')).toBeTruthy();
    expect(
      screen.getByText(/No tracking. You only need an account for key fobs and visits/),
    ).toBeTruthy();
  });

  it('says when ISGL\u2019s times were updated and when the app last checked', async () => {
    await setup();
    await unfold('fold-about');
    expect(await screen.findByText(/^Times updated Dec 22, 12:00 AM$/)).toHaveStyle({
      textAlign: 'center',
    });
    expect(screen.getByText(/^Last checked \w{3} \d+, \d+:\d\d [AP]M$/)).toBeTruthy();
  });

  it('centres every line of information in about', async () => {
    await setup();
    await unfold('fold-about');
    for (const text of [
      MASJID.name,
      MASJID.address,
      'Times from ISGL via Masjidal',
      /^Calculated values/,
      /^No tracking/,
    ]) {
      expect(screen.getByText(text)).toHaveStyle({ textAlign: 'center' });
    }
  });

  const sections = () => [
    ...new Set(
      screen.getAllByTestId(/^settings-group-/).map((el) => String(el.props.testID).slice(15)),
    ),
  ];

  it('orders the sections from most to least important', async () => {
    await setup();
    expect(sections()).toEqual([
      'reminders',
      'appearance',
      'contact',
      'calendar-feed',
      'times',
      'about',
    ]);
  });

  it('puts the reminders note second where reminders do nothing (web)', async () => {
    (remindersSupported as jest.Mock).mockReturnValue(false);
    await setup();
    expect(sections()).toEqual([
      'appearance',
      'reminders',
      'contact',
      'calendar-feed',
      'times',
      'about',
    ]);
    (remindersSupported as jest.Mock).mockReturnValue(true);
  });

  it('keeps the adjustments that few people need behind one row', async () => {
    await setup();
    expect(screen.queryByTestId('stepper-hijri')).toBeNull();
    await unfold('fold-adjust');
    const group = within(screen.getByTestId('settings-group-times'));
    expect(
      group
        .getAllByTestId(/^(stepper-hijri|night-maghrib-fajr|stepper-duha)$/)
        .map((el) => el.props.testID),
    ).toEqual(['stepper-hijri', 'night-maghrib-fajr', 'stepper-duha']);
  });

  it('keeps the appearance caption off the edge of its card', async () => {
    await setup();
    expect(screen.getByText('Auto follows the sky at the masjid.')).toHaveStyle({
      paddingBottom: 12,
    });
  });

  it.each(['appearance', 'reminders', 'times', 'calendar-feed', 'contact', 'about'])(
    'renders the %s section in a grouped card',
    async (name) => {
      await setup();
      expect(screen.getByTestId(`settings-group-${name}`)).toBeTruthy();
    },
  );

  describe('contact and community', () => {
    it.each([
      ['Email ISGL', 'mailto:admin@masjidisgl.org'],
      ['Call ISGL', 'tel:+17652332878'],
      ['ISGL: WhatsApp', 'https://chat.whatsapp.com/JMx34hO6ULKJ9UBfGJNoxs'],
      ['ISGL: Facebook', 'https://www.facebook.com/groups/isglmasjid'],
      ['ISGL: Instagram', 'https://www.instagram.com/isgllafayette/'],
      ['ISGL: YouTube', 'https://www.youtube.com/@ISGL'],
      ['ISGL: Website', 'https://www.masjidisgl.org/index'],
      ['Source code on GitHub', 'https://github.com/abdulaaaa/isgl-app'],
    ])('%s opens %s', async (label, url) => {
      const open = jest.spyOn(Linking, 'openURL').mockResolvedValue();
      await setup();
      if (label.startsWith('Source')) await unfold('fold-about');
      const link = screen.getByRole('link', { name: label });
      await fireEvent.press(link);
      expect(open).toHaveBeenCalledWith(url);
      open.mockRestore();
    });

    it.each([
      ['Email ISGL', 'mail'],
      ['Call ISGL', 'phone'],
      ['ISGL: WhatsApp', 'chat'],
      ['ISGL: Facebook', 'group'],
      ['ISGL: Instagram', 'camera'],
      ['ISGL: YouTube', 'video'],
      ['ISGL: Website', 'globe'],
      ['Source code on GitHub', 'code'],
    ] as const)('%s has a leading %s icon and a trailing external glyph', async (label, icon) => {
      await setup();
      if (label.startsWith('Source')) await unfold('fold-about');
      const link = screen.getByRole('link', { name: label });
      const symbols = within(link).getAllByTestId('symbol', { includeHiddenElements: true });
      expect(symbols.map((el) => el.props.name)).toEqual([ICONS[icon], ICONS.external]);
    });

    it('shows the email and phone number as text', async () => {
      await setup();
      expect(screen.getByText('admin@masjidisgl.org')).toBeTruthy();
      expect(screen.getByText('(765) 233-2878')).toBeTruthy();
    });

    it('labels every link by name, each with a second line', async () => {
      await setup();
      for (const [label, detail] of [
        ['Website', 'masjidisgl.org'],
        ['Phone', '(765) 233-2878'],
        ['Instagram', '@isgllafayette'],
        ['YouTube', '@ISGL'],
        ['WhatsApp', 'Community group'],
        ['Facebook', 'ISGL\u2019s private group'],
      ] as const) {
        const row = screen.getByRole('link', {
          name: new RegExp(label === 'Phone' ? 'Call' : label, 'i'),
        });
        expect(within(row).getByText(label)).toBeTruthy();
        expect(within(row).getByText(detail)).toBeTruthy();
      }
    });

    it('does not crash when a link cannot be opened', async () => {
      const open = jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no handler'));
      await setup();
      await act(async () => {
        await fireEvent.press(screen.getByRole('link', { name: 'Call ISGL' }));
      });
      expect(screen.getByRole('link', { name: 'Call ISGL' })).toBeTruthy();
      open.mockRestore();
    });
  });

  it('explains that reminders need the phone app where they are unsupported (web)', async () => {
    (remindersSupported as jest.Mock).mockReturnValue(false);
    await setup();
    expect(screen.queryByTestId('switch-reminders')).toBeNull();
    expect(
      screen.getByText(/Prayer reminders are available in the ISGL app for iPhone and Android/),
    ).toBeTruthy();
    (remindersSupported as jest.Mock).mockReturnValue(true);
  });

  it('time-change alerts are on by default and can be turned off', async () => {
    useSettings.getState().setNotificationsEnabled(true);
    await setup();
    await unfold('fold-more');
    expect(screen.getByTestId('switch-time-changes').props.value).toBe(true);
    await fireEvent(screen.getByTestId('switch-time-changes'), 'valueChange', false);
    expect(useSettings.getState().notifications.timeChanges).toBe(false);
  });

  it('sums up what each prayer reminds of, before it is opened', async () => {
    useSettings.getState().setNotificationsEnabled(true);
    useSettings.getState().updatePrayerNotification('isha', { athan: false, iqamah: false });
    useSettings.getState().updatePrayerNotification('asr', {
      athan: true,
      athanLeadMinutes: 0,
      iqamah: true,
      iqamahLeadMinutes: 10,
    });
    await setup();
    expect(within(screen.getByTestId('fold-isha')).getByText('No reminder')).toBeTruthy();
    expect(
      within(screen.getByTestId('fold-asr')).getByText('At the Athan \u00b7 10 min before Iqamah'),
    ).toBeTruthy();
  });

  it('makes the text larger for those who ask', async () => {
    await setup();
    await fireEvent.press(screen.getByTestId('text-size-large'));
    expect(useSettings.getState().textSize).toBe('large');
  });

  describe('add to your calendar', () => {
    const options = () => screen.getByRole('button', { name: /^Calendar options/ });
    const openOptions = () => fireEvent.press(options());

    const googleFeed = async () => {
      const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
      await fireEvent.press(screen.getByRole('link', { name: 'Subscribe in Google Calendar' }));
      const url = new URL(open.mock.calls[0]![0]);
      open.mockRestore();
      return new URL(url.searchParams.get('cid')!.replace(/^webcal:/, 'https:'));
    };

    it('is available without turning reminders on, on every platform', async () => {
      (remindersSupported as jest.Mock).mockReturnValue(false);
      await setup();
      await unfold('feed');
      expect(screen.getByRole('link', { name: 'Subscribe in Google Calendar' })).toBeTruthy();
      expect(screen.getByRole('link', { name: 'Subscribe in Outlook' })).toBeTruthy();
      (remindersSupported as jest.Mock).mockReturnValue(true);
    });

    it('subscribes to a feed that follows the chosen options', async () => {
      await setup();
      await unfold('feed');
      expect((await googleFeed()).searchParams.get('p')).toBe('fajr,dhuhr,asr,maghrib,isha,jumuah');

      await openOptions();
      await fireEvent(screen.getByTestId('feed-dhuhr'), 'valueChange', false);
      await fireEvent.press(screen.getByTestId('feed-anchor-athan'));
      await fireEvent.press(screen.getByTestId('feed-before-inc'));
      await fireEvent.press(screen.getByTestId('feed-length-dec'));

      const feed = await googleFeed();
      expect(feed.origin + feed.pathname).toBe('https://isgl-prayer.web.app/api/prayer-times.ics');
      expect(Object.fromEntries(feed.searchParams)).toEqual({
        p: 'fajr,asr,maghrib,isha,jumuah',
        at: 'athan',
        before: '10',
        len: '20',
      });
    });

    it('keeps at least one prayer in the calendar', async () => {
      useSettings.getState().updateCalendarFeed({ items: ['fajr'] });
      await setup();
      await unfold('feed');
      await openOptions();
      await fireEvent(screen.getByTestId('feed-fajr'), 'valueChange', false);
      expect(useSettings.getState().calendarFeed.items).toEqual(['fajr']);
    });

    it('disables the last chosen prayer and says why', async () => {
      useSettings.getState().updateCalendarFeed({ items: ['jumuah'] });
      await setup();
      await unfold('feed');
      await openOptions();
      expect(screen.getByTestId('feed-jumuah').props.disabled).toBe(true);
      expect(screen.getByTestId('feed-fajr').props.disabled).toBeFalsy();
      expect(screen.getByText('Keep at least one')).toBeTruthy();
      expect(screen.queryByText('Replaces Dhuhr on Fridays')).toBeNull();

      await fireEvent(screen.getByTestId('feed-fajr'), 'valueChange', true);
      expect(screen.getByTestId('feed-jumuah').props.disabled).toBeFalsy();
      expect(screen.queryByText('Keep at least one')).toBeNull();
    });

    it('folds the options away behind one row, below the links', async () => {
      await setup();
      await unfold('feed');
      expect(screen.queryByTestId('feed-fajr')).toBeNull();
      expect(screen.queryByTestId('feed-before')).toBeNull();
      expect(options().props.accessibilityState).toMatchObject({ expanded: false });
      const group = within(screen.getByTestId('settings-group-calendar-feed'));
      const order = () =>
        group.getAllByTestId(/^(feed-options|feed-fajr|feed-share)$/).map((el) => el.props.testID);
      expect(order()).toEqual(['feed-share', 'feed-options']);

      await openOptions();
      expect(options().props.accessibilityState).toMatchObject({ expanded: true });
      expect(order()).toEqual(['feed-share', 'feed-options', 'feed-fajr']);
      expect(screen.getByTestId('feed-options-chevron')).toHaveStyle({
        transform: [{ rotate: '-90deg' }],
      });

      await openOptions();
      expect(screen.queryByTestId('feed-fajr')).toBeNull();
    });

    it.each([
      [{}, 'All prayers, 5 min before Iqamah, 30 min'],
      [
        { items: ['fajr', 'isha'], anchor: 'athan', minutesBefore: 0 },
        'Fajr, Isha, at the Athan, 30 min',
      ],
      [
        { items: ['jumuah'], minutesBefore: 0, durationMinutes: 45 },
        'Jumu\u2019ah, at the Iqamah, 45 min',
      ],
    ] as const)('sums up the choice %j', async (choice, summary) => {
      useSettings.getState().updateCalendarFeed(choice as never);
      await setup();
      await unfold('feed');
      expect(within(options()).getByText(summary)).toBeTruthy();
    });

    describe('the copy link', () => {
      const writeText = jest.fn();
      const clipboard = (value: unknown) =>
        Object.defineProperty(globalThis.navigator, 'clipboard', { configurable: true, value });
      let os: { restore: () => void };

      beforeEach(() => {
        jest.useFakeTimers();
        os = jest.replaceProperty(Platform, 'OS', 'web');
        writeText.mockReset().mockResolvedValue(undefined);
        clipboard({ writeText });
      });
      afterEach(() => {
        os.restore();
        clipboard(undefined);
        jest.useRealTimers();
      });

      const copy = () =>
        act(async () => {
          await fireEvent.press(screen.getByTestId('feed-share'));
        });
      const wait = (ms: number) =>
        act(async () => {
          jest.advanceTimersByTime(ms);
        });

      it('says it copied, politely, for 2 seconds', async () => {
        await setup();
        await unfold('feed');
        await copy();
        expect(writeText).toHaveBeenCalledWith(expect.stringContaining('/api/prayer-times.ics?p='));
        expect(screen.getByTestId('feed-announce')).toHaveTextContent('Link copied');
        expect(screen.getByTestId('feed-announce').props['aria-live']).toBe('polite');
        await wait(1999);
        expect(screen.getAllByText('Link copied')).toHaveLength(2); // shown and read out
        await wait(1);
        expect(screen.getByText('Copy link')).toBeTruthy();
      });

      it('starts the 2 seconds again on another copy', async () => {
        await setup();
        await unfold('feed');
        await copy();
        await wait(1500);
        await copy();
        await wait(1500);
        expect(screen.getAllByText('Link copied')).toHaveLength(2); // shown and read out
      });

      it('takes it back at once when an option changes', async () => {
        await setup();
        await unfold('feed');
        await openOptions();
        for (const change of [
          () => fireEvent(screen.getByTestId('feed-dhuhr'), 'valueChange', false),
          () => fireEvent.press(screen.getByTestId('feed-anchor-athan')),
          () => fireEvent.press(screen.getByTestId('feed-before-inc')),
          () => fireEvent.press(screen.getByTestId('feed-length-dec')),
        ]) {
          await copy();
          expect(screen.getAllByText('Link copied')).toHaveLength(2); // shown and read out
          await change();
          expect(screen.getByText('Copy link')).toBeTruthy();
        }
      });

      it('does not claim an old link was copied if an option changed meanwhile', async () => {
        let finish = () => {};
        writeText.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
        await setup();
        await unfold('feed');
        await openOptions();
        await copy();
        await fireEvent.press(screen.getByTestId('feed-anchor-athan'));
        await act(async () => finish());
        expect(screen.getByText('Copy link')).toBeTruthy();
      });

      it.each([
        ['the clipboard refuses', () => writeText.mockRejectedValue(new Error('denied'))],
        ['there is no clipboard', () => clipboard(undefined)],
      ])('says it couldn\u2019t copy when %s', async (_, arrange) => {
        arrange();
        await setup();
        await unfold('feed');
        await copy();
        expect(screen.getByTestId('feed-announce')).toHaveTextContent(
          'Couldn\u2019t copy the link',
        );
        await wait(2000);
        expect(screen.getByText('Copy link')).toBeTruthy();
      });

      it('leaves no timer behind when the screen closes', async () => {
        await setup();
        await unfold('feed');
        await copy();
        const clear = jest.spyOn(globalThis, 'clearTimeout');
        const set = jest.spyOn(globalThis, 'setTimeout');
        await screen.unmount();
        expect(clear).toHaveBeenCalled();
        expect(set.mock.calls.filter((c) => c[1] === 2000)).toEqual([]);
        clear.mockRestore();
        set.mockRestore();
      });
    });

    it('shares the link on phones, with no copy message', async () => {
      const share = jest.spyOn(Share, 'share').mockRejectedValue(new Error('closed'));
      await setup();
      await unfold('feed');
      await act(async () => {
        await fireEvent.press(screen.getByTestId('feed-share'));
      });
      expect(share).toHaveBeenCalled();
      expect(screen.getByText('Share link')).toBeTruthy();
      expect(screen.queryByText(/copy the link/)).toBeNull();
      share.mockRestore();
    });
  });
});
