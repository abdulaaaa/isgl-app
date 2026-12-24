import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MASJID } from '../../../config/masjid';
import { formatRemaining } from '../../../domain/countdown';
import { moonSummary } from '../../../domain/moonPhase';
import type { SkyState } from '../../../domain/sky';
import type { PrayerEvent } from '../../../domain/types';
import { weatherLabel, type Weather } from '../../../domain/weather';
import { useCountdown } from '../../../hooks/useCountdown';
import { SkyDial } from '../../../ui/dial/SkyDial';
import type { DialMarker } from '../../../ui/dial/dialGeometry';
import { Glass } from '../../../ui/Glass';
import { Icon, type IconName } from '../../../ui/Icon';
import { useTheme } from '../../../ui/theme';
import { formatTime } from '../viewModel';
import { RollingNumber } from './RollingNumber';

type Props = {
  sky: SkyState;
  weather: Weather | null;
  timeline: PrayerEvent[];
  dialDate: string;
  dialMarkers: DialMarker[];
  dialNow: Date;
  width: number;
  /** Optional brand mark shown top-left (the masjid logo). */
  logo?: React.ReactNode;
};

export function weatherIcon(w: Weather): IconName {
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

function Chip({
  icon,
  text,
  label,
  testID,
}: {
  icon: IconName;
  text: string;
  label: string;
  testID?: string;
}) {
  const { palette, type, tokens } = useTheme();
  return (
    <Glass radius={tokens.radii.pill} testID={testID}>
      <View
        accessible
        accessibilityLabel={label}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: tokens.spacing[2],
          paddingHorizontal: tokens.spacing[3],
          minHeight: 36,
        }}
      >
        <Icon name={icon} size={16} color={palette.ink} />
        <Text style={[type.caption, { color: palette.ink }]}>{text}</Text>
      </View>
    </Glass>
  );
}

/**
 * Top of Today: where we are in the day, the live countdown inside the 24-hour sky dial, and the
 * weather and moon at the masjid. Always reflects now, not the browsed date.
 */
export function Hero({
  sky,
  weather,
  timeline,
  dialDate,
  dialMarkers,
  dialNow,
  width,
  logo,
}: Props) {
  const { palette, type, tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const cd = useCountdown(timeline);
  const next = cd.next;
  const remaining = next && cd.remainingMs !== null ? formatRemaining(cd.remainingMs) : null;
  const moon = moonSummary(sky.moon.phase, sky.moon.illumination);
  const dialSize = Math.min(width - tokens.spacing[6] * 2, 320);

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

  const digit = {
    ...type.numeral,
    fontSize: 52,
    lineHeight: 60,
    letterSpacing: -1,
    color: palette.ink,
  };
  const unit = {
    ...type.headline,
    fontFamily: type.numeralSmall.fontFamily,
    color: palette.inkMuted,
    marginBottom: 9,
  };

  return (
    <View
      style={{ paddingTop: insets.top + tokens.spacing[3], paddingHorizontal: tokens.spacing[5] }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 36 }}>
        <View style={{ flex: 1 }}>
          {logo ?? (
            <Text style={[type.overline, { color: palette.inkMuted }]}>{MASJID.shortName}</Text>
          )}
        </View>
        {weather ? (
          <Chip
            testID="weather-chip"
            icon={weatherIcon(weather)}
            text={`${Math.round(weather.temperatureF)}\u00b0  ${weatherLabel(weather)}`}
            label={`Weather at the masjid: ${weatherLabel(weather)}, ${Math.round(weather.temperatureF)} degrees Fahrenheit`}
          />
        ) : null}
      </View>

      <View style={{ paddingTop: tokens.spacing[5], gap: 2 }}>
        <Text style={[type.overline, { color: palette.inkMuted }]}>Now</Text>
        <Text accessibilityRole="header" style={[type.display, { color: palette.ink }]}>
          {cd.period?.label ?? 'Today'}
        </Text>
      </View>

      <View style={{ alignItems: 'center', paddingTop: tokens.spacing[4] }}>
        <SkyDial
          size={dialSize}
          date={dialDate}
          markers={dialMarkers}
          now={dialNow}
          palette={palette}
          testID="sky-dial"
        >
          {next && remaining ? (
            <View
              accessible
              accessibilityLabel={`${next.label} in ${remaining.a11y}`}
              style={{ alignItems: 'center', gap: 2 }}
            >
              <Text
                testID="countdown-label"
                importantForAccessibility="no"
                style={[type.caption, { color: palette.inkMuted }]}
              >{`${next.label} in`}</Text>
              <RollingNumber
                testID="countdown-time"
                text={remaining.text}
                style={digit}
                unitStyle={unit}
              />
              <Text
                importantForAccessibility="no"
                style={[type.caption, { color: palette.accent }]}
              >
                {formatTime(next.at)}
              </Text>
            </View>
          ) : null}
        </SkyDial>
      </View>

      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'center',
          gap: tokens.spacing[2],
          paddingTop: tokens.spacing[4],
        }}
      >
        <Chip
          testID="moon-chip"
          icon="moon"
          text={`${moon.name} \u00b7 ${moon.percentLit}%`}
          label={moon.a11y}
        />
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
