import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { ScreenBackground } from './ScreenBackground';
import { ThemeProvider } from './theme';

jest.mock('../hooks/useWeather', () => ({ useWeather: () => null }));
jest.mock('../hooks/useSkyState', () => ({ useSkyState: () => ({ mocked: true }) }));
jest.mock('./sky/SkyBackdrop', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return {
    SkyBackdrop: ({ quiet }: { quiet?: boolean }) => (
      <View testID={quiet ? 'sky-backdrop' : 'bright-sky'} />
    ),
  };
});

const wrap = (ui: React.ReactNode) => (
  <ThemeProvider appearance="light" skyPhase="midday">
    {ui}
  </ThemeProvider>
);

const flat = (style: unknown) => Object.assign({}, ...[style].flat(5).filter(Boolean));

describe('ScreenBackground', () => {
  it('is transparent on tab pages, so the shared sky shows through', async () => {
    await render(
      wrap(
        <ScreenBackground>
          <Text>content</Text>
        </ScreenBackground>,
      ),
    );
    expect(screen.getByText('content')).toBeTruthy();
    expect(screen.queryByTestId('sky-backdrop', { includeHiddenElements: true })).toBeNull();
    const root = screen.toJSON() as unknown as { props: { style: unknown } };
    expect(flat(root.props.style).backgroundColor).toBe('transparent');
  });

  it('draws the same living sky itself on pages pushed over the tabs', async () => {
    await render(
      wrap(
        <ScreenBackground sky>
          <Text>content</Text>
        </ScreenBackground>,
      ),
    );
    expect(screen.getByTestId('sky-backdrop', { includeHiddenElements: true })).toBeTruthy();
    const bg = screen.getByTestId('screen-background', { includeHiddenElements: true });
    expect(bg.props.pointerEvents).toBe('none');
  });

  it('centres content in a phone-width column on wide screens', async () => {
    await render(
      wrap(
        <ScreenBackground>
          <Text>content</Text>
        </ScreenBackground>,
      ),
    );
    const column = screen.getByTestId('screen-column');
    expect(flat(column.props.style)).toMatchObject({ maxWidth: 560, alignSelf: 'center' });
  });
});
