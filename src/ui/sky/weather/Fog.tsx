import { Blur, Group, Oval } from '@shopify/react-native-skia';
import { useDerivedValue } from 'react-native-reanimated';

import { FOG_BANDS, FOG_COLOR, fogX } from '../shapes';
import { STILL_CLOCK, type LayerProps } from './particles';

function Band({
  b,
  width,
  height,
  clock,
  still,
  color,
}: {
  b: (typeof FOG_BANDS)[number];
  width: number;
  height: number;
  clock: LayerProps['clock'];
  still: boolean;
  color: string;
}) {
  const transform = useDerivedValue(() => {
    return [{ translateX: fogX(b, still ? STILL_CLOCK : clock.value, width) }];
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
  color = FOG_COLOR,
}: LayerProps & { color?: string }) {
  if (intensity <= 0) return null;
  return (
    <Group opacity={opacity}>
      <Group opacity={Math.min(1, intensity)}>
        {FOG_BANDS.map((b, i) => (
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
