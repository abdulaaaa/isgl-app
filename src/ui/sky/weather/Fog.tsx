import { Blur, Group, Oval } from '@shopify/react-native-skia';
import { useDerivedValue } from 'react-native-reanimated';

import { STILL_CLOCK, type LayerProps } from './particles';

const BANDS = [
  { y: 0.52, h: 0.14, cycles: 1, phase: 0, o: 0.5 },
  { y: 0.66, h: 0.16, cycles: 2, phase: 0.33, o: 0.42 },
  { y: 0.8, h: 0.18, cycles: 1, phase: 0.66, o: 0.55 },
] as const;

function Band({
  b,
  width,
  height,
  clock,
  still,
  color,
}: {
  b: (typeof BANDS)[number];
  width: number;
  height: number;
  clock: LayerProps['clock'];
  still: boolean;
  color: string;
}) {
  const transform = useDerivedValue(() => {
    const c = still ? STILL_CLOCK : clock.value;
    return [{ translateX: Math.sin(2 * Math.PI * (c * b.cycles + b.phase)) * width * 0.08 }];
  });
  return (
    <Group transform={transform} opacity={b.o}>
      <Oval
        x={-width * 0.2}
        y={b.y * height}
        width={width * 1.4}
        height={b.h * height}
        color={color}
      >
        <Blur blur={18} />
      </Oval>
    </Group>
  );
}

export function Fog({
  width,
  height,
  clock,
  opacity,
  intensity,
  still = false,
  color = '#e6ebf0',
}: LayerProps & { color?: string }) {
  if (intensity <= 0) return null;
  return (
    <Group opacity={opacity}>
      <Group opacity={Math.min(1, intensity)}>
        {BANDS.map((b, i) => (
          <Band
            key={i}
            b={b}
            width={width}
            height={height}
            clock={clock}
            still={still}
            color={color}
          />
        ))}
      </Group>
    </Group>
  );
}
