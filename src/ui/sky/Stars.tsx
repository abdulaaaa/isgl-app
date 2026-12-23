import { Circle, Group } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';

import { useBlendedColor, useBlendedNumber, type ColorPair, type ColorValue } from './blend';
import { seededStars, type Star } from './geometry';

const STAR_COUNT = 40;
const STAR_SEED = 1437;

/** Stars twinkle in a few groups so only this many opacity values update per tick. */
export const STAR_TWINKLE_GROUPS = 4;
const GROUP_CYCLES = [17, 23, 29, 31];
const GROUP_OFFSETS = [0, 0.27, 0.51, 0.78];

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
  const cycles = GROUP_CYCLES[group] ?? 20;
  const offset = GROUP_OFFSETS[group] ?? 0;
  const opacity = useDerivedValue(
    () => 0.65 + 0.35 * Math.sin(2 * Math.PI * (clock.value * cycles + offset)),
  );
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
  const stars = useMemo(() => seededStars(STAR_COUNT, STAR_SEED, width, height), [width, height]);
  const groups = useMemo(
    () =>
      Array.from({ length: STAR_TWINKLE_GROUPS }, (_, g) =>
        stars.filter((_s, i) => i % STAR_TWINKLE_GROUPS === g),
      ),
    [stars],
  );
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
