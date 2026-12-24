import { render } from '@testing-library/react-native';

import { ICONS } from './Icon';
import { TAB_ICON_SIZE, TABS, tabBarIcon } from './tabs';

jest.mock('expo-symbols', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: MockView } = require('react-native');
  return {
    SymbolView: (props: object) => <MockView testID="symbol" {...props} />,
  };
});

describe('tabs', () => {
  it('lists the four tabs in order, each with its own icon', () => {
    expect(TABS.map((t) => [t.name, t.title, t.icon])).toEqual([
      ['index', 'Today', 'today'],
      ['month', 'Month', 'month'],
      ['calendar', 'Calendar', 'calendar'],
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
});
