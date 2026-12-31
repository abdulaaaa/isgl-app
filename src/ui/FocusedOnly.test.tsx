import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { ScreenFocusContext } from '../hooks/useScreenFocusRefetch';
import { FocusedOnly } from './FocusedOnly';

const mockFocused = { current: true };
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused.current }));

describe('FocusedOnly', () => {
  it('lets screen readers into the tab in view', async () => {
    mockFocused.current = true;
    await render(
      <FocusedOnly>
        <Text>page</Text>
      </FocusedOnly>,
    );
    expect(screen.getByText('page')).toBeTruthy();
  });

  it('keeps them out of the tabs beside it, which are drawn ready for a swipe', async () => {
    mockFocused.current = false;
    await render(
      <FocusedOnly>
        <Text>page</Text>
      </FocusedOnly>,
    );
    expect(screen.queryByText('page')).toBeNull();
    expect(screen.getByText('page', { includeHiddenElements: true })).toBeTruthy();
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
