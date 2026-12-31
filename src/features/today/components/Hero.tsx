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
import { fontFamily, timeText, useTheme } from '../../../ui/theme';
import { Glass } from '../../../ui/Glass';
import { formatTime } from '../viewModel';
import { Chip } from './Chip';
import { Countdown } from './Countdown';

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
 * Top of Today: the time left to the next prayer, down to the second, and the weather at the
 * masjid. Always reflects now, not the browsed date.
 */
export function Hero({ weather, timeline }: Props) {
  const { palette, type, tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const cd = useCountdown(timeline);
  const next = cd.next;
  const remaining = next && cd.remainingMs !== null ? formatRemaining(cd.remainingMs) : null;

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

  return (
    <View
      style={{
        paddingTop: insets.top + tokens.spacing[2],
        paddingHorizontal: tokens.spacing[4],
        paddingBottom: tokens.spacing[4],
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

      <Glass
        strong
        radius={tokens.radii.xl}
        style={{
          marginTop: tokens.spacing[4],
          paddingHorizontal: tokens.spacing[4],
          paddingVertical: tokens.spacing[5],
          alignItems: 'center',
          gap: tokens.spacing[1],
        }}
      >
        {next && remaining ? (
          <View
            accessible
            accessibilityRole="header"
            accessibilityLabel={`${next.label} in ${remaining.a11y}, ${when}`}
            style={{ alignItems: 'center', gap: tokens.spacing[1] }}
          >
            <Text
              testID="countdown-label"
              style={[type.headline, { color: palette.ink, textAlign: 'center' }]}
            >{`${next.label} in`}</Text>
            <Countdown ms={cd.remainingMs ?? 0} />
            <Text
              style={[
                type.body,
                timeText,
                {
                  color: palette.ink,
                  fontFamily: fontFamily.semibold,
                  paddingTop: tokens.spacing[2],
                  textAlign: 'center',
                },
              ]}
            >
              {when}
            </Text>
          </View>
        ) : (
          <Text accessibilityRole="header" style={[type.title, { color: palette.ink }]}>
            {cd.period?.label ?? 'Today'}
          </Text>
        )}
      </Glass>

      <Text
        accessibilityLiveRegion="polite"
        style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}
      >
        {targetText}
      </Text>
    </View>
  );
}
