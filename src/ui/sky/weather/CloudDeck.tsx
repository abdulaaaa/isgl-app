import { Blur, Group, Oval } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { useDerivedValue } from 'react-native-reanimated';

import { cloudX, makeClouds, type Puff } from '../shapes';
import { STILL_CLOCK, type LayerProps } from './particles';

function Cloud({
  c,
  width,
  height,
  clock,
  still,
  color,
}: {
  c: Puff;
  width: number;
  height: number;
  clock: LayerProps['clock'];
  still: boolean;
  color: string;
}) {
  const transform = useDerivedValue(() => {
    return [{ translateX: cloudX(c, still ? STILL_CLOCK : clock.value, width) }];
  });
  const w = c.w * width;
  const h = c.h * height;
  const y = c.y * height;
  return (
    <Group transform={transform} opacity={c.o}>
      <Group>
        <Oval x={0} y={y} width={w} height={h} color={color} />
        <Oval x={w * 0.2} y={y - h * 0.5} width={w * 0.5} height={h} color={color} />
        <Oval x={w * 0.45} y={y - h * 0.25} width={w * 0.45} height={h * 0.9} color={color} />
        <Blur blur={12} />
      </Group>
    </Group>
  );
}

export function CloudDeck({
  width,
  height,
  clock,
  opacity,
  intensity,
  still = false,
  cover,
  tone,
}: LayerProps & { cover: number; tone: string }) {
  const clouds = useMemo(() => makeClouds(cover), [cover]);
  if (intensity <= 0 || clouds.length === 0) return null;
  return (
    <Group opacity={opacity}>
      {clouds.map((c, i) => (
        <Cloud
          key={i}
          c={c}
          width={width}
          height={height}
          clock={clock}
          still={still}
          color={tone}
        />
      ))}
    </Group>
  );
}
