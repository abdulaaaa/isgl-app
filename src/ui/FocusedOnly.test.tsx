import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { FocusedOnly } from './FocusedOnly';

const mockFocused = { current: true };
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused.current }));

const display = () =>
  Object.assign(
    {},
    ...[screen.getByTestId('focus-gate', { includeHiddenElements: true }).props.style].flat(),
  ).display;

describe('FocusedOnly', () => {
  it('shows the focused tab', async () => {
    mockFocused.current = true;
    await render(
      <FocusedOnly>
        <Text>page</Text>
      </FocusedOnly>,
    );
    expect(display()).toBe('flex');
  });

  it('hides a tab you have left, so it cannot show through the transparent current one', async () => {
    mockFocused.current = false;
    await render(
      <FocusedOnly>
        <Text>page</Text>
      </FocusedOnly>,
    );
    expect(display()).toBe('none');
  });
});
