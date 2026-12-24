import { useEffect, type ReactNode } from 'react';
import { View, type DimensionValue } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { Glass } from './Glass';
import { useTheme } from './theme';

/** Placeholder content that pulses gently (still under reduced motion), announced once as loading. */
export function Skeleton({ label, children }: { label: string; children: ReactNode }) {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (!reduced) opacity.value = withRepeat(withTiming(0.5, { duration: 800 }), -1, true);
  }, [reduced, opacity]);
  const pulse = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label}>
      <Animated.View style={pulse}>{children}</Animated.View>
    </View>
  );
}

/** One grey bar standing in for a line of text. */
export function Bone({ width, height = 14 }: { width?: DimensionValue; height?: number }) {
  const { palette } = useTheme();
  return (
    <View
      style={{ width, height, borderRadius: height / 2, backgroundColor: palette.glassStrong }}
    />
  );
}

// Fajr, Sunrise, Duha, Dhuhr, Asr, Maghrib, Isha: name widths vary like the real ones.
const NAME_WIDTHS = [44, 66, 50, 58, 36, 76, 42];

/** The day's prayer card before its times arrive: same card and row height, no invented times. */
export function PrayerListSkeleton() {
  const { palette, tokens } = useTheme();
  return (
    <Skeleton label="Loading prayer times">
      <Glass style={{ marginHorizontal: tokens.spacing[4], paddingVertical: tokens.spacing[2] }}>
        {NAME_WIDTHS.map((width, i) => (
          <View
            key={i}
            testID="skeleton-row"
            style={{
              height: 67,
              marginHorizontal: tokens.spacing[5],
              flexDirection: 'row',
              alignItems: 'center',
              gap: tokens.spacing[5],
              borderTopWidth: i === 0 ? 0 : tokens.hairline,
              borderTopColor: palette.glassBorder,
            }}
          >
            <View style={{ flex: 1 }}>
              <Bone width={width} />
            </View>
            <Bone width={62} />
            <Bone width={62} />
          </View>
        ))}
      </Glass>
    </Skeleton>
  );
}
