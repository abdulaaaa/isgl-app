import { useEffect, useRef, useState } from 'react';
import { Pressable, type ViewStyle } from 'react-native';

import type { PressProps } from './Press';
import { useReducedMotion } from './reducedMotion';

/** A quick tap is over before anything could move, so it stays down at least this long. */
const MIN_DOWN_MS = 110;

/**
 * Press.tsx with a CSS transition. react-native-web waits 50 ms before it says a finger is down,
 * which makes every button feel late, so that is turned off.
 */
export function Press({ style, sink = 0.97, onPressIn, onPressOut, ...rest }: PressProps) {
  const reduced = useReducedMotion();
  const [down, setDown] = useState(false);
  const since = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <Pressable
      {...NO_DELAY}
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
        noSelect,
        style,
        reduced ? null : down ? sinking : rising,
        down && !reduced ? { transform: [{ scale: sink }] } : null,
      ]}
    />
  );
}

// What react-native-web passes through; React Native's types don't list it.
const NO_DELAY = { delayPressIn: 0 } as object;
/** Holding a finger still selects the text under it, and the browser then drops the tap. */
const noSelect = { userSelect: 'none', WebkitTouchCallout: 'none' } as ViewStyle;
/** Down at once, back up with a little spring. */
const sinking = {
  transitionProperty: 'transform',
  transitionDuration: '60ms',
  transitionTimingFunction: 'ease-out',
} as ViewStyle;
const rising = {
  transitionProperty: 'transform',
  transitionDuration: '180ms',
  transitionTimingFunction: 'cubic-bezier(0.3, 1.5, 0.5, 1)',
} as ViewStyle;
