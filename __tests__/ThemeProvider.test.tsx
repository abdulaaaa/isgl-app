import { Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import {
  ThemeProvider,
  useTheme,
  dark,
  light,
  skyPalettes,
  type Appearance,
} from '../src/ui/theme';

function Probe() {
  const { palette, tokens, type } = useTheme();
  return <Text testID="p">{`${palette.name}|${tokens.minTouchTarget}|${type.body.fontSize}`}</Text>;
}

const renderWith = (appearance: Appearance) =>
  render(
    <ThemeProvider appearance={appearance} skyPhase="sunset" systemScheme="dark">
      <Probe />
    </ThemeProvider>,
  );

describe('ThemeProvider', () => {
  it('light -> light palette', async () => {
    await renderWith('light');
    expect(screen.getByTestId('p').props.children).toBe(`${light.name}|44|17`);
  });
  it('dark -> dark palette', async () => {
    await renderWith('dark');
    expect(screen.getByTestId('p').props.children).toBe(`${dark.name}|44|17`);
  });
  it('auto -> sky palette for phase', async () => {
    await renderWith('auto');
    expect(screen.getByTestId('p').props.children).toBe(`${skyPalettes.sunset.name}|44|17`);
  });
});
