import { useEffect } from 'react';
import { Text, View, type TextStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';

import { timeText } from '../../../ui/theme';

// Screenrove motion "motion-primitives-sliding-number": a light, near-critical spring
// (damping ratio ~0.98) so each digit lands without a bounce.
const SPRING = { stiffness: 280, damping: 18, mass: 0.3 };
const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Where numeral `n` sits in a column showing value `v`: the next five below, the previous four above. */
function numeralOffset(n: number, v: number): number {
  'worklet';
  let o = (((10 + n - v) % 10) + 10) % 10;
  if (o > 5) o -= 10;
  return o;
}

function Numeral({
  n,
  value,
  height,
  style,
}: {
  n: number;
  value: SharedValue<number>;
  height: number;
  style: TextStyle;
}) {
  const animated = useAnimatedStyle(() => ({
    transform: [{ translateY: numeralOffset(n, value.value) * height }],
  }));
  return (
    <Animated.Text
      allowFontScaling={false}
      importantForAccessibility="no"
      style={[
        style,
        timeText,
        { position: 'absolute', left: 0, right: 0, textAlign: 'center' },
        animated,
      ]}
    >
      {n}
    </Animated.Text>
  );
}

export type DigitColumnProps = { digit: number; height: number; style: TextStyle };

/** One digit that rolls to its new value. DigitColumn.web.tsx does the same with CSS. */
export function DigitColumn({ digit, height, style }: DigitColumnProps) {
  const value = useSharedValue(digit);
  useEffect(() => {
    // Retargets from the current value and velocity, never restarts.
    value.value = withSpring(digit, SPRING);
  }, [digit, value]);
  return (
    <View style={{ height, overflow: 'hidden' }}>
      {/* Invisible current digit sizes the column (tabular numerals keep the width fixed). */}
      <Text
        allowFontScaling={false}
        testID="rn-char"
        importantForAccessibility="no"
        style={[style, timeText, { opacity: 0 }]}
      >
        {digit}
      </Text>
      {DIGITS.map((n) => (
        <Numeral key={n} n={n} value={value} height={height} style={style} />
      ))}
    </View>
  );
}
