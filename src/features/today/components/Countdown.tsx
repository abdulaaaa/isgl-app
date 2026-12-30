import { Fragment } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';

import { splitRemaining } from '../../../domain/countdown';
import { MAX_CONTENT_WIDTH } from '../../../ui/tabs';
import { fontFamily, useTheme } from '../../../ui/theme';
import { RollingNumber } from './RollingNumber';

/** Six digits, two colons and the space between them, in widths of the font size. */
const EMS = 4.9;
const MAX_SIZE = 64;

/** The size at which hours, minutes and seconds just fit a card on this screen. */
export function digitSize(windowWidth: number): number {
  const room = Math.min(windowWidth, MAX_CONTENT_WIDTH) - 2 * 16 - 2 * 16;
  return Math.min(MAX_SIZE, Math.floor(room / EMS));
}

/** Hours, minutes and seconds, each named underneath. The hours go once there are none left. */
export function Countdown({ ms }: { ms: number }) {
  const { palette, type } = useTheme();
  const { width } = useWindowDimensions();
  const { h, m, s } = splitRemaining(ms);
  const size = digitSize(width);
  const digit = {
    fontFamily: fontFamily.semibold,
    fontSize: size,
    lineHeight: Math.round(size * 1.12),
    letterSpacing: -1,
    color: palette.ink,
  };
  const two = (n: number) => String(n).padStart(2, '0');
  const parts: [name: string, text: string][] = [
    ['minutes', two(m)],
    ['seconds', two(s)],
  ];
  if (h > 0) parts.unshift([h === 1 ? 'hour' : 'hours', String(h)]);
  return (
    <View
      testID="countdown-time"
      style={{ flexDirection: 'row', justifyContent: 'center', gap: size * 0.08 }}
    >
      {parts.map(([name, text], i) => (
        <Fragment key={name === 'hour' ? 'hours' : name}>
          {i > 0 ? (
            <Text
              testID="rn-char"
              allowFontScaling={false}
              style={[digit, { color: palette.inkMuted }]}
            >
              :
            </Text>
          ) : null}
          <View style={{ alignItems: 'center' }}>
            <RollingNumber text={text} style={digit} />
            <Text
              allowFontScaling={false}
              style={[type.caption, { fontSize: 15, color: palette.inkMuted }]}
            >
              {name}
            </Text>
          </View>
        </Fragment>
      ))}
    </View>
  );
}
