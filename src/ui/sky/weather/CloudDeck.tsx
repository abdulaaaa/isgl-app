import { Blur, Group, Oval } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { useDerivedValue } from 'react-native-reanimated';

import { mulberry32, STILL_CLOCK, type LayerProps } from './particles';

type Puff = { x: number; y: number; w: number; h: number; o: number; cycles: number };

/** More cover gives more clouds, each bigger and sitting lower. */
export function makeClouds(cover: number, seed = 21): Puff[] {
  const c = Math.min(1, Math.max(0, cover));
  const n = c <= 0 ? 0 : Math.round(2 + c * 7);
  const rand = mulberry32(seed);
  return Array.from({ length: n }, () => ({
    x: rand(),
    y: 0.05 + rand() * (0.18 + c * 0.22),
    w: 0.3 + rand() * 0.25 + c * 0.2,
    h: 0.07 + rand() * 0.05 + c * 0.05,
    o: 0.35 + rand() * 0.35,
    cycles: 1,
  }));
}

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
  const span = width * (1 + c.w);
  const transform = useDerivedValue(() => {
    const t = still ? STILL_CLOCK : clock.value;
    return [
      { translateX: ((((c.x * width + t * c.cycles * span) % span) + span) % span) - c.w * width },
    ];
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
