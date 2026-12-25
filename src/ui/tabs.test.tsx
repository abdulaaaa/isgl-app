import { render } from '@testing-library/react-native';

import { ICONS } from './Icon';
import {
  TAB_BAR_HEIGHT,
  TAB_ICON_SIZE,
  TABS,
  tabBarClearance,
  tabBarIcon,
  barSideInset,
  tabBarScreenOptions,
} from './tabs';
import { light, tokens } from './theme';

jest.mock('expo-symbols', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: MockView } = require('react-native');
  return {
    SymbolView: (props: object) => <MockView testID="symbol" {...props} />,
  };
});

describe('tabs', () => {
  it('lists the five tabs in order, each with its own icon', () => {
    expect(TABS.map((t) => [t.name, t.title, t.icon])).toEqual([
      ['index', 'Today', 'today'],
      ['month', 'Month', 'month'],
      ['calendar', 'Calendar', 'calendar'],
      ['access', 'Services', 'services'],
      ['settings', 'Settings', 'settings'],
    ]);
  });

  it.each(TABS.map((t) => [t.title, t.icon] as const))(
    'renders the %s icon in the active and inactive tint',
    async (_title, icon) => {
      const TabIcon = tabBarIcon(icon);
      for (const [focused, color] of [
        [true, '#ff8800'],
        [false, '#778899'],
      ] as const) {
        const { getByTestId, unmount } = await render(
          <TabIcon focused={focused} color={color} size={28} />,
        );
        const el = getByTestId('symbol', { includeHiddenElements: true });
        expect(el.props.name).toEqual(ICONS[icon]);
        expect(el.props.tintColor).toBe(color);
        expect(el.props.size).toBe(TAB_ICON_SIZE);
        await unmount();
      }
    },
  );

  it('floats as a glass pill above the bottom inset', () => {
    const o = tabBarScreenOptions(light, tokens, 34);
    expect(o.tabBarStyle).toMatchObject({
      position: 'absolute',
      bottom: 34,
      height: TAB_BAR_HEIGHT,
      borderRadius: tokens.radii.pill,
      borderTopWidth: 0,
      backgroundColor: light.glass,
      borderColor: light.glassBorder,
    });
    expect(o.tabBarActiveTintColor).toBe(light.accent);
    expect(o.tabBarInactiveTintColor).toBe(light.inkMuted);
  });

  it('keeps clearance above the bar even without a bottom inset', () => {
    expect(tabBarClearance(0)).toBeGreaterThan(TAB_BAR_HEIGHT);
    expect(tabBarClearance(34)).toBeGreaterThan(tabBarClearance(0));
  });
});

describe('tab bar on wide screens', () => {
  it('keeps a 16 px margin on phones and centres a 560 px bar on wide screens', () => {
    expect(barSideInset(390)).toBe(16);
    expect(barSideInset(1440)).toBe(440);
    const o = tabBarScreenOptions(light, tokens, 0, 1440);
    expect(o.tabBarStyle).toMatchObject({ left: 440, right: 440 });
  });
});

describe('tab labels on the narrowest phones', () => {
  // Widest label, "Calendar" in Plus Jakarta Sans SemiBold 11 px.
  const WIDEST = 48.5;
  // The navigator pads each tab by 5 px on both sides.
  const ITEM_PADDING = 10;

  it.each([320, 360, 390])('leaves room for every label at %d px', (width) => {
    const o = tabBarScreenOptions(light, tokens, 0, width);
    const bar = o.tabBarStyle as { left: number; paddingHorizontal: number; borderWidth: number };
    const item = o.tabBarItemStyle as { marginHorizontal: number };
    const slot = (width - 2 * (bar.left + bar.paddingHorizontal + bar.borderWidth)) / TABS.length;
    expect(slot - 2 * item.marginHorizontal - ITEM_PADDING).toBeGreaterThanOrEqual(WIDEST);
  });

  it('keeps the labels at one size so the bar never cuts them off', () => {
    expect(tabBarScreenOptions(light, tokens, 0, 320).tabBarAllowFontScaling).toBe(false);
  });
});
