import { Circle, Group } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';

import { seededStars, type Star } from './geometry';

const STAR_COUNT = 40;
const STAR_SEED = 1437;

function TwinklingStar({
  star,
  clock,
  color,
}: {
  star: Star;
  clock: SharedValue<number>;
  color: string;
}) {
  const opacity = useDerivedValue(
    () =>
      star.base * (0.65 + 0.35 * Math.sin(2 * Math.PI * (clock.value * star.cycles + star.offset))),
  );
  return <Circle cx={star.x} cy={star.y} r={star.r} color={color} opacity={opacity} />;
}

type Props = {
  width: number;
  height: number;
  /** 0 (hidden) to 1 (full night). */
  level: number;
  color: string;
  clock: SharedValue<number>;
};

export function Stars({ width, height, level, color, clock }: Props) {
  const stars = useMemo(() => seededStars(STAR_COUNT, STAR_SEED, width, height), [width, height]);
  if (level <= 0) return null;
  return (
    <Group opacity={level}>
      {stars.map((s, i) => (
        <TwinklingStar key={i} star={s} clock={clock} color={color} />
      ))}
    </Group>
  );
}
