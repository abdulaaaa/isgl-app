import { Circle, Group, Path } from '@shopify/react-native-skia';

import { moonTerminator } from './geometry';

type Props = {
  x: number;
  y: number;
  radius: number;
  illumination: number;
  waxing: boolean;
  color: string;
};

/** Astronomical moon: dim disc plus the lit region drawn from the terminator. */
export function Moon({ x, y, radius, illumination, waxing, color }: Props) {
  const shape = moonTerminator(illumination, waxing, radius);
  return (
    <Group transform={[{ translateX: x }, { translateY: y }]}>
      <Circle cx={0} cy={0} r={radius * 2} color={color} opacity={0.06} />
      <Circle cx={0} cy={0} r={radius} color={color} opacity={0.12} />
      {shape.path ? <Path path={shape.path} color={color} opacity={0.92} /> : null}
    </Group>
  );
}
