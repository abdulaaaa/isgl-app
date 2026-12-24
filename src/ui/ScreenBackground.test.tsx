import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import type { ReactTestRendererJSON } from 'react-test-renderer';

import { ScreenBackground } from './ScreenBackground';
import { light, ThemeProvider } from './theme';

type Json = ReactTestRendererJSON | ReactTestRendererJSON[] | null;

function find(node: Json, type: string): ReactTestRendererJSON | undefined {
  if (!node) return undefined;
  if (Array.isArray(node)) return node.map((n) => find(n, type)).find(Boolean);
  if (node.type === type) return node;
  return (node.children ?? [])
    .map((c) => (typeof c === 'string' ? undefined : find(c, type)))
    .find(Boolean);
}

describe('ScreenBackground', () => {
  it('draws the sky gradient behind its children, hidden from accessibility', async () => {
    await render(
      <ThemeProvider appearance="light" skyPhase="midday">
        <ScreenBackground>
          <Text>content</Text>
        </ScreenBackground>
      </ThemeProvider>,
    );
    const bg = screen.getByTestId('screen-background', { includeHiddenElements: true });
    expect(bg.props.pointerEvents).toBe('none');
    expect(bg.props.accessibilityElementsHidden).toBe(true);
    const gradient = find(screen.toJSON(), 'SkiaLinearGradient');
    expect(gradient?.props.colors).toEqual([light.skyTop, light.skyBottom, light.background]);
    expect(screen.getByText('content')).toBeTruthy();
    // The backdrop comes before the content, so the content paints on top of it.
    const root = screen.toJSON() as ReactTestRendererJSON;
    const order = (root.children ?? []).map((c) => (typeof c === 'string' ? c : c.type));
    expect(order).toEqual(['View', 'Text']);
  });
});
