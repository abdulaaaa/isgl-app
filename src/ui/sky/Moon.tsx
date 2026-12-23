import { Circle, Group, Path } from '@shopify/react-native-skia';
import type { SharedValue } from 'react-native-reanimated';

import { useBlendedColor, useBlendedNumber, type ColorPair } from './blend';
import { moonTerminator } from './geometry';

type Props = {
  x: number;
  y: number;
  radius: number;
  illumination: number;
  waxing: boolean;
  fade: SharedValue<number>;
  visible: { from: number; to: number };
  color: ColorPair;
};

/** Astronomical moon: dim disc plus the lit region drawn from the terminator. */
export function Moon({ x, y, radius, illumination, waxing, fade, visible, color }: Props) {
  const shape = moonTerminator(illumination, waxing, radius);
  const opacity = useBlendedNumber(fade, visible.from, visible.to);
  const c = useBlendedColor(fade, color.from, color.to);
  return (
    <Group opacity={opacity}>
      <Group transform={[{ translateX: x }, { translateY: y }]}>
        <Circle cx={0} cy={0} r={radius * 2} color={c} opacity={0.06} />
        <Circle cx={0} cy={0} r={radius} color={c} opacity={0.12} />
        {shape.path ? <Path path={shape.path} color={c} opacity={0.92} /> : null}
      </Group>
    </Group>
  );
}
