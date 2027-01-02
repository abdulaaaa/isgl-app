import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

import { reanimatedSpies } from '../sky/testMocks';
import { Expand } from './Expand';
import { Expand as WebExpand } from './Expand.web';
import { Press } from './Press';
import { Press as WebPress } from './Press.web';
import { EXPAND_MS } from './speed';

const scaleOf = (testID: string) =>
  (
    StyleSheet.flatten(screen.getByTestId(testID).props.style) as {
      transform?: { scale: number }[];
    }
  ).transform?.[0]?.scale ?? 1;

const wait = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  reanimatedSpies.reducedMotion = false;
});

describe.each([
  ['phones', Expand],
  ['the web', WebExpand],
])('Expand on %s', (_, Part) => {
  const panel = (open: boolean) => (
    <Part open={open} testID="panel">
      <Text>inside</Text>
    </Part>
  );
  const there = () => screen.queryByText('inside', { includeHiddenElements: true });

  it('has nothing in it until it is opened', async () => {
    await render(panel(false));
    expect(there()).toBeNull();
    await screen.rerender(panel(true));
    expect(screen.getByText('inside')).toBeTruthy();
  });

  it('is out of reach at once when closed, and gone when it has finished closing', async () => {
    await render(panel(true));
    await screen.rerender(panel(false));
    expect(screen.queryByText('inside')).toBeNull();
    expect(there()).toBeTruthy();
    await wait(EXPAND_MS);
    expect(there()).toBeNull();
  });

  it('stays when opened again while closing', async () => {
    await render(panel(true));
    await screen.rerender(panel(false));
    await wait(EXPAND_MS / 2);
    await screen.rerender(panel(true));
    await wait(EXPAND_MS * 2);
    expect(screen.getByText('inside')).toBeTruthy();
  });

  it('closes without delay with reduce motion on', async () => {
    reanimatedSpies.reducedMotion = true;
    await render(panel(true));
    await screen.rerender(panel(false));
    await wait(0);
    expect(there()).toBeNull();
  });
});

describe('Press on the web', () => {
  const button = (onPress = jest.fn()) => (
    <WebPress testID="b" onPress={onPress} style={{ height: 44 }}>
      <Text>tap</Text>
    </WebPress>
  );

  it('sinks under the finger long enough to be seen, then comes back', async () => {
    await render(button());
    await fireEvent(screen.getByTestId('b'), 'pressIn', {});
    expect(scaleOf('b')).toBeLessThan(1);
    await fireEvent(screen.getByTestId('b'), 'pressOut', {});
    expect(scaleOf('b')).toBeLessThan(1);
    await wait(200);
    expect(scaleOf('b')).toBe(1);
  });

  it('stays still with reduce motion on, and still works', async () => {
    reanimatedSpies.reducedMotion = true;
    const onPress = jest.fn();
    await render(button(onPress));
    await fireEvent(screen.getByTestId('b'), 'pressIn', {});
    expect(scaleOf('b')).toBe(1);
    await fireEvent.press(screen.getByTestId('b'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('Press on phones', () => {
  it('passes presses on and keeps its own style', async () => {
    const onPress = jest.fn();
    const onPressIn = jest.fn();
    await render(
      <Press testID="b" onPress={onPress} onPressIn={onPressIn} style={{ height: 44 }}>
        <Text>tap</Text>
      </Press>,
    );
    expect(screen.getByTestId('b')).toHaveStyle({ height: 44 });
    await fireEvent(screen.getByTestId('b'), 'pressIn', {});
    expect(onPressIn).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByTestId('b'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('Press on the web', () => {
  it('answers a finger at once, and a slow tap never selects text instead', async () => {
    await render(<WebPress testID="p" onPress={jest.fn()} style={{ width: 5 }} />);
    const pressable = screen.getByTestId('p');
    expect(StyleSheet.flatten(pressable.props.style)).toMatchObject({
      userSelect: 'none',
      width: 5,
    });
    await fireEvent(pressable, 'pressIn', {});
    const down = StyleSheet.flatten(screen.getByTestId('p').props.style) as Record<string, unknown>;
    expect(down.transitionDuration).toBe('60ms');
  });
});
