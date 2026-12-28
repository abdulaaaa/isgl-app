import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { useReducedMotion } from './reducedMotion';

export function Pulse({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  return <View style={reduced ? null : styles.pulse}>{children}</View>;
}

// react-native-web turns keyframes into CSS only inside StyleSheet.create.
const styles = StyleSheet.create({
  pulse: {
    animationKeyframes: { from: { opacity: 1 }, to: { opacity: 0.5 } },
    animationDuration: '800ms',
    animationDirection: 'alternate',
    animationIterationCount: 'infinite',
    animationTimingFunction: 'ease-in-out',
  } as ViewStyle,
});
