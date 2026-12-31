import { useIsFocused } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { useReducedMotion } from './reducedMotion';
import { CSS_EASE, SWIPE_MS } from './speed';

/**
 * A page of the stack. It comes in from the right when opened and from the left when gone back to.
 * The stack hides pages with `display: none`, and CSS plays an animation again on each return.
 */
export function PageIn({ children, first = false }: { children: ReactNode; first?: boolean }) {
  const reduced = useReducedMotion();
  const focused = useIsFocused();
  const [left, setLeft] = useState(false);
  if (!focused && !left) setLeft(true);
  const move = reduced ? null : left ? styles.back : first ? null : styles.forward;
  return <View style={[styles.page, move]}>{children}</View>;
}

const slide = (from: string) =>
  ({
    // Plain CSS: react-native-web drops the [{ translateX }] form inside keyframes.
    animationKeyframes: {
      from: { transform: `translateX(${from})`, opacity: 0.4 },
      to: { transform: 'translateX(0%)', opacity: 1 },
    },
    animationDuration: `${SWIPE_MS}ms`,
    animationTimingFunction: CSS_EASE,
  }) as unknown as ViewStyle;

const styles = StyleSheet.create({
  page: { flex: 1 },
  forward: slide('60%'),
  back: slide('-30%'),
});
