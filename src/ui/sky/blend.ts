import { interpolateColors } from '@shopify/react-native-skia';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';

/** Colour that follows the shared transition progress (0 = from, 1 = to). */
export function useBlendedColor(
  fade: SharedValue<number>,
  from: string,
  to: string,
  suffix = '',
): ColorValue {
  return useDerivedValue(() => interpolateColors(fade.value, [0, 1], [from + suffix, to + suffix]));
}

/** Number that follows the shared transition progress. */
export function useBlendedNumber(
  fade: SharedValue<number>,
  from: number,
  to: number,
): SharedValue<number> {
  return useDerivedValue(() => from + (to - from) * fade.value);
}

/** Animated colour (RGBA components, as returned by Skia's interpolateColors). */
export type ColorValue = SharedValue<number[]>;

/** A colour pair for a layer across a transition. */
export type ColorPair = { from: string; to: string };
