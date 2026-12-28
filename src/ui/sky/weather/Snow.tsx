import { Group, Path } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { useDerivedValue } from 'react-native-reanimated';

import { snowBuckets } from '../shapes';
import {
  particleCount,
  particlePosition,
  STILL_CLOCK,
  type LayerProps,
  type Particle,
} from './particles';

function Bucket({
  flakes,
  width,
  height,
  clock,
  still,
  stroke,
  color,
}: {
  flakes: Particle[];
  width: number;
  height: number;
  clock: LayerProps['clock'];
  still: boolean;
  stroke: number;
  color: string;
}) {
  const path = useDerivedValue(() => {
    const c = still ? STILL_CLOCK : clock.value;
    let d = '';
    for (const p of flakes) {
      const { x, y } = particlePosition(p, 'snow', c, width, height);
      d += `M${x.toFixed(1)} ${y.toFixed(1)}l0 0.01`;
    }
    return d;
  });
  return <Path path={path} style="stroke" strokeWidth={stroke} strokeCap="round" color={color} />;
}

export function Snow({
  width,
  height,
  clock,
  opacity,
  intensity,
  still = false,
  color = '#ffffff',
}: LayerProps & { color?: string }) {
  const count = particleCount('snow', intensity);
  const buckets = useMemo(() => snowBuckets(count), [count]);
  if (count === 0) return null;
  return (
    <Group opacity={opacity}>
      {buckets.map((b, i) => (
        <Bucket
          key={i}
          flakes={b.flakes}
          width={width}
          height={height}
          clock={clock}
          still={still}
          stroke={b.stroke}
          color={color}
        />
      ))}
    </Group>
  );
}
