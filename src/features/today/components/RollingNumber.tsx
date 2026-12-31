import { Text, View, type TextStyle } from 'react-native';

import { useReducedMotion } from '../../../ui/motion/reducedMotion';
import { timeText } from '../../../ui/theme';
import { DigitColumn } from './DigitColumn';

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
            allowFontScaling={false}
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
