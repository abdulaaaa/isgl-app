import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { Glass } from './Glass';
import { light, ThemeProvider } from './theme';

jest.mock('expo-glass-effect', () => ({
  GlassView: 'GlassView',
  isLiquidGlassAvailable: () => false,
}));

const wrap = (ui: React.ReactNode) => (
  <ThemeProvider appearance="light" skyPhase="midday">
    {ui}
  </ThemeProvider>
);

describe('Glass', () => {
  it('falls back to a translucent card when native glass is unavailable', async () => {
    await render(
      wrap(
        <Glass testID="g">
          <Text>hi</Text>
        </Glass>,
      ),
    );
    const style = Object.assign({}, ...[screen.getByTestId('g').props.style].flat(3));
    expect(style.backgroundColor).toBe(light.glass);
    expect(style.borderColor).toBe(light.glassBorder);
    expect(screen.getByText('hi')).toBeTruthy();
  });

  it('uses the strong fill for highlighted cards', async () => {
    await render(wrap(<Glass testID="g" strong />));
    const style = Object.assign({}, ...[screen.getByTestId('g').props.style].flat(3));
    expect(style.backgroundColor).toBe(light.glassStrong);
  });
});
