import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from './theme';

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/**
 * Top bar for pushed screens: a labelled "‹ Back" control (so it can't be mistaken for a
 * previous/next chevron) and an optional screen title.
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
        paddingHorizontal: tokens.spacing[2],
        gap: tokens.spacing[2],
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={goBack}
        hitSlop={4}
        style={{
          minHeight: tokens.minTouchTarget,
          paddingHorizontal: tokens.spacing[2],
          flexDirection: 'row',
          alignItems: 'center',
          gap: 2,
        }}
      >
        <Text style={[type.body, { color: palette.accent, fontSize: 26, lineHeight: 26 }]}>
          {'\u2039'}
        </Text>
        <Text style={[type.body, { color: palette.accent }]}>Back</Text>
      </Pressable>
      {title ? (
        <Text accessibilityRole="header" style={[type.headline, { color: palette.ink }]}>
          {title}
        </Text>
      ) : null}
    </View>
  );
}
