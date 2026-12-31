import type { ReactNode } from 'react';
import { View, type DimensionValue } from 'react-native';

import { Glass } from './Glass';
import { Pulse } from './motion/Pulse';
import { useTheme } from './theme';

/** Placeholder content that pulses gently (still under reduced motion), announced once as loading. */
export function Skeleton({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label}>
      <Pulse>{children}</Pulse>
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

// Fajr, Dhuhr, Asr, Maghrib, Isha: name widths vary like the real ones.
const NAME_WIDTHS = [44, 66, 40, 88, 46];

/** The day's prayer card before its times arrive: same card and row height, no invented times. */
export function PrayerListSkeleton() {
  const { tokens } = useTheme();
  return (
    <Skeleton label="Loading prayer times">
      <Glass style={{ marginHorizontal: tokens.spacing[4], paddingVertical: tokens.spacing[2] }}>
        {NAME_WIDTHS.map((width, i) => (
          <View
            key={i}
            testID="skeleton-row"
            style={{
              height: 68,
              marginHorizontal: tokens.spacing[4],
              flexDirection: 'row',
              alignItems: 'center',
              gap: tokens.spacing[5],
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
