import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Glass } from '../../../ui/Glass';
import { Icon } from '../../../ui/Icon';
import { timeText, useTheme } from '../../../ui/theme';
import type { JumuahInfo } from '../viewModel';

/** Prominent card on the Friday itself, a compact link row on other days. */
export function JumuahSection({ info, prominent }: { info: JumuahInfo; prominent: boolean }) {
  const { palette, type, tokens } = useTheme();
  if (info.status === 'loading') return null;
  const open = () => router.push('/jumuah');

  if (info.status !== 'ready') {
    const note = {
      unpublished: 'times not published yet',
      error: 'couldn\u2019t load times \u2014 check your connection',
      none: 'no congregation listed by ISGL',
    }[info.status];
    return (
      <View style={{ paddingHorizontal: tokens.spacing[6], paddingVertical: tokens.spacing[3] }}>
        <Text style={[type.callout, { color: palette.inkMuted }]}>
          {`Jumu\u2019ah \u00b7 ${info.dateLabel} \u00b7 ${note}`}
        </Text>
      </View>
    );
  }

  const times = info.congregations.map((c) => c.time);
  const spoken = `Jumu\u2019ah, ${info.dateLabel}. ${info.congregations
    .map((c) => `${c.label} ${c.time}, khateeb ${c.khateeb}`)
    .join('; ')}. Opens Jumu\u2019ah details.`;

  if (!prominent) {
    return (
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={spoken}
        onPress={open}
        style={{ marginHorizontal: tokens.spacing[4], marginTop: tokens.spacing[3] }}
      >
        <Glass
          style={{
            minHeight: tokens.minTouchTarget + 12,
            flexDirection: 'row',
            alignItems: 'center',
            gap: tokens.spacing[2],
            paddingHorizontal: tokens.spacing[5],
          }}
        >
          <Text style={[type.callout, timeText, { flex: 1, color: palette.ink }]}>
            {`Jumu\u2019ah \u00b7 ${info.dateLabel} \u00b7 ${times.join(' \u00b7 ')}`}
          </Text>
          <Icon name="chevron" size={16} color={palette.inkMuted} />
        </Glass>
      </Pressable>
    );
  }

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={spoken}
      onPress={open}
      style={{ marginHorizontal: tokens.spacing[4], marginBottom: tokens.spacing[3] }}
    >
      <Glass strong style={{ padding: tokens.spacing[5], gap: tokens.spacing[2] }}>
        <Text style={[type.overline, { color: palette.accent }]}>
          {`Jumu\u2019ah \u00b7 ${info.dateLabel}`}
        </Text>
        {info.congregations.map((c) => (
          <View key={c.label}>
            <View style={{ flexDirection: 'row' }}>
              <Text style={[type.body, { flex: 1, color: palette.ink }]}>{c.label}</Text>
              <Text style={[type.body, timeText, { color: palette.ink }]}>{c.time}</Text>
            </View>
            <Text
              style={[type.caption, { color: palette.inkMuted }]}
            >{`Khateeb: ${c.khateeb}`}</Text>
          </View>
        ))}
      </Glass>
    </Pressable>
  );
}
