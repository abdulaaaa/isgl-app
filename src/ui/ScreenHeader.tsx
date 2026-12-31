import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from './theme';
import { TopBar } from './TopBar';

/**
 * Page header in the same format as Today's: logo row on top, then a small overline and a large
 * title. Pass `inset={false}` under a BackBar (detail pages), which also drops the logo row.
 */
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
  /** Page actions, shown at the right of the logo row. */
  accessory?: ReactNode;
  inset?: boolean;
}) {
  const { palette, type, tokens } = useTheme();
  const insets = useSafeAreaInsets();
  const titleText = (
    <Text style={[type.display, { color: palette.ink }]} accessibilityRole="header">
      {title}
    </Text>
  );
  return (
    <View
      style={{
        paddingTop: inset ? insets.top + tokens.spacing[3] : tokens.spacing[2],
        paddingHorizontal: tokens.spacing[5],
        paddingBottom: tokens.spacing[4],
      }}
    >
      {inset ? <TopBar right={accessory} /> : null}
      <View style={{ paddingTop: inset ? tokens.spacing[5] : 0, gap: 2 }}>
        {overline ? (
          <Text style={[type.overline, { color: palette.inkMuted }]}>{overline}</Text>
        ) : null}
        {titleText}
        {subtitle ? (
          <Text style={[type.callout, { color: palette.accent }]}>{subtitle}</Text>
        ) : null}
        {!inset && accessory ? (
          <View style={{ paddingTop: tokens.spacing[2] }}>{accessory}</View>
        ) : null}
      </View>
    </View>
  );
}
