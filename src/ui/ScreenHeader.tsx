import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from './theme';

/** Large-title header that sits on the sky gradient. Pass `inset={false}` under a BackBar. */
export function ScreenHeader({
  title,
  overline,
  subtitle,
  accessory,
  inset = true,
}: {
  title: string;
  overline?: string;
  subtitle?: string;
  accessory?: ReactNode;
  inset?: boolean;
}) {
  const { palette, type, tokens } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-end',
        paddingHorizontal: tokens.spacing[5],
        paddingTop: (inset ? insets.top : 0) + tokens.spacing[4],
        paddingBottom: tokens.spacing[3],
        gap: tokens.spacing[3],
      }}
    >
      <View style={{ flex: 1 }}>
        {overline ? (
          <Text style={[type.overline, { color: palette.inkMuted }]}>{overline}</Text>
        ) : null}
        <Text accessibilityRole="header" style={[type.largeTitle, { color: palette.ink }]}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[type.callout, { color: palette.accent }]}>{subtitle}</Text>
        ) : null}
      </View>
      {accessory}
    </View>
  );
}
