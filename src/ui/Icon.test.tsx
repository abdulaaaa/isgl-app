import { render } from '@testing-library/react-native';

import { ICONS, Icon, type IconName } from './Icon';

jest.mock('expo-symbols', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: MockView } = require('react-native');
  return {
    SymbolView: (props: object) => <MockView testID="symbol" {...props} />,
  };
});

describe('Icon', () => {
  it('renders the symbol with size and tint, hidden from accessibility', async () => {
    const { getByTestId } = await render(<Icon name="settings" size={30} color="#123456" />);
    const el = getByTestId('symbol', { includeHiddenElements: true });
    expect(el.props.name).toEqual(ICONS.settings);
    expect(el.props.size).toBe(30);
    expect(el.props.tintColor).toBe('#123456');
    expect(el.props.style).toEqual({ width: 30, height: 30 });
    expect(el.props.accessibilityElementsHidden).toBe(true);
    expect(el.props.importantForAccessibility).toBe('no-hide-descendants');
  });

  it('defaults to size 22', async () => {
    const { getByTestId } = await render(<Icon name="mail" color="#000" />);
    expect(getByTestId('symbol', { includeHiddenElements: true }).props.size).toBe(22);
  });

  it('has ios, android and web names for every icon', async () => {
    for (const name of Object.keys(ICONS) as IconName[]) {
      for (const p of ['ios', 'android', 'web'] as const) {
        expect(ICONS[name][p]).toEqual(expect.any(String));
        expect(ICONS[name][p].length).toBeGreaterThan(0);
      }
    }
    expect(Object.keys(ICONS)).toHaveLength(36);
  });
});
