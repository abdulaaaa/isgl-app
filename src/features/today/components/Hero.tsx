import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MASJID } from '../../../config/masjid';
import { formatRemaining } from '../../../domain/countdown';
import { localDateOf } from '../../../domain/time';
import type { PrayerEvent } from '../../../domain/types';
import { weatherLabel, type Weather } from '../../../domain/weather';
import { useCountdown } from '../../../hooks/useCountdown';
import { TopBar } from '../../../ui/TopBar';
import type { IconName } from '../../../ui/Icon';
import { fontFamily, useTheme } from '../../../ui/theme';
import { formatTime } from '../viewModel';
import { Chip } from './Chip';
import { RollingNumber } from './RollingNumber';

/** The period and the time left share a line height, so they sit level. */
const DIGIT_LINE = 42;

type Props = {
  weather: Weather | null;
  timeline: PrayerEvent[];
};

function weatherIcon(w: Weather): IconName {
  switch (w.condition) {
    case 'clear':
      return w.isDay ? 'clear' : 'clearNight';
    case 'partlyCloudy':
      return w.isDay ? 'partlyCloudy' : 'cloud';
    case 'overcast':
      return 'cloud';
    default:
      return w.condition;
  }
}

/**
 * Top of Today: where we are in the day, the time left to what is next, and the weather at the
 * masjid. Kept short so the timetable is on the first screen. Always reflects now, not the
 * browsed date.
 */
export function Hero({ weather, timeline }: Props) {
  const { palette, type, tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const cd = useCountdown(timeline);
  const next = cd.next;
  const remaining = next && cd.remainingMs !== null ? formatRemaining(cd.remainingMs) : null;

  // Spoken only: the timetable below shows it.
  const tomorrow = next !== null && next.localDate !== localDateOf(cd.now, MASJID.timeZone);
  const when = next ? `${tomorrow ? 'tomorrow ' : ''}at ${formatTime(next.at)}` : '';

  // Announce only when the target changes, never every minute.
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

  const digit = {
    fontFamily: fontFamily.semibold,
    fontSize: 34,
    lineHeight: DIGIT_LINE,
    letterSpacing: -0.5,
    color: palette.ink,
  };
  const unit = { ...type.body, color: palette.inkMuted, marginBottom: 4, marginRight: 2 };

  return (
    <View
      style={{
        paddingTop: insets.top + tokens.spacing[2],
        paddingHorizontal: tokens.spacing[5],
        paddingBottom: tokens.spacing[3],
      }}
    >
      <TopBar
        right={
          weather ? (
            <Chip
              testID="weather-chip"
              icon={weatherIcon(weather)}
              text={`${Math.round(weather.temperatureF)}\u00b0  ${weatherLabel(weather)}`}
              label={`Weather at the masjid: ${weatherLabel(weather)}, ${Math.round(weather.temperatureF)} degrees Fahrenheit`}
            />
          ) : undefined
        }
      />

      {/* Side by side to save height; large text sizes wrap onto two lines. */}
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          columnGap: tokens.spacing[4],
          rowGap: tokens.spacing[1],
          paddingTop: tokens.spacing[3],
        }}
      >
        <View>
          <Text style={[type.callout, { color: palette.inkMuted }]}>Now</Text>
          <Text
            accessibilityRole="header"
            style={[type.title, { lineHeight: DIGIT_LINE, color: palette.ink }]}
          >
            {cd.period?.label ?? 'Today'}
          </Text>
        </View>
        {next && remaining ? (
          <View
            accessible
            accessibilityLabel={`${next.label} in ${remaining.a11y}, ${when}`}
            style={{ alignItems: 'flex-end' }}
          >
            <Text
              testID="countdown-label"
              importantForAccessibility="no"
              style={[type.callout, { color: palette.inkMuted }]}
            >{`${next.label} in`}</Text>
            <RollingNumber
              testID="countdown-time"
              text={remaining.text}
              style={digit}
              unitStyle={unit}
            />
          </View>
        ) : null}
      </View>

      <Text
        accessibilityLiveRegion="polite"
        style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}
      >
        {targetText}
      </Text>
    </View>
  );
}
