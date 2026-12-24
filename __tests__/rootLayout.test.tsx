import { Slot } from 'expo-router';
import { renderRouter, screen } from 'expo-router/testing-library';
import { Text } from 'react-native';

import RootLayout from '../src/app/_layout';

/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('@shopify/react-native-skia', () => require('../src/ui/sky/testMocks').skiaMock());
jest.mock('react-native-reanimated', () => require('../src/ui/sky/testMocks').reanimatedMock());
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);
/* eslint-enable @typescript-eslint/no-require-imports */

const mockHide = jest.fn();
jest.mock('../src/ui/splash', () => ({ hideSplash: () => mockHide() }));

const mockUseFonts = jest.fn();
jest.mock('expo-font', () => ({ useFonts: (...a: unknown[]) => mockUseFonts(...a) }));

const routes = {
  _layout: RootLayout,
  '(tabs)/_layout': () => <Slot />,
  '(tabs)/index': () => <Text>home</Text>,
  jumuah: () => <Text>jumuah</Text>,
};

describe('root layout', () => {
  beforeEach(() => mockHide.mockClear());

  it('stays behind the splash until fonts are loaded', async () => {
    mockUseFonts.mockReturnValue([false, null]);
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen.queryByText('home')).toBeNull();
    expect(mockHide).not.toHaveBeenCalled();
  });

  it('renders the app once fonts are loaded', async () => {
    mockUseFonts.mockReturnValue([true, null]);
    await renderRouter(routes, { initialUrl: '/' });
    expect(await screen.findByText('home')).toBeTruthy();
    expect(mockHide).toHaveBeenCalledTimes(1);
  });

  it('renders anyway if the fonts fail to load', async () => {
    mockUseFonts.mockReturnValue([false, new Error('nope')]);
    await renderRouter(routes, { initialUrl: '/' });
    expect(await screen.findByText('home')).toBeTruthy();
    expect(mockHide).toHaveBeenCalledTimes(1);
  });
});
