import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

import { DigitColumn, rollsUp } from '../../features/today/components/DigitColumn.web';
import { reanimatedSpies } from '../sky/testMocks';
import { Pulse } from './Pulse.web';
import { Slide } from './Slide.web';

const css = (testID: string) =>
  StyleSheet.flatten(screen.getByTestId(testID).props.style) as Record<string, unknown>;

afterEach(() => {
  reanimatedSpies.reducedMotion = false;
});

describe('Slide on web', () => {
  it('moves by a CSS transition, or at once with reduce motion on', async () => {
    await render(<Slide testID="s" x={20} duration={160} />);
    expect(css('s')).toMatchObject({
      transform: [{ translateX: 20 }],
      transitionProperty: 'transform',
      transitionDuration: '160ms',
    });
    reanimatedSpies.reducedMotion = true;
    await screen.rerender(<Slide testID="s" x={0} duration={160} />);
    expect(css('s')).toMatchObject({ transform: [{ translateX: 0 }], transitionDuration: '0ms' });
  });
});

describe('Pulse on web', () => {
  it('is still with reduce motion on', async () => {
    const tree = () => JSON.stringify(screen.toJSON());
    await render(
      <Pulse>
        <Text>a</Text>
      </Pulse>,
    );
    expect(tree()).toContain('infinite');
    reanimatedSpies.reducedMotion = true;
    await screen.rerender(
      <Pulse>
        <Text>a</Text>
      </Pulse>,
    );
    expect(tree()).not.toContain('infinite');
  });
});

describe('DigitColumn on web', () => {
  it('rolls the short way round', () => {
    expect(rollsUp(6, 7)).toBe(true);
    expect(rollsUp(9, 0)).toBe(true);
    expect(rollsUp(7, 6)).toBe(false);
    expect(rollsUp(0, 9)).toBe(false);
    expect(rollsUp(0, 5)).toBe(false); // a countdown's tens of seconds
  });

  it('shows one still digit, then the new one rolling in as the old one leaves', async () => {
    const column = (digit: number) => <DigitColumn digit={digit} height={84} style={{}} />;
    await render(column(7));
    expect(screen.getByTestId('rn-char')).toHaveTextContent('7');
    expect(css('rn-char').animationDuration).toBeUndefined();
    expect(screen.queryByTestId('rn-old')).toBeNull();

    await screen.rerender(column(6));
    expect(screen.getByTestId('rn-char')).toHaveTextContent('6');
    expect(screen.getByTestId('rn-old')).toHaveTextContent('7');
    expect(css('rn-char').animationDuration).toBe('220ms');
    // react-native-web ignores the [{ translateY }] form inside keyframes, so these must be CSS.
    expect(css('rn-char').animationKeyframes).toEqual({
      from: { transform: 'translateY(-100%)' },
      to: { transform: 'translateY(0%)' },
    });

    await screen.rerender(column(5));
    expect(screen.getByTestId('rn-char')).toHaveTextContent('5');
    expect(screen.getByTestId('rn-old')).toHaveTextContent('6');
  });
});
