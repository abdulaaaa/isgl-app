import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ScreenHeader } from './ScreenHeader';
import { ThemeProvider, type } from './theme';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const wrap = (ui: React.ReactNode) => (
  <SafeAreaProvider initialMetrics={METRICS}>
    <ThemeProvider appearance="dark" skyPhase="night">
      {ui}
    </ThemeProvider>
  </SafeAreaProvider>
);
const flat = (style: unknown) => Object.assign({}, ...[style].flat(5).filter(Boolean));

describe('ScreenHeader', () => {
  it("matches Today's format: logo row, overline, then a display-size title", async () => {
    await render(wrap(<ScreenHeader overline="Timetable" title="December 2026" />));
    expect(screen.getByTestId('top-logo')).toBeTruthy();
    expect(screen.getByText('Timetable')).toBeTruthy();
    const title = screen.getByRole('header', { name: 'December 2026' });
    expect(flat(title.props.style).fontSize).toBe(type.display.fontSize);
  });

  it('drops the logo row under a back bar', async () => {
    await render(wrap(<ScreenHeader inset={false} title="Day" />));
    expect(screen.queryByTestId('top-logo')).toBeNull();
  });
});
