import { useEffect } from 'react';
import type { ViewProps } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useReducedMotion } from './reducedMotion';

export type SlideProps = Pick<ViewProps, 'style' | 'testID' | 'pointerEvents'> & {
  /** Distance from the left. A change slides there, or jumps when reduce motion is on. */
  x: number;
  duration: number;
};

/** A box that slides sideways. Slide.web.tsx does the same with a CSS transition. */
export function Slide({ x, duration, style, ...rest }: SlideProps) {
  const reduced = useReducedMotion();
  const at = useSharedValue(x);
  useEffect(() => {
    at.value = reduced ? x : withTiming(x, { duration });
  }, [x, duration, reduced, at]);
  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: at.value }] }));
  return <Animated.View {...rest} style={[style, moved]} />;
}
