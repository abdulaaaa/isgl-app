import { render, screen } from '@testing-library/react-native';
import { Platform, Text } from 'react-native';

import { light, ThemeProvider } from './theme';

jest.mock('expo-glass-effect', () => ({
  GlassView: 'GlassView',
  isLiquidGlassAvailable: () => false,
}));

// Run as web, set before Glass is loaded so any platform style chosen at import is caught.
jest.replaceProperty(Platform, 'OS', 'web');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Glass } = require('./Glass') as typeof import('./Glass');

const wrap = (ui: React.ReactNode) => (
  <ThemeProvider appearance="light" skyPhase="midday">
    {ui}
  </ThemeProvider>
);
const cardStyle = () => Object.assign({}, ...[screen.getByTestId('g').props.style].flat(3));

describe('Glass', () => {
  it('falls back to a translucent card when native glass is unavailable', async () => {
    await render(
      wrap(
        <Glass testID="g">
          <Text>hi</Text>
        </Glass>,
      ),
    );
    expect(cardStyle().backgroundColor).toBe(light.glass);
    expect(cardStyle().borderColor).toBe(light.glassBorder);
    expect(screen.getByText('hi')).toBeTruthy();
  });

  it('uses the strong fill for highlighted cards', async () => {
    await render(wrap(<Glass testID="g" strong />));
    expect(cardStyle().backgroundColor).toBe(light.glassStrong);
  });

  it('has no live backdrop blur on web, which would redraw whenever the sky moves', async () => {
    await render(wrap(<Glass testID="g" />));
    expect(cardStyle().backdropFilter).toBeUndefined();
  });
});
