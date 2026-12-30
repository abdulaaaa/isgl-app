import { View, type ViewStyle } from 'react-native';

import { useReducedMotion } from './reducedMotion';
import { CSS_EASE, TURN_MS } from './speed';
import type { TurnProps } from './Turn';

export function Turn({ degrees, children, testID }: TurnProps) {
  const reduced = useReducedMotion();
  const transition = {
    transitionProperty: 'transform',
    transitionDuration: reduced ? '0ms' : `${TURN_MS}ms`,
    transitionTimingFunction: CSS_EASE,
  } as ViewStyle;
  return (
    <View testID={testID} style={[transition, { transform: [{ rotate: `${degrees}deg` }] }]}>
      {children}
    </View>
  );
}
