import { Platform, StyleSheet, type ViewStyle } from 'react-native';

export const spacing = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;

export const radii = { sm: 10, md: 16, lg: 24, xl: 32, pill: 999 } as const;

export const hairline = StyleSheet.hairlineWidth;

export const minTouchTarget = 44;

const shadow = (opacity: number, radius: number, offsetY: number, elevation: number): ViewStyle =>
  Platform.select<ViewStyle>({
    android: { elevation },
    default: {
      shadowColor: '#050A1E',
      shadowOpacity: opacity,
      shadowRadius: radius,
      shadowOffset: { width: 0, height: offsetY },
    },
  }) as ViewStyle;

export const elevation = {
  none: {} as ViewStyle,
  soft: shadow(0.06, 12, 4, 2),
  raised: shadow(0.12, 24, 10, 6),
  glow: shadow(0.22, 32, 12, 8),
};

export const motion = {
  duration: { fast: 150, base: 250, slow: 450, sky: 1200 },
  easing: {
    standard: 'ease-in-out',
    enter: 'ease-out',
    exit: 'ease-in',
    linear: 'linear',
  },
} as const;

export const tokens = { spacing, radii, hairline, minTouchTarget, elevation, motion };
export type Tokens = typeof tokens;
