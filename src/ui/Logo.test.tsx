import { render, screen } from '@testing-library/react-native';

import { Logo, LOGO_ASPECT } from './Logo';
import { ThemeProvider } from './theme';

const wrap = (scheme: 'light' | 'dark', ui: React.ReactNode) => (
  <ThemeProvider appearance={scheme} skyPhase="midday">
    {ui}
  </ThemeProvider>
);

describe('Logo', () => {
  it('is labelled and keeps the artwork proportions', async () => {
    await render(wrap('light', <Logo testID="logo" height={30} />));
    const img = screen.getByLabelText('Islamic Society of Greater Lafayette logo');
    expect(img.props.style).toMatchObject({ height: 30, width: 30 * LOGO_ASPECT.mark });
  });

  it('uses the white artwork on dark skies and the colour one on light skies', async () => {
    await render(wrap('light', <Logo testID="logo" variant="full" height={40} />));
    const lightSrc = screen.getByTestId('logo').props.source;
    await render(wrap('dark', <Logo testID="logo" variant="full" height={40} />));
    const darkSrc = screen.getByTestId('logo').props.source;
    expect(lightSrc).not.toEqual(darkSrc);
  });
});
