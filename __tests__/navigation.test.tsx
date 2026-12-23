import { renderRouter, screen } from 'expo-router/testing-library';

import RootLayout from '../src/app/_layout';
import TabsLayout from '../src/app/(tabs)/_layout';
import Today from '../src/app/(tabs)/index';
import Month from '../src/app/(tabs)/month';
import Calendar from '../src/app/(tabs)/calendar';
import Settings from '../src/app/(tabs)/settings';

const routes = {
  _layout: RootLayout,
  '(tabs)/_layout': TabsLayout,
  '(tabs)/index': Today,
  '(tabs)/month': Month,
  '(tabs)/calendar': Calendar,
  '(tabs)/settings': Settings,
};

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
