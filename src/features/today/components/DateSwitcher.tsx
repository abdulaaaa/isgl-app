import { Pressable, Text, View } from 'react-native';

import { formatHijri, type HijriDate } from '../../../domain/hijri';
import { Glass } from '../../../ui/Glass';
import { useTheme } from '../../../ui/theme';
import { formatDateHeading } from '../viewModel';

type Props = {
  date: string;
  hijri: HijriDate | null;
  isToday: boolean;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
};

export function DateSwitcher({ date, hijri, isToday, onPrev, onNext, onToday }: Props) {
  const { palette, type, tokens } = useTheme();
  const target = tokens.minTouchTarget;
  const chevron = (label: string, glyph: string, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={{ width: target, height: target, alignItems: 'center', justifyContent: 'center' }}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 18,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: palette.glassStrong,
        }}
      >
        <Text style={[type.headline, { color: palette.ink, marginTop: -2 }]}>{glyph}</Text>
      </View>
    </Pressable>
  );
  return (
    <Glass
      radius={tokens.radii.xl}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        marginHorizontal: tokens.spacing[4],
        marginBottom: tokens.spacing[3],
        paddingHorizontal: tokens.spacing[1],
        paddingVertical: tokens.spacing[2],
      }}
    >
      {chevron('Previous day', '\u2039', onPrev)}
      <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
        <Text accessibilityRole="header" style={[type.headline, { color: palette.ink }]}>
          {formatDateHeading(date)}
        </Text>
        {hijri ? (
          <Text style={[type.callout, { color: palette.accent }]}>
            {formatHijri(hijri)}
            {hijri.source === 'calculated' ? (
              <Text style={[type.caption, { color: palette.inkMuted }]}> · calculated</Text>
            ) : null}
          </Text>
        ) : null}
        {!isToday ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go to today"
            onPress={onToday}
            style={{
              minHeight: target,
              justifyContent: 'center',
              paddingHorizontal: tokens.spacing[4],
            }}
          >
            <View
              style={{
                paddingHorizontal: tokens.spacing[3],
                paddingVertical: tokens.spacing[1],
                borderRadius: tokens.radii.pill,
                borderWidth: tokens.hairline * 2,
                borderColor: palette.accent,
              }}
            >
              <Text style={[type.caption, { color: palette.accent }]}>Today</Text>
            </View>
          </Pressable>
        ) : null}
      </View>
      {chevron('Next day', '\u203a', onNext)}
    </Glass>
  );
}
