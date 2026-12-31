import { useLayoutEffect, useRef, type ComponentRef } from 'react';
import { View } from 'react-native';

import { useReducedMotion } from './reducedMotion';
import { SLIDE_IN_PX, type SlideInProps } from './SlideIn.shared';
import { CSS_EASE, EXPAND_MS } from './speed';

/** SlideIn.tsx played by the browser, without mounting the content again. */
export function SlideIn({ id, direction, fill = false, children }: SlideInProps) {
  const reduced = useReducedMotion();
  const box = useRef<ComponentRef<typeof View>>(null);
  const last = useRef(id);
  useLayoutEffect(() => {
    if (last.current === id) return;
    last.current = id;
    if (reduced || direction === 0) return;
    (box.current as unknown as HTMLElement | null)?.animate?.(
      [
        { opacity: 0, transform: `translateX(${direction * SLIDE_IN_PX}px)` },
        { opacity: 1, transform: 'none' },
      ],
      { duration: EXPAND_MS, easing: CSS_EASE },
    );
  }, [id, direction, reduced]);
  return (
    <View ref={box} style={fill ? { flex: 1 } : null}>
      {children}
    </View>
  );
}
