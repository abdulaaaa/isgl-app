import type { TextStyle } from 'react-native';

export { fontMap } from './fonts';

export const fontFamily = {
  extralight: 'PlusJakartaSans_200ExtraLight',
  light: 'PlusJakartaSans_300Light',
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
} as const;

/** Only for dense table cells; everywhere else Dynamic Type scales freely. */
export const maxFontSizeMultiplier = 1.6;

export const type = {
  /** The big live countdown. Thin, wide numerals over the sky. */
  numeral: { fontFamily: fontFamily.extralight, fontSize: 76, lineHeight: 84, letterSpacing: -2 },
  /** Secondary large numbers (dial centre, Jumu'ah time). */
  numeralSmall: { fontFamily: fontFamily.light, fontSize: 34, lineHeight: 40, letterSpacing: -0.5 },
  display: { fontFamily: fontFamily.semibold, fontSize: 40, lineHeight: 44, letterSpacing: -0.8 },
  title: { fontFamily: fontFamily.semibold, fontSize: 28, lineHeight: 34, letterSpacing: -0.4 },
  headline: { fontFamily: fontFamily.semibold, fontSize: 20, lineHeight: 26 },
  body: { fontFamily: fontFamily.regular, fontSize: 17, lineHeight: 24 },
  callout: { fontFamily: fontFamily.medium, fontSize: 15, lineHeight: 20 },
  caption: { fontFamily: fontFamily.medium, fontSize: 13, lineHeight: 18 },
  /** Arabic prayer names; the system font renders Arabic script. */
  arabic: { fontSize: 15, lineHeight: 22, writingDirection: 'rtl' },
  overline: {
    fontFamily: fontFamily.semibold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
} satisfies Record<string, TextStyle>;

/** Merge with any style that renders a clock time so digits align. */
export const timeText = { fontVariant: ['tabular-nums'] } satisfies TextStyle;

export type TypeScale = typeof type;
