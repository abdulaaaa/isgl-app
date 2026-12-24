import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from './theme';

type Props = {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Stronger fill, for the highlighted card. */
  strong?: boolean;
  radius?: number;
  testID?: string;
};

/** Native Liquid Glass when the build and OS support it. */
export function nativeGlassAvailable(): boolean {
  if (Platform.OS !== 'ios') return false;
  try {
    return isLiquidGlassAvailable();
  } catch {
    return false;
  }
}

// Web gets a real backdrop blur; react-native-web passes this style through.
const webBlur =
  Platform.OS === 'web' ? ({ backdropFilter: 'blur(24px) saturate(160%)' } as ViewStyle) : null;

/**
 * Frosted card over the sky. iOS 26+ uses the system glass. Everywhere else it is a translucent
 * fill with a light hairline edge, whose contrast is checked in __tests__/contrast.test.ts.
 */
export function Glass({ children, style, strong = false, radius, testID }: Props) {
  const { palette, tokens } = useTheme();
  const r = radius ?? tokens.radii.lg;
  if (nativeGlassAvailable()) {
    return (
      <GlassView
        testID={testID}
        glassEffectStyle="regular"
        tintColor={strong ? palette.glassStrong : undefined}
        style={[{ borderRadius: r, overflow: 'hidden' }, style]}
      >
        {children}
      </GlassView>
    );
  }
  return (
    <View
      testID={testID}
      style={[
        {
          borderRadius: r,
          overflow: 'hidden',
          backgroundColor: strong ? palette.glassStrong : palette.glass,
          borderWidth: tokens.hairline,
          borderColor: palette.glassBorder,
        },
        webBlur,
        style,
      ]}
    >
      {children}
    </View>
  );
}
