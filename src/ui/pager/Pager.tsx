import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';

import { useReducedMotion } from '../motion/reducedMotion';

/** Which page is in view, between two of them while swiping: 1.5 is half way from 1 to 2. */
export type PagerPosition = SharedValue<number>;

export function usePagerPosition(initial: number): PagerPosition {
  return useSharedValue(initial);
}

export type PagerProps = {
  index: number;
  /** A swipe has come to rest on another page. */
  onIndexChange: (index: number) => void;
  position: PagerPosition;
  width: number;
  /** One element per page. */
  children: ReactNode[];
};

/**
 * Pages side by side that follow the finger, one per swipe. It is the system's own paging scroll
 * view, so the speed of the swipe carries over. Pager.web.tsx does the same with the browser's.
 */
export function Pager({ index, onIndexChange, position, width, children }: PagerProps) {
  const reduced = useReducedMotion();
  const scroller = useAnimatedRef<Animated.ScrollView>();
  // Where the pages are at rest or heading, so that a swipe isn't answered with another scroll.
  const at = useRef(index);
  const [start] = useState({ x: index * width, y: 0 });
  const onScroll = useAnimatedScrollHandler((e) => {
    if (e.layoutMeasurement.width > 0) position.set(e.contentOffset.x / e.layoutMeasurement.width);
  });

  useEffect(() => {
    if (at.current === index) return;
    at.current = index;
    scroller.current?.scrollTo({ x: index * width, y: 0, animated: !reduced });
    if (reduced) position.set(index);
  }, [index, width, reduced, scroller, position]);

  // Turning the phone changes what a page is wide.
  const shownWidth = useRef(width);
  useEffect(() => {
    if (shownWidth.current === width) return;
    shownWidth.current = width;
    scroller.current?.scrollTo({ x: at.current * width, y: 0, animated: false });
  }, [width, scroller]);

  return (
    <Animated.ScrollView
      ref={scroller}
      testID="pager"
      horizontal
      pagingEnabled
      directionalLockEnabled
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentOffset={start}
      scrollEventThrottle={16}
      onScroll={onScroll}
      onMomentumScrollEnd={(e) => {
        const i = Math.round(e.nativeEvent.contentOffset.x / width);
        at.current = i;
        if (i !== index) onIndexChange(i);
      }}
      style={{ flex: 1 }}
    >
      {children.map((page, i) => (
        <View key={i} style={{ width, height: '100%' }}>
          {page}
        </View>
      ))}
    </Animated.ScrollView>
  );
}

/** Something that moves along with the pages: `step` pixels to the right for each. */
export function PagerIndicator({
  position,
  step,
  style,
}: {
  position: PagerPosition;
  step: number;
  style: StyleProp<ViewStyle>;
}) {
  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: position.value * step }] }));
  return <Animated.View testID="pager-indicator" pointerEvents="none" style={[style, moved]} />;
}
