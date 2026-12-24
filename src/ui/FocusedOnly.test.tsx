import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { ScreenFocusContext } from '../hooks/useScreenFocusRefetch';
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

  it('reports each time the tab becomes focused', async () => {
    const onFocus = jest.fn();
    const tab = () => (
      <ScreenFocusContext.Provider value={onFocus}>
        <FocusedOnly>
          <Text>page</Text>
        </FocusedOnly>
      </ScreenFocusContext.Provider>
    );
    mockFocused.current = false;
    const view = await render(tab());
    expect(onFocus).not.toHaveBeenCalled();
    mockFocused.current = true;
    await view.rerender(tab());
    await view.rerender(tab());
    expect(onFocus).toHaveBeenCalledTimes(1);
    mockFocused.current = false;
    await view.rerender(tab());
    mockFocused.current = true;
    await view.rerender(tab());
    expect(onFocus).toHaveBeenCalledTimes(2);
  });
});
