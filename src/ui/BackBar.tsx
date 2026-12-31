import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Glass } from './Glass';
import { Icon } from './Icon';
import { useTheme } from './theme';
import { Press } from './motion/Press';

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/**
 * Top bar for pushed screens: a back button that says so, an optional screen title, and an optional
 * button at the far end (after the title, which pushes it there).
 */
export function BackBar({ title, action }: { title?: string; action?: ReactNode }) {
  const { palette, type, tokens } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingTop: insets.top + tokens.spacing[1],
        paddingHorizontal: tokens.spacing[4],
        gap: tokens.spacing[2],
      }}
    >
      <Press accessibilityRole="button" accessibilityLabel="Back" onPress={goBack} hitSlop={4}>
        <Glass
          strong
          radius={tokens.radii.pill}
          style={{
            minHeight: 48,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 2,
            paddingLeft: tokens.spacing[2],
            paddingRight: tokens.spacing[4],
          }}
        >
          <View style={{ transform: [{ rotate: '180deg' }] }}>
            <Icon name="chevron" size={26} color={palette.ink} />
          </View>
          <Text style={[type.body, { color: palette.ink }]}>Back</Text>
        </Glass>
      </Press>
      {title ? (
        <Text accessibilityRole="header" style={[type.headline, { flex: 1, color: palette.ink }]}>
          {title}
        </Text>
      ) : null}
      {action}
    </View>
  );
}
