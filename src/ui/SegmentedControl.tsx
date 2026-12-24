import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { fontFamily, useTheme } from './theme';

const TRACK_PADDING = 2;
const SLIDE_MS = 180;

// One segmented control for the whole app. The selected background is a single thumb that slides
// between segments; with reduce motion on it jumps instead.
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  testIDPrefix,
  style,
}: {
  options: readonly { key: T; label: string }[];
  value: T;
  onChange: (key: T) => void;
  accessibilityLabel?: string;
  testIDPrefix?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { palette, type, tokens } = useTheme();
  const reduceMotion = useReducedMotion();
  const [trackWidth, setTrackWidth] = useState(0);
  const index = Math.max(
    0,
    options.findIndex((o) => o.key === value),
  );
  const segment = trackWidth > 0 ? (trackWidth - TRACK_PADDING * 2) / options.length : 0;
  const x = useSharedValue(index * segment);
  const lastSegment = useRef(segment);

  useEffect(() => {
    const target = index * segment;
    // Snap when the track is first measured or resized, and when reduce motion is on.
    const resized = lastSegment.current !== segment;
    lastSegment.current = segment;
    x.value = reduceMotion || resized ? target : withTiming(target, { duration: SLIDE_MS });
    // x is a stable shared value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, segment, reduceMotion]);

  const thumbStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      testID={testIDPrefix ? `${testIDPrefix}-track` : undefined}
      onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
      style={[
        {
          flexDirection: 'row',
          backgroundColor: palette.glass,
          borderWidth: tokens.hairline,
          borderColor: palette.glassBorder,
          borderRadius: tokens.radii.pill,
          padding: TRACK_PADDING,
        },
        style,
      ]}
    >
      {segment > 0 ? (
        <Animated.View
          testID={testIDPrefix ? `${testIDPrefix}-thumb` : undefined}
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              top: TRACK_PADDING,
              bottom: TRACK_PADDING,
              left: TRACK_PADDING,
              width: segment,
              borderRadius: tokens.radii.pill,
              backgroundColor: palette.glassStrong,
              // Without an edge the choice is white on white on the light sky.
              borderWidth: 1,
              borderColor: palette.inkFaint,
            },
            thumbStyle,
          ]}
        />
      ) : null}
      {options.map((o) => {
        const selected = o.key === value;
        return (
          <Pressable
            key={o.key}
            testID={testIDPrefix ? `${testIDPrefix}-${o.key}` : undefined}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(o.key)}
            style={{
              flex: 1,
              minHeight: 44,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: tokens.radii.pill,
              paddingHorizontal: 4,
              // Until the track is measured there is no thumb, so mark the selection in place.
              backgroundColor: selected && segment === 0 ? palette.glassStrong : 'transparent',
            }}
          >
            <Text
              style={[
                type.callout,
                { color: selected ? palette.ink : palette.inkMuted, textAlign: 'center' },
                selected ? { fontFamily: fontFamily.semibold } : null,
              ]}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
