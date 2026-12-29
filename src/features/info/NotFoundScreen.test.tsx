import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { fakeSource, wrapper } from '../../data/testUtils';
import { ThemeProvider } from '../../ui/theme';
import NotFoundScreen from './NotFoundScreen';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@react-native-community/netinfo', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);
jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));

it('says the page is missing and leads back into the app', async () => {
  const { W } = wrapper(fakeSource({}));
  await render(
    <ThemeProvider appearance="light" skyPhase="midday">
      <W>
        <NotFoundScreen />
      </W>
    </ThemeProvider>,
  );
  expect(screen.getByText('Page not found')).toBeTruthy();
  await fireEvent.press(screen.getByText('See prayer times'));
  expect(router.replace).toHaveBeenLastCalledWith('/');
  await fireEvent.press(screen.getByText('Open Services'));
  expect(router.replace).toHaveBeenLastCalledWith('/access');
});
