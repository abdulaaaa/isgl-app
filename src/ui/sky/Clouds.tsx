import { Blur, Group, Oval } from '@shopify/react-native-skia';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';

import { useBlendedColor, useBlendedNumber, type ColorPair, type ColorValue } from './blend';

type Props = {
  width: number;
  height: number;
  fade: SharedValue<number>;
  level: { from: number; to: number };
  color: ColorPair;
  clock: SharedValue<number>;
};

const CLOUDS = [
  { x: 0.1, y: 0.28, w: 0.42, h: 0.1, o: 0.5 },
  { x: 0.55, y: 0.18, w: 0.34, h: 0.08, o: 0.4 },
  { x: 0.8, y: 0.4, w: 0.38, h: 0.09, o: 0.35 },
] as const;

function Cloud({
  c,
  width,
  height,
  color,
  clock,
}: { c: (typeof CLOUDS)[number]; color: ColorValue } & Omit<Props, 'color'>) {
  // One full pass of the clock moves the cloud one canvas-width plus its own width,
  // wrapping seamlessly.
  const span = width * (1 + c.w);
  const transform = useDerivedValue(() => [
    { translateX: ((((c.x * width + clock.value * span) % span) + span) % span) - c.w * width },
  ]);
  return (
    <Group transform={transform} opacity={c.o}>
      <Oval x={0} y={c.y * height} width={c.w * width} height={c.h * height} color={color}>
        <Blur blur={10} />
      </Oval>
    </Group>
  );
}

export function Clouds(props: Props) {
  const opacity = useBlendedNumber(props.fade, props.level.from, props.level.to);
  const color = useBlendedColor(props.fade, props.color.from, props.color.to);
  if (props.level.from <= 0 && props.level.to <= 0) return null;
  return (
    <Group opacity={opacity}>
      {CLOUDS.map((c, i) => (
        <Cloud
          key={i}
          c={c}
          width={props.width}
          height={props.height}
          fade={props.fade}
          level={props.level}
          color={color}
          clock={props.clock}
        />
      ))}
    </Group>
  );
}
