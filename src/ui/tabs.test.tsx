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

  it('renders the tab icon in the colour the tab bar gives it', async () => {
    const Icon = tabBarIcon('calendar');
    const { getByTestId } = await render(<Icon focused color="#ff8800" size={28} />);
    const el = getByTestId('symbol', { includeHiddenElements: true });
    expect(el.props.name).toEqual(ICONS.calendar);
    expect(el.props.tintColor).toBe('#ff8800');
    expect(el.props.size).toBe(TAB_ICON_SIZE);
  });
});
