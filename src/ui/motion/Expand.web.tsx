import { useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { View, type ViewStyle } from 'react-native';

import type { ExpandProps } from './Expand';
import { useReducedMotion } from './reducedMotion';
import { CSS_EASE, EXPAND_MS } from './speed';
import { useLinger } from './useLinger';

/** Expand.tsx with CSS: a grid row that grows from nothing to its content needs no measuring. */
export function Expand({ open, children, testID, style }: ExpandProps) {
  const reduced = useReducedMotion();
  const mounted = useLinger(open, reduced ? 0 : EXPAND_MS);
  // What starts open is simply there. What is opened later is drawn closed first, then grows.
  const [grown, setGrown] = useState(open);
  const box = useRef<ComponentRef<typeof View>>(null);
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => {
      // Asking for its size makes the browser take in the closed state, so there is a change to show.
      void (box.current as unknown as HTMLElement | null)?.offsetHeight;
      setGrown(open);
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);
  if (!mounted) return null;
  return (
    <View
      ref={box}
      testID={testID}
      aria-hidden={open ? undefined : true}
      style={[
        style,
        {
          display: 'grid',
          gridTemplateRows: grown ? '1fr' : '0fr',
          gridTemplateColumns: 'minmax(0, 1fr)',
          opacity: grown ? 1 : 0,
          pointerEvents: open ? 'auto' : 'none',
          transitionProperty: 'grid-template-rows, opacity',
          transitionDuration: reduced ? '0ms' : `${EXPAND_MS}ms`,
          transitionTimingFunction: CSS_EASE,
        } as unknown as ViewStyle,
      ]}
    >
      <View style={{ minHeight: 0, overflow: 'hidden' }}>{children}</View>
    </View>
  );
}
