import { render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { MASJID } from '../config/masjid';
import { ThemeProvider } from './theme';
import { TopBar } from './TopBar';

const show = () =>
  render(
    <ThemeProvider appearance="light" skyPhase="midday">
      <TopBar />
    </ThemeProvider>,
  );

describe('TopBar logo', () => {
  afterEach(() => jest.restoreAllMocks());

  it('links to the ISGL website on the web, with a full-size touch target', async () => {
    jest.replaceProperty(Platform, 'OS', 'web');
    await show();
    const link = screen.getByLabelText(`${MASJID.name} website`);
    expect(link.props.href).toBe('https://www.masjidisgl.org/index');
    expect(link).toHaveStyle({ minHeight: 44 });
    // The parent places it: left here, centred in Settings.
    expect(link).not.toHaveStyle({ alignSelf: 'flex-start' });
    expect(screen.getByTestId('top-logo')).toBeTruthy();
  });

  it.each(['ios', 'android'] as const)('is a plain image on %s', async (os) => {
    jest.replaceProperty(Platform, 'OS', os);
    await show();
    expect(screen.queryByLabelText(`${MASJID.name} website`)).toBeNull();
    expect(screen.getByTestId('top-logo')).toBeTruthy();
  });
});
