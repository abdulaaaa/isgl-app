import { View, type ViewStyle } from 'react-native';

import { useReducedMotion } from './reducedMotion';
import type { SlideProps } from './Slide';

export function Slide({ x, duration, style, ...rest }: SlideProps) {
  const reduced = useReducedMotion();
  // CSS properties that react-native-web passes through; React Native's types don't list them.
  const transition = {
    transitionProperty: 'transform',
    transitionDuration: reduced ? '0ms' : `${duration}ms`,
    transitionTimingFunction: 'ease-in-out',
  } as ViewStyle;
  return <View {...rest} style={[style, transition, { transform: [{ translateX: x }] }]} />;
}
