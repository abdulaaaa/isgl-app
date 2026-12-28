import { Circle, Group } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';

import { useBlendedColor, useBlendedNumber, type ColorPair, type ColorValue } from './blend';
import type { Star } from './geometry';
import { starGroups, twinkle } from './shapes';

function TwinkleGroup({
  stars,
  group,
  clock,
  color,
}: {
  stars: Star[];
  group: number;
  clock: SharedValue<number>;
  color: ColorValue;
}) {
  const opacity = useDerivedValue(() => twinkle(group, clock.value));
  return (
    <Group opacity={opacity}>
      {stars.map((s, i) => (
        <Circle key={i} cx={s.x} cy={s.y} r={s.r} color={color} opacity={s.base} />
      ))}
    </Group>
  );
}

type Props = {
  width: number;
  height: number;
  fade: SharedValue<number>;
  level: { from: number; to: number };
  color: ColorPair;
  clock: SharedValue<number>;
};

export function Stars({ width, height, fade, level, color, clock }: Props) {
  const groups = useMemo(() => starGroups(width, height), [width, height]);
  const opacity = useBlendedNumber(fade, level.from, level.to);
  const blended = useBlendedColor(fade, color.from, color.to);
  if (level.from <= 0 && level.to <= 0) return null;
  return (
    <Group opacity={opacity}>
      {groups.map((g, i) => (
        <TwinkleGroup key={i} stars={g} group={i} clock={clock} color={blended} />
      ))}
    </Group>
  );
}
