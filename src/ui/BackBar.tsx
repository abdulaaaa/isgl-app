import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Glass } from './Glass';
import { useTheme } from './theme';

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/**
 * Top bar for pushed screens: a circular glass back button (labelled "Back" for screen readers)
 * and an optional screen title.
 */
export function BackBar({ title }: { title?: string }) {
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
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={goBack} hitSlop={4}>
        <Glass
          radius={tokens.radii.pill}
          style={{
            width: tokens.minTouchTarget,
            height: tokens.minTouchTarget,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={[type.body, { color: palette.ink, fontSize: 28, lineHeight: 30 }]}>
            {'\u2039'}
          </Text>
        </Glass>
      </Pressable>
      {title ? (
        <Text accessibilityRole="header" style={[type.headline, { color: palette.ink }]}>
          {title}
        </Text>
      ) : null}
    </View>
  );
}
