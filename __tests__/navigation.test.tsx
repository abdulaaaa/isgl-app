import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import { Dimensions } from 'react-native';

import RootLayout from '../src/app/_layout';
import TabsLayout from '../src/app/(tabs)/_layout';
import Today from '../src/app/(tabs)/index';
import Month from '../src/app/month';
import Calendar from '../src/app/(tabs)/calendar';
import Settings from '../src/app/(tabs)/settings';
import Access from '../src/app/(tabs)/access';

/* eslint-disable @typescript-eslint/no-require-imports */
// expo-router's testing library installs its own Reanimated stub, so stub the Skia views instead.
jest.mock('../src/ui/sky/Sky', () => ({ Sky: () => null }));
jest.mock('../src/hooks/useWeather', () => ({ useWeather: () => null }));
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);
/* eslint-enable @typescript-eslint/no-require-imports */
jest.mock('../src/auth', () => ({
  useAuth: () => ({ status: 'signedOut' }),
  preloadAuth: () => Promise.resolve(),
  signInAvailability: () => 'ready',
  onSignedOut: () => () => undefined,
}));
jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));

const routes = {
  _layout: RootLayout,
  '(tabs)/_layout': TabsLayout,
  '(tabs)/index': Today,
  month: Month,
  '(tabs)/calendar': Calendar,
  '(tabs)/settings': Settings,
  '(tabs)/access': Access,
};

jest.mock('@react-native-community/netinfo', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

describe('navigation shell', () => {
  it('opens on the Today tab', async () => {
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen).toHavePathname('/');
  });

  it.each(['/month', '/calendar', '/access', '/settings'])('routes to %s', async (path) => {
    await renderRouter(routes, { initialUrl: path });
    expect(screen).toHavePathname(path);
  });

  it('names every tab, and goes to the one that is tapped', async () => {
    await renderRouter(routes, { initialUrl: '/' });
    for (const [name, path] of [
      ['Calendar', '/calendar'],
      ['Services', '/access'],
      ['Settings', '/settings'],
      ['Today', '/'],
    ] as const) {
      await fireEvent.press(screen.getByRole('tab', { name }));
      expect(screen).toHavePathname(path);
      expect(screen.getByRole('tab', { name })).toBeSelected();
    }
  });

  it('goes to the page that a swipe comes to rest on', async () => {
    await renderRouter(routes, { initialUrl: '/calendar' });
    const { width } = Dimensions.get('window');
    const swipeTo = (page: number) =>
      act(async () => {
        await fireEvent(screen.getByTestId('pager'), 'momentumScrollEnd', {
          nativeEvent: { contentOffset: { x: page * width, y: 0 } },
        });
      });
    await swipeTo(2);
    expect(screen).toHavePathname('/access');
    await swipeTo(1);
    expect(screen).toHavePathname('/calendar');
    await swipeTo(0);
    expect(screen).toHavePathname('/');
  });
});
