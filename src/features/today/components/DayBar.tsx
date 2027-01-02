import { Text, View } from 'react-native';

import type { HijriDate } from '../../../domain/hijri';
import { ArrowButton } from '../../../ui/ArrowButton';
import { Glass } from '../../../ui/Glass';
import { Press } from '../../../ui/motion/Press';
import { fontFamily, useTheme } from '../../../ui/theme';
import { formatDateHeading } from '../viewModel';
import { hijriLine } from './DateSwitcher';

/** The day whose times are below, on a glass bar with an arrow to the day before and after. */
export function DayBar({
  date,
  hijri,
  onPrev,
  onNext,
  onToday,
}: {
  date: string;
  hijri: HijriDate | null;
  onPrev: () => void;
  onNext: () => void;
  /** Left out while today is shown. */
  onToday?: () => void;
}) {
  const { palette, type, tokens } = useTheme();
  return (
    <Glass
      radius={tokens.radii.xl}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        marginHorizontal: tokens.spacing[4],
        marginBottom: tokens.spacing[3],
        padding: tokens.spacing[2],
      }}
    >
      <ArrowButton to="left" label="Previous day" onPress={onPrev} />
      <View accessibilityLiveRegion="polite" style={{ flex: 1, alignItems: 'center', gap: 2 }}>
        <Text
          accessibilityRole="header"
          style={[
            type.body,
            { fontFamily: fontFamily.semibold, color: palette.ink, textAlign: 'center' },
          ]}
        >
          {formatDateHeading(date)}
        </Text>
        {hijri ? (
          <Text style={[type.callout, { color: palette.accent, textAlign: 'center' }]}>
            {hijriLine(hijri)}
          </Text>
        ) : null}
        {onToday ? (
          <Press
            accessibilityRole="button"
            accessibilityLabel="Back to today"
            onPress={onToday}
            style={{
              minHeight: tokens.minTouchTarget,
              justifyContent: 'center',
              paddingHorizontal: tokens.spacing[4],
            }}
          >
            <View
              style={{
                paddingHorizontal: tokens.spacing[3],
                paddingVertical: tokens.spacing[1],
                borderRadius: tokens.radii.pill,
                borderWidth: 1,
                borderColor: palette.accent,
              }}
            >
              <Text style={[type.caption, { color: palette.accent }]}>Today</Text>
            </View>
          </Press>
        ) : null}
      </View>
      <ArrowButton to="right" label="Next day" onPress={onNext} />
    </Glass>
  );
}
