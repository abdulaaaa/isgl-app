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

// Sized to be read at arm's length without glasses.
export const type = {
  /** The live countdown. */
  numeral: {
    fontFamily: fontFamily.semibold,
    fontSize: 60,
    lineHeight: 68,
    letterSpacing: -1,
  },
  display: { fontFamily: fontFamily.semibold, fontSize: 36, lineHeight: 42, letterSpacing: -0.6 },
  title: { fontFamily: fontFamily.semibold, fontSize: 28, lineHeight: 34, letterSpacing: -0.4 },
  headline: { fontFamily: fontFamily.semibold, fontSize: 22, lineHeight: 28 },
  body: { fontFamily: fontFamily.regular, fontSize: 19, lineHeight: 26 },
  callout: { fontFamily: fontFamily.medium, fontSize: 17, lineHeight: 23 },
  caption: { fontFamily: fontFamily.medium, fontSize: 15, lineHeight: 20 },
  /** Arabic prayer names; the system font renders Arabic script. */
  arabic: { fontSize: 17, lineHeight: 24, writingDirection: 'rtl' },
  /** The heading over a group. */
  overline: { fontFamily: fontFamily.semibold, fontSize: 17, lineHeight: 22 },
} satisfies Record<string, TextStyle>;

export type TextSize = 'normal' | 'large';

/** How much bigger "Larger" is, on top of the phone's own text size. */
const LARGE = 1.18;

export function typeFor(size: TextSize): TypeScale {
  if (size === 'normal') return type;
  return Object.fromEntries(
    Object.entries(type).map(([name, style]) => [
      name,
      {
        ...style,
        fontSize: Math.round(style.fontSize * LARGE),
        lineHeight: Math.round(style.lineHeight * LARGE),
      },
    ]),
  ) as TypeScale;
}

/** Merge with any style that renders a clock time so digits align. */
export const timeText = { fontVariant: ['tabular-nums'] } satisfies TextStyle;

export type TypeScale = typeof type;
