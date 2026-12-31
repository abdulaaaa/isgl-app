import { useEffect, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { useReducedMotion } from './reducedMotion';
import { EASE, EXPAND_MS } from './speed';
import { useLinger } from './useLinger';

export type ExpandProps = {
  open: boolean;
  children: ReactNode;
  testID?: string;
  /** For the outside, such as margins; what is in it brings its own padding. */
  style?: StyleProp<ViewStyle>;
};

/**
 * Something that opens and closes in place, growing to the height of what is in it. Closed, its
 * children aren't mounted; closing, screen readers and taps no longer reach them.
 */
export function Expand({ open, children, testID, style }: ExpandProps) {
  const reduced = useReducedMotion();
  const mounted = useLinger(open, reduced ? 0 : EXPAND_MS);
  const height = useSharedValue(0);
  const progress = useSharedValue(open ? 1 : 0);
  useEffect(() => {
    const to = open ? 1 : 0;
    progress.value = reduced
      ? to
      : withTiming(to, { duration: EXPAND_MS, easing: Easing.bezier(...EASE) });
  }, [open, reduced, progress]);
  const grown = useAnimatedStyle(() => ({
    height: height.value * progress.value,
    opacity: progress.value,
  }));
  if (!mounted) return null;
  return (
    <Animated.View
      testID={testID}
      pointerEvents={open ? 'auto' : 'none'}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
      style={[style, { overflow: 'hidden' }, grown]}
    >
      {/* Out of the flow, so that it is measured at its full height however far it is open. */}
      <View
        style={{ position: 'absolute', left: 0, right: 0, top: 0 }}
        onLayout={(e) => {
          height.value = e.nativeEvent.layout.height;
        }}
      >
        {children}
      </View>
    </Animated.View>
  );
}
