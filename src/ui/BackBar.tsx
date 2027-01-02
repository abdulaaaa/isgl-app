import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Glass } from './Glass';
import { Icon } from './Icon';
import { maxFontSizeMultiplier, useTheme } from './theme';
import { Press } from './motion/Press';

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/**
 * Top bar for pushed screens: a back button that says so, an optional screen title, and an
 * optional button at the far end. The tinted disc tells the back button apart from the plain round
 * arrows that turn to another month or page.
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
        gap: tokens.spacing[3],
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
            gap: tokens.spacing[2],
            paddingLeft: 6,
            paddingRight: tokens.spacing[4],
          }}
        >
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: `${palette.accent}1F`,
              transform: [{ rotate: '180deg' }],
            }}
          >
            <Icon name="chevron" size={24} color={palette.accent} />
          </View>
          <Text
            maxFontSizeMultiplier={maxFontSizeMultiplier}
            style={[type.callout, { color: palette.ink }]}
          >
            Back
          </Text>
        </Glass>
      </Press>
      {title ? (
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={maxFontSizeMultiplier}
          style={[type.headline, { flex: 1, color: palette.ink }]}
        >
          {title}
        </Text>
      ) : null}
      {action}
    </View>
  );
}
