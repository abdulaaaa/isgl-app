import { Circle, Group, interpolateColors, RadialGradient, vec } from '@shopify/react-native-skia';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';

import { useBlendedColor, useBlendedNumber, type ColorPair } from './blend';

type Props = {
  x: number;
  y: number;
  radius: number;
  fade: SharedValue<number>;
  /** 1 if visible, else 0, before and after the transition. */
  visible: { from: number; to: number };
  /** 6-digit hex pair, so alpha suffixes can be appended for the glow. */
  color: ColorPair;
};

export function Sun({ x, y, radius, fade, visible, color }: Props) {
  const glowR = radius * 2.8;
  const opacity = useBlendedNumber(fade, visible.from, visible.to);
  const c = useBlendedColor(fade, color.from, color.to);
  const glow = useDerivedValue(() => [
    interpolateColors(fade.value, [0, 1], [`${color.from}55`, `${color.to}55`]),
    interpolateColors(fade.value, [0, 1], [`${color.from}00`, `${color.to}00`]),
  ]);
  return (
    <Group opacity={opacity}>
      <Circle cx={x} cy={y} r={glowR}>
        <RadialGradient c={vec(x, y)} r={glowR} colors={glow} />
      </Circle>
      <Circle
        cx={x}
        cy={y}
        r={radius * 1.9}
        style="stroke"
        strokeWidth={1}
        color={c}
        opacity={0.2}
      />
      <Circle
        cx={x}
        cy={y}
        r={radius * 1.4}
        style="stroke"
        strokeWidth={1}
        color={c}
        opacity={0.3}
      />
      <Circle cx={x} cy={y} r={radius} color={c} opacity={0.85} />
    </Group>
  );
}
