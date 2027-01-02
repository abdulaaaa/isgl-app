import { useEffect, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useReducedMotion } from '../motion/reducedMotion';
import { dragWithMouse, glide } from './glide';
import type { PagerProps as NativePagerProps } from './Pager';

/** Pager.tsx's position without Reanimated: listeners move what follows it, with no re-render. */
export type PagerPosition = {
  value: number;
  listeners: Set<(value: number) => void>;
};

export function usePagerPosition(initial: number): PagerPosition {
  const [position] = useState(() => ({ value: initial, listeners: new Set<() => void>() }));
  return position;
}

type PagerProps = Omit<NativePagerProps, 'position'> & { position: PagerPosition };

/** How long scrolling must be quiet to count as finished, for browsers without `scrollend`. */
const QUIET_MS = 120;
const SNAP = 'x mandatory';
/** How far, in pages, a finger must have pulled a page for it to turn. */
const PULLED = 0.15;

/** Pages side by side in a scroller that snaps to them, so swipes have the browser's own feel. */
export function Pager({ index, onIndexChange, position, width, children }: PagerProps) {
  const reduced = useReducedMotion();
  const box = useRef<ComponentRef<typeof View>>(null);
  const element = () => box.current as unknown as HTMLElement | null;
  // The page at rest or being headed for, so that a swipe isn't answered with another scroll.
  const at = useRef(index);
  const stop = useRef<(() => void) | null>(null);
  /** Ends a glide where it was going, at once. */
  const arrive = useRef<(() => void) | null>(null);
  const changed = useRef(onIndexChange);
  useEffect(() => {
    changed.current = onIndexChange;
  });

  /** Glides there by script: how fast a browser's own smooth scrolling is can't be chosen. */
  const go = useRef((to: number, animated: boolean) => {
    const el = element();
    if (!el) return;
    stop.current?.();
    at.current = to;
    const left = to * el.clientWidth;
    const rest = () => {
      stop.current = null;
      arrive.current = null;
      el.scrollLeft = left;
      el.style.scrollSnapType = SNAP;
    };
    if (!animated) return rest();
    // Snapping would fight every step on the way.
    el.style.scrollSnapType = 'none';
    const cancel = glide(el, left, rest);
    stop.current = () => {
      cancel();
      stop.current = null;
      arrive.current = null;
    };
    arrive.current = () => {
      cancel();
      rest();
    };
  });

  useLayoutEffect(() => {
    // The first page shown is simply there, also after the window changes size.
    go.current(at.current, false);
  }, [width]);

  useLayoutEffect(() => {
    if (at.current !== index) go.current(index, !reduced);
  }, [index, reduced]);

  useEffect(() => {
    const el = element();
    if (!el) return;
    let quiet: ReturnType<typeof setTimeout> | undefined;
    let held = false;
    let last = el.scrollLeft;
    /** Which way the page was last moving, and where a finger let go of it while turning it. */
    let heading = 0;
    let letGo: { turn: -1 | 1; left: number } | null = null;
    const turnTo = (to: number) => {
      go.current(to, true);
      changed.current(to);
    };
    const settle = () => {
      clearTimeout(quiet);
      letGo = null;
      // Hidden behind another page of the stack it has no width.
      if (stop.current || held || el.clientWidth === 0) return;
      const i = Math.round(el.scrollLeft / el.clientWidth);
      if (i === at.current) return;
      at.current = i;
      changed.current(i);
    };
    const scroll = () => {
      if (el.clientWidth === 0) return;
      const left = el.scrollLeft;
      heading = Math.sign(left - last);
      last = left;
      // Browsers turn the page after a fast flick or half its width, and otherwise pull it back.
      // A slow, short swipe means the same, so it is turned here.
      if (letGo && (left - letGo.left) * letGo.turn < 0) {
        const to = at.current + letGo.turn;
        letGo = null;
        turnTo(to);
      }
      position.value = left / el.clientWidth;
      for (const listener of position.listeners) listener(position.value);
      clearTimeout(quiet);
      quiet = setTimeout(settle, QUIET_MS);
    };
    const release = (e: TouchEvent) => {
      if (e.touches.length > 0 || stop.current) return;
      const pulled = el.scrollLeft / el.clientWidth - at.current;
      const turn = pulled > 0 ? 1 : -1;
      if (Math.abs(pulled) > PULLED && heading === turn) letGo = { turn, left: el.scrollLeft };
    };
    const touch = () => {
      letGo = null;
    };
    /**
     * A finger or a wheel takes over from a glide. The page was asked for, so it is finished, not
     * left half way: snapping could then go back to the page before. A mere tap changes nothing.
     */
    const takeOver = () => {
      letGo = null;
      arrive.current?.();
    };
    const drop = dragWithMouse(el, {
      grab: () => {
        stop.current?.();
        held = true;
        el.style.scrollSnapType = 'none';
      },
      release: (turn) => {
        held = false;
        const to = Math.max(0, Math.min(el.childElementCount - 1, at.current + turn));
        if (to === at.current) go.current(to, true);
        else turnTo(to);
      },
    });
    el.addEventListener('scroll', scroll, { passive: true });
    el.addEventListener('scrollend', settle);
    el.addEventListener('touchstart', touch, { passive: true });
    el.addEventListener('touchmove', takeOver, { passive: true });
    el.addEventListener('touchend', release, { passive: true });
    el.addEventListener('wheel', takeOver, { passive: true });
    return () => {
      clearTimeout(quiet);
      stop.current?.();
      drop();
      el.removeEventListener('scroll', scroll);
      el.removeEventListener('scrollend', settle);
      el.removeEventListener('touchstart', touch);
      el.removeEventListener('touchmove', takeOver);
      el.removeEventListener('touchend', release);
      el.removeEventListener('wheel', takeOver);
    };
  }, [position]);

  return (
    <View ref={box} testID="pager" style={scroller}>
      {children.map((page, i) => (
        <View key={i} style={slot}>
          {page}
        </View>
      ))}
    </View>
  );
}

// CSS that react-native-web passes through; React Native's types don't list it.
const scroller = {
  flex: 1,
  flexDirection: 'row',
  overflowX: 'auto',
  overflowY: 'hidden',
  scrollSnapType: SNAP,
  scrollbarWidth: 'none',
  overscrollBehaviorX: 'contain',
  // A mouse drags the page here, so it can't also be selecting text.
  userSelect: 'none',
} as unknown as ViewStyle;
const slot = {
  width: '100%',
  height: '100%',
  flexShrink: 0,
  scrollSnapAlign: 'start',
  // Never more than one page per swipe, however hard.
  scrollSnapStop: 'always',
} as unknown as ViewStyle;

export function PagerIndicator({
  position,
  step,
  style,
}: {
  position: PagerPosition;
  step: number;
  style: StyleProp<ViewStyle>;
}) {
  const box = useRef<ComponentRef<typeof View>>(null);
  useLayoutEffect(() => {
    const show = (value: number) => {
      const el = box.current as unknown as HTMLElement | null;
      if (el) el.style.transform = `translateX(${value * step}px)`;
    };
    show(position.value);
    position.listeners.add(show);
    return () => {
      position.listeners.delete(show);
    };
  }, [position, step]);
  return <View ref={box} testID="pager-indicator" style={[style, { pointerEvents: 'none' }]} />;
}
