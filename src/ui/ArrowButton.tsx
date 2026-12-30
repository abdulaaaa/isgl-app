import { View } from 'react-native';

import { Icon } from './Icon';
import { Press } from './motion/Press';
import { tokens, useTheme } from './theme';

const SIZE = 48;

/** A round button to the previous or next day, month or page. */
export function ArrowButton({
  to,
  label,
  onPress,
  disabled = false,
}: {
  to: 'left' | 'right';
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { palette } = useTheme();
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      sink={0.88}
      style={{
        width: SIZE,
        height: SIZE,
        borderRadius: SIZE / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: palette.glassStrong,
        borderWidth: tokens.hairline,
        borderColor: palette.glassBorder,
        opacity: disabled ? 0.35 : 1,
      }}
    >
      <View style={{ transform: [{ rotate: to === 'left' ? '180deg' : '0deg' }] }}>
        <Icon name="chevron" size={28} color={palette.ink} />
      </View>
    </Press>
  );
}
