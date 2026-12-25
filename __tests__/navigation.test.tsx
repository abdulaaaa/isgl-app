import { renderRouter, screen } from 'expo-router/testing-library';

import RootLayout from '../src/app/_layout';
import TabsLayout from '../src/app/(tabs)/_layout';
import Today from '../src/app/(tabs)/index';
import Month from '../src/app/(tabs)/month';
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
  '(tabs)/month': Month,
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

  it('exposes the five tabs by accessible name', async () => {
    await renderRouter(routes, { initialUrl: '/' });
    for (const name of ['Today', 'Month', 'Calendar', 'Services', 'Settings']) {
      expect(screen.getByRole('button', { name: new RegExp(name) })).toBeTruthy();
    }
  });
});
