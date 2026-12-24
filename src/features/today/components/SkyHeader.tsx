import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MASJID } from '../../../config/masjid';
import { formatRemaining } from '../../../domain/countdown';
import type { SkyState } from '../../../domain/sky';
import type { PrayerEvent } from '../../../domain/types';
import { useCountdown } from '../../../hooks/useCountdown';
import { Sky } from '../../../ui/sky/Sky';
import { DayArc, type DayArcEvent } from '../../../ui/sky/DayArc';
import { timeText, useTheme } from '../../../ui/theme';
import { formatTime } from '../viewModel';

const ARC_HEIGHT = 72;

type Props = {
  sky: SkyState;
  timeline: PrayerEvent[];
  arcEvents: DayArcEvent[];
  arcNow: Date;
  width: number;
  height: number;
};

/** Sky, current period, live countdown and the day arc. Always reflects now, not the browsed date. */
export function SkyHeader({ sky, timeline, arcEvents, arcNow, width, height }: Props) {
  const { palette, type, tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const cd = useCountdown(timeline);
  const next = cd.next;
  const remaining = next && cd.remainingMs !== null ? formatRemaining(cd.remainingMs) : null;

  // Announce only when the target changes, never every second.
  const targetId = next?.id ?? null;
  const targetText = next ? `Next: ${next.label} at ${formatTime(next.at)}` : '';
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    // Android reads the live region below; iOS ignores it, so announce there.
    if (Platform.OS === 'ios' && targetText) AccessibilityInfo.announceForAccessibility(targetText);
  }, [targetId, targetText]);

  return (
    <View style={{ height, width }}>
      <View style={{ position: 'absolute', top: 0, left: 0 }}>
        <Sky state={sky} palette={palette} width={width} height={height} />
      </View>
      <View
        style={{
          paddingTop: insets.top + tokens.spacing[4],
          paddingHorizontal: tokens.spacing[5],
          gap: tokens.spacing[2],
        }}
      >
        <Text style={[type.overline, { color: palette.inkMuted }]}>{MASJID.shortName}</Text>
        <Text accessibilityRole="header" style={[type.display, { color: palette.ink }]}>
          {cd.period?.label ?? 'Today'}
        </Text>
        {next && remaining ? (
          <View
            accessible
            accessibilityLabel={`${next.label} in ${remaining.a11y}`}
            style={{
              alignSelf: 'flex-start',
              paddingHorizontal: tokens.spacing[4],
              minHeight: tokens.minTouchTarget - 8,
              flexDirection: 'row',
              alignItems: 'baseline',
              justifyContent: 'center',
              gap: tokens.spacing[2],
              paddingVertical: tokens.spacing[1],
              borderRadius: tokens.radii.pill,
              backgroundColor: palette.surfaceMuted,
            }}
          >
            <Text
              testID="countdown-label"
              importantForAccessibility="no"
              style={[type.caption, { color: palette.inkMuted }]}
            >{`${next.label} in`}</Text>
            <Text
              testID="countdown-time"
              importantForAccessibility="no"
              style={[type.headline, timeText, { color: palette.ink }]}
            >
              {remaining.text}
            </Text>
          </View>
        ) : null}
        <Text
          accessibilityLiveRegion="polite"
          style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}
        >
          {targetText}
        </Text>
      </View>
      <View style={{ position: 'absolute', left: 0, bottom: 0 }}>
        <DayArc
          events={arcEvents}
          width={width}
          height={ARC_HEIGHT}
          now={arcNow}
          palette={palette}
        />
      </View>
    </View>
  );
}
