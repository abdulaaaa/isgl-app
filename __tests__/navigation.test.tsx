import { renderRouter, screen } from 'expo-router/testing-library';

import RootLayout from '../src/app/_layout';
import TabsLayout from '../src/app/(tabs)/_layout';
import Today from '../src/app/(tabs)/index';
import Month from '../src/app/(tabs)/month';
import { fakeSource } from '../src/data/testUtils';
import { QueryProvider } from '../src/data/QueryProvider';
import { ThemeProvider } from '../src/ui/theme';
import Calendar from '../src/app/(tabs)/calendar';
import Settings from '../src/app/(tabs)/settings';

// Root providers are wired in a later task; give the Month screen what it needs meanwhile.
function MonthWithProviders() {
  return (
    <ThemeProvider appearance="light" skyPhase="midday">
      <QueryProvider source={fakeSource({})}>
        <Month />
      </QueryProvider>
    </ThemeProvider>
  );
}

const routes = {
  _layout: RootLayout,
  '(tabs)/_layout': TabsLayout,
  '(tabs)/index': Today,
  '(tabs)/month': MonthWithProviders,
  '(tabs)/calendar': Calendar,
  '(tabs)/settings': Settings,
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

  it.each(['/month', '/calendar', '/settings'])('routes to %s', async (path) => {
    await renderRouter(routes, { initialUrl: path });
    expect(screen).toHavePathname(path);
  });

  it('exposes the four tabs by accessible name', async () => {
    await renderRouter(routes, { initialUrl: '/' });
    for (const name of ['Today', 'Month', 'Calendar', 'Settings']) {
      expect(screen.getByRole('button', { name: new RegExp(name) })).toBeTruthy();
    }
  });
});
