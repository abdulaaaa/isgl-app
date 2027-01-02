import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import * as mockReactNative from 'react-native';

import { ICONS } from './Icon';
import {
  barSideInset,
  TAB_BAR_HEIGHT,
  TAB_ICON_SIZE,
  TabBar,
  tabBarClearance,
  TABS,
  tabWidth,
} from './tabs';
import { light, ThemeProvider, tokens } from './theme';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('expo-symbols', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: MockView } = require('react-native');
  return {
    SymbolView: (props: object) => <MockView testID="symbol" {...props} />,
  };
});

const position = (value: number) => ({ value }) as never;

const show = (index: number, onPress = jest.fn(), at = index) =>
  render(
    <ThemeProvider appearance="light" skyPhase="midday">
      <TabBar index={index} position={position(at)} onPress={onPress} />
    </ThemeProvider>,
  );

const style = (testID: string) =>
  StyleSheet.flatten(screen.getByTestId(testID, { includeHiddenElements: true }).props.style);

describe('tab bar', () => {
  it('has four tabs, in the order they are swiped through', () => {
    expect(TABS.map((t) => [t.name, t.title, t.icon])).toEqual([
      ['index', 'Today', 'today'],
      ['calendar', 'Calendar', 'calendar'],
      ['access', 'Services', 'services'],
      ['settings', 'Settings', 'settings'],
    ]);
  });

  it('draws the icon of each tab, the one in view in the accent colour', async () => {
    await show(1);
    for (const [i, tab] of TABS.entries()) {
      const button = screen.getByRole('tab', { name: tab.title });
      const icon = within(button).getByTestId('symbol', { includeHiddenElements: true });
      expect(icon.props).toMatchObject({
        name: ICONS[tab.icon],
        size: TAB_ICON_SIZE,
        tintColor: i === 1 ? light.accent : light.inkMuted,
      });
      // Said as well, not only shown by colour.
      expect(button.props['aria-selected'] ?? button.props.accessibilityState?.selected).toBe(
        i === 1,
      );
    }
  });

  it('says which tab was tapped', async () => {
    const onPress = jest.fn();
    await show(0, onPress);
    await fireEvent.press(screen.getByRole('tab', { name: 'Settings' }));
    expect(onPress).toHaveBeenCalledWith(3);
  });

  it('turns to a tab as soon as it is touched on the web, and only when tapped in the app', async () => {
    const onPress = jest.fn();
    await show(0, onPress);
    await fireEvent(screen.getByRole('tab', { name: 'Settings' }), 'pressIn', {});
    expect(onPress).not.toHaveBeenCalled();

    const os = jest.replaceProperty(mockReactNative.Platform, 'OS', 'web');
    try {
      await show(0, onPress);
      await fireEvent(screen.getAllByRole('tab', { name: 'Settings' }).at(-1)!, 'pressIn', {});
      expect(onPress).toHaveBeenCalledWith(3);
    } finally {
      os.restore();
    }
  });

  it('moves its highlight along with the pages, half way through a swipe too', async () => {
    const step = tabWidth(mockReactNative.Dimensions.get('window').width, tokens.hairline);
    await show(1, jest.fn(), 1.5);
    expect(style('pager-indicator')).toMatchObject({ transform: [{ translateX: 1.5 * step }] });
  });

  it('floats as a glass pill above the bottom inset', async () => {
    await show(0);
    expect(style('tab-bar')).toMatchObject({
      position: 'absolute',
      bottom: 34,
      height: TAB_BAR_HEIGHT,
      borderRadius: tokens.radii.pill,
      backgroundColor: light.glassStrong,
    });
  });

  it('keeps clearance above the bar even without a bottom inset', () => {
    expect(tabBarClearance(0)).toBeGreaterThan(TAB_BAR_HEIGHT);
    expect(tabBarClearance(34)).toBeGreaterThan(tabBarClearance(0));
  });

  it('keeps a margin on phones and centres a 560 px bar on wide screens', () => {
    expect(barSideInset(390)).toBe(16);
    expect(barSideInset(320)).toBe(8);
    expect(barSideInset(1440)).toBe(440);
  });

  // Widest label, "Calendar" in Plus Jakarta Sans SemiBold 14 px.
  it.each([320, 360, 390])('leaves room for every label at %d px', (width) => {
    expect(tabWidth(width, tokens.hairline)).toBeGreaterThanOrEqual(62 + 4);
  });

  it('keeps the labels at one size so the bar never cuts them off', async () => {
    await show(0);
    expect(screen.getByText('Calendar').props.allowFontScaling).toBe(false);
  });
});
