import { useState } from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Slide } from './motion/Slide';
import { fontFamily, maxFontSizeMultiplier, useTheme } from './theme';
import { Press } from './motion/Press';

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
  const [trackWidth, setTrackWidth] = useState(0);
  const index = Math.max(
    0,
    options.findIndex((o) => o.key === value),
  );
  const segment = trackWidth > 0 ? (trackWidth - TRACK_PADDING * 2) / options.length : 0;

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
        <Slide
          // A new thumb when the track is resized, so it snaps into place instead of sliding.
          key={segment}
          x={index * segment}
          duration={SLIDE_MS}
          testID={testIDPrefix ? `${testIDPrefix}-thumb` : undefined}
          pointerEvents="none"
          style={{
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
          }}
        />
      ) : null}
      {options.map((o) => {
        const selected = o.key === value;
        return (
          <Press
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
              maxFontSizeMultiplier={maxFontSizeMultiplier}
              style={[
                type.callout,
                { color: selected ? palette.ink : palette.inkMuted, textAlign: 'center' },
                selected ? { fontFamily: fontFamily.semibold } : null,
              ]}
            >
              {o.label}
            </Text>
          </Press>
        );
      })}
    </View>
  );
}
