import { createContext, type ReactNode } from 'react';
import type { ScrollViewProps } from 'react-native';
import Animated, {
  useAnimatedRef,
  useDerivedValue,
  useScrollOffset,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';

/** How much of the page is still below the window; null outside a SkylineScroll. */
export const Remaining = createContext<SharedValue<number> | null>(null);

/** A page that ends in the skyline. On the web (SkylineScroll.web.tsx) CSS follows the scroll. */
export function SkylineScroll({ children, ...props }: ScrollViewProps & { children: ReactNode }) {
  const ref = useAnimatedRef<Animated.ScrollView>();
  const offset = useScrollOffset(ref);
  const content = useSharedValue(0);
  const shown = useSharedValue(0);
  const remaining = useDerivedValue(() => content.value - shown.value - offset.value);
  return (
    <Remaining.Provider value={remaining}>
      <Animated.ScrollView
        {...props}
        ref={ref}
        onContentSizeChange={(_, height) => {
          content.value = height;
        }}
        onLayout={(e) => {
          shown.value = e.nativeEvent.layout.height;
        }}
      >
        {children}
      </Animated.ScrollView>
    </Remaining.Provider>
  );
}
