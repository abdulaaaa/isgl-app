import { Rect } from '@shopify/react-native-skia';
import { useDerivedValue } from 'react-native-reanimated';

import { lightningAlpha, type LayerProps } from './particles';

export function Lightning({
  width,
  height,
  clock,
  opacity,
  intensity,
  still = false,
  seed = 3,
  color = '#f4f7ff',
}: LayerProps & { seed?: number; color?: string }) {
  // A faint storm flickers; a heavy one lights the whole sky.
  const strength = Math.min(1, Math.max(0, intensity));
  const flash = useDerivedValue(() => {
    const base = typeof opacity === 'number' ? opacity : opacity.value;
    return lightningAlpha(clock.value, seed) * base * strength;
  });
  if (still || intensity <= 0) return null;
  return <Rect x={0} y={0} width={width} height={height} color={color} opacity={flash} />;
}
