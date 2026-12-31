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
    expect(screen.getByTestId('p').props.children).toBe(`${light.name}|44|19`);
  });
  it('dark -> dark palette', async () => {
    await renderWith('dark');
    expect(screen.getByTestId('p').props.children).toBe(`${dark.name}|44|19`);
  });
  it('auto -> sky palette for phase', async () => {
    await renderWith('auto');
    expect(screen.getByTestId('p').props.children).toBe(`${skyPalettes.sunset.name}|44|19`);
  });
  it('can show everything larger, for people who find the text hard to read', async () => {
    await render(
      <ThemeProvider appearance="light" skyPhase="sunset" textSize="large">
        <Probe />
      </ThemeProvider>,
    );
    const size = Number(String(screen.getByTestId('p').props.children).split('|')[2]);
    expect(size).toBeGreaterThan(19);
  });
});
