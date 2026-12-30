import type { ComponentProps } from 'react';
import {
  Pressable,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { useReducedMotion } from './reducedMotion';

export type PressProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  /** How far it sinks: 1 is not at all. Wide rows sink less, or their edges would visibly jump. */
  sink?: number;
  ref?: ComponentProps<typeof Pressable>['ref'];
};

const SPRING = { stiffness: 420, damping: 24, mass: 0.6 };
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Anything that can be tapped. It sinks a little under the finger and springs back. */
export function Press({ style, sink = 0.97, onPressIn, onPressOut, ...rest }: PressProps) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const sunk = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e: GestureResponderEvent) => {
        if (!reduced) scale.set(withSpring(sink, SPRING));
        onPressIn?.(e);
      }}
      onPressOut={(e: GestureResponderEvent) => {
        scale.set(reduced ? 1 : withSpring(1, SPRING));
        onPressOut?.(e);
      }}
      style={[style, sunk]}
    />
  );
}
