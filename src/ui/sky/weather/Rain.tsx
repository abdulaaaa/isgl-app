import { Group, Path } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { useDerivedValue } from 'react-native-reanimated';

import { rainDrops } from '../shapes';
import {
  particleCount,
  particlePosition,
  RAIN_SLANT,
  STILL_CLOCK,
  type LayerProps,
} from './particles';

export function Rain({
  width,
  height,
  clock,
  opacity,
  intensity,
  still = false,
  color,
}: LayerProps & { color: string }) {
  const count = particleCount('rain', intensity);
  const drops = useMemo(() => rainDrops(count), [count]);
  const path = useDerivedValue(() => {
    const c = still ? STILL_CLOCK : clock.value;
    let d = '';
    for (const p of drops) {
      const { x, y } = particlePosition(p, 'rain', c, width, height);
      d += `M${x.toFixed(1)} ${y.toFixed(1)}l${(p.size * RAIN_SLANT * 3).toFixed(1)} ${p.size.toFixed(1)}`;
    }
    return d;
  });
  if (count === 0) return null;
  return (
    <Group opacity={opacity}>
      <Path
        path={path}
        style="stroke"
        strokeWidth={1.1}
        strokeCap="round"
        color={color}
        opacity={0.6}
      />
    </Group>
  );
}
