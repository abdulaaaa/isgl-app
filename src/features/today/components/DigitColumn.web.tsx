import { useState } from 'react';
import { StyleSheet, Text, View, type TextStyle } from 'react-native';

import { timeText } from '../../../ui/theme';
import type { DigitColumnProps } from './DigitColumn';

/** Whether `to` rolls in from below: the short way round, and from above when both are equal. */
export function rollsUp(from: number, to: number): boolean {
  return (to - from + 10) % 10 < 5;
}

/**
 * Two numerals moved by CSS, the old one out and the new one in. The countdown changes every
 * second, and the browser can run this without any script.
 */
export function DigitColumn({ digit, height, style }: DigitColumnProps) {
  const [shown, setShown] = useState<{ digit: number; previous: number | null }>({
    digit,
    previous: null,
  });
  if (shown.digit !== digit) setShown({ digit, previous: shown.digit });
  const { previous } = shown;
  const up = previous !== null && rollsUp(previous, digit);
  return (
    <View style={{ height, overflow: 'hidden' }}>
      <Text
        allowFontScaling={false}
        key={`in-${digit}`}
        testID="rn-char"
        style={[style, timeText, previous === null ? null : up ? styles.inUp : styles.inDown]}
      >
        {digit}
      </Text>
      {previous === null ? null : (
        <Text
          allowFontScaling={false}
          key={`out-${previous}`}
          testID="rn-old"
          style={[style, timeText, styles.old, up ? styles.outUp : styles.outDown]}
        >
          {previous}
        </Text>
      )}
    </View>
  );
}

// CSS that react-native-web understands inside StyleSheet.create; React Native's types don't.
const roll = (from: string, to: string) =>
  ({
    animationKeyframes: {
      // Plain CSS: react-native-web drops the [{ translateY }] form inside keyframes.
      from: { transform: `translateY(${from})` },
      to: { transform: `translateY(${to})` },
    },
    animationDuration: '220ms',
    animationTimingFunction: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
    animationFillMode: 'both',
  }) as TextStyle;

const styles = StyleSheet.create({
  old: { position: 'absolute', left: 0, right: 0, textAlign: 'center' },
  inUp: roll('100%', '0%'),
  outUp: roll('0%', '-100%'),
  inDown: roll('-100%', '0%'),
  outDown: roll('0%', '100%'),
});
