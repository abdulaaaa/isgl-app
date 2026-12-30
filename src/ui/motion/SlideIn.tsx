import { useEffect, useRef } from 'react';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { useReducedMotion } from './reducedMotion';
import { SLIDE_IN_PX, type SlideInProps } from './SlideIn.shared';
import { EASE, EXPAND_MS } from './speed';

/** Content that is swapped for the next or previous one, such as a day or a month. */
export function SlideIn({ id, direction, fill = false, children }: SlideInProps) {
  const reduced = useReducedMotion();
  const left = useSharedValue(0);
  const last = useRef(id);
  useEffect(() => {
    if (last.current === id) return;
    last.current = id;
    if (reduced || direction === 0) return;
    left.value = direction;
    left.value = withTiming(0, { duration: EXPAND_MS, easing: Easing.bezier(...EASE) });
  }, [id, direction, reduced, left]);
  const moved = useAnimatedStyle(() => ({
    opacity: 1 - Math.abs(left.value),
    transform: [{ translateX: left.value * SLIDE_IN_PX }],
  }));
  return <Animated.View style={[fill ? { flex: 1 } : null, moved]}>{children}</Animated.View>;
}
