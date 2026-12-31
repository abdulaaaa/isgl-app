import { useEffect, useRef, useState } from 'react';
import { Pressable, type ViewStyle } from 'react-native';

import type { PressProps } from './Press';
import { useReducedMotion } from './reducedMotion';

/** A quick tap is over before anything could move, so it stays down at least this long. */
const MIN_DOWN_MS = 110;

/** Press.tsx with a CSS transition. */
export function Press({ style, sink = 0.97, onPressIn, onPressOut, ...rest }: PressProps) {
  const reduced = useReducedMotion();
  const [down, setDown] = useState(false);
  const since = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <Pressable
      {...rest}
      onPressIn={(e) => {
        clearTimeout(timer.current);
        since.current = Date.now();
        setDown(true);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        const left = MIN_DOWN_MS - (Date.now() - since.current);
        timer.current = setTimeout(() => setDown(false), Math.max(0, left));
        onPressOut?.(e);
      }}
      style={[
        style,
        reduced ? null : transition,
        down && !reduced ? { transform: [{ scale: sink }] } : null,
      ]}
    />
  );
}

// CSS properties that react-native-web passes through; React Native's types don't list them.
const transition = {
  transitionProperty: 'transform',
  transitionDuration: '180ms',
  transitionTimingFunction: 'cubic-bezier(0.3, 1.5, 0.5, 1)',
} as ViewStyle;
