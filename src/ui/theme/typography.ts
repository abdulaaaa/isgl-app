import type { TextStyle } from 'react-native';
// Deep imports avoid the package index, which pulls in expo-font's hook module.
const PlusJakartaSans_200ExtraLight = require('@expo-google-fonts/plus-jakarta-sans/200ExtraLight/PlusJakartaSans_200ExtraLight.ttf');
const PlusJakartaSans_300Light = require('@expo-google-fonts/plus-jakarta-sans/300Light/PlusJakartaSans_300Light.ttf');
const PlusJakartaSans_400Regular = require('@expo-google-fonts/plus-jakarta-sans/400Regular/PlusJakartaSans_400Regular.ttf');
const PlusJakartaSans_500Medium = require('@expo-google-fonts/plus-jakarta-sans/500Medium/PlusJakartaSans_500Medium.ttf');
const PlusJakartaSans_600SemiBold = require('@expo-google-fonts/plus-jakarta-sans/600SemiBold/PlusJakartaSans_600SemiBold.ttf');
const PlusJakartaSans_700Bold = require('@expo-google-fonts/plus-jakarta-sans/700Bold/PlusJakartaSans_700Bold.ttf');

/** Pass to expo-font's useFonts. */
export const fontMap = {
  PlusJakartaSans_200ExtraLight,
  PlusJakartaSans_300Light,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
};

export const fontFamily = {
  extralight: 'PlusJakartaSans_200ExtraLight',
  light: 'PlusJakartaSans_300Light',
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
} as const;

/** Only for dense table cells; everywhere else Dynamic Type scales freely. */
export const maxFontSizeMultiplier = 1.6;

export const type = {
  /** The big live countdown. Thin, wide numerals over the sky. */
  numeral: { fontFamily: fontFamily.extralight, fontSize: 76, lineHeight: 84, letterSpacing: -2 },
  /** Secondary large numbers (dial centre, Jumu'ah time). */
  numeralSmall: { fontFamily: fontFamily.light, fontSize: 34, lineHeight: 40, letterSpacing: -0.5 },
  display: { fontFamily: fontFamily.semibold, fontSize: 40, lineHeight: 44, letterSpacing: -0.8 },
  /** Screen titles on Month, Calendar and Settings. */
  largeTitle: { fontFamily: fontFamily.bold, fontSize: 34, lineHeight: 40, letterSpacing: -0.6 },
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
