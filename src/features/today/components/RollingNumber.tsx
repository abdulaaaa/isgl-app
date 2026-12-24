import { useEffect } from 'react';
import { Text, View, type TextStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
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
export function numeralOffset(n: number, v: number): number {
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

function DigitColumn({
  digit,
  height,
  style,
}: {
  digit: number;
  height: number;
  style: TextStyle;
}) {
  const value = useSharedValue(digit);
  useEffect(() => {
    // Retargets from the current value and velocity, never restarts.
    value.value = withSpring(digit, SPRING);
  }, [digit, value]);
  return (
    <View style={{ height, overflow: 'hidden' }}>
      {/* Invisible current digit sizes the column (tabular numerals keep the width fixed). */}
      <Text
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

type Props = {
  text: string;
  /** Style for digits. */
  style: TextStyle;
  /** Style for everything that isn't a digit (units like "h", "m", spaces). */
  unitStyle?: TextStyle;
  testID?: string;
};

/**
 * A number whose digits roll to their new values. Characters other than digits are drawn
 * statically with `unitStyle`, so "1h 17m 00s" rolls only the digits that change.
 */
export function RollingNumber({ text, style, unitStyle, testID }: Props) {
  const reduced = useReducedMotion();
  const height = (style.lineHeight ?? (style.fontSize ?? 17) * 1.2) as number;
  // Right-aligned keys keep each place value's column stable as the string shortens.
  const chars = text.split('');
  return (
    <View
      testID={testID}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{ flexDirection: 'row', alignItems: 'flex-end' }}
    >
      {chars.map((ch, i) => {
        const key = `${chars.length - i}`;
        if (/\d/.test(ch) && !reduced) {
          return <DigitColumn key={key} digit={Number(ch)} height={height} style={style} />;
        }
        const isDigit = /\d/.test(ch);
        return (
          <Text
            key={key}
            testID="rn-char"
            style={[isDigit ? style : (unitStyle ?? style), timeText]}
          >
            {ch}
          </Text>
        );
      })}
    </View>
  );
}
