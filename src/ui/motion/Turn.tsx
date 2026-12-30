import { useEffect, type ReactNode } from 'react';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useReducedMotion } from './reducedMotion';
import { TURN_MS } from './speed';

export type TurnProps = { degrees: number; children: ReactNode; testID?: string };

/** Turns its children to an angle, for arrows that point at what they open. */
export function Turn({ degrees, children, testID }: TurnProps) {
  const reduced = useReducedMotion();
  const at = useSharedValue(degrees);
  useEffect(() => {
    at.value = reduced ? degrees : withTiming(degrees, { duration: TURN_MS });
  }, [degrees, reduced, at]);
  const turned = useAnimatedStyle(() => ({ transform: [{ rotate: `${at.value}deg` }] }));
  return (
    <Animated.View testID={testID} style={turned}>
      {children}
    </Animated.View>
  );
}
