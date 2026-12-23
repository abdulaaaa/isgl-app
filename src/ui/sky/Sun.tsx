import { Circle, Group, RadialGradient, vec } from '@shopify/react-native-skia';

type Props = {
  x: number;
  y: number;
  radius: number;
  /** 6-digit hex, so an alpha suffix can be appended for the glow. */
  color: string;
};

export function Sun({ x, y, radius, color }: Props) {
  const glowR = radius * 2.8;
  return (
    <Group>
      <Circle cx={x} cy={y} r={glowR}>
        <RadialGradient c={vec(x, y)} r={glowR} colors={[`${color}55`, `${color}00`]} />
      </Circle>
      <Circle
        cx={x}
        cy={y}
        r={radius * 1.9}
        style="stroke"
        strokeWidth={1}
        color={color}
        opacity={0.2}
      />
      <Circle
        cx={x}
        cy={y}
        r={radius * 1.4}
        style="stroke"
        strokeWidth={1}
        color={color}
        opacity={0.3}
      />
      <Circle cx={x} cy={y} r={radius} color={color} opacity={0.85} />
    </Group>
  );
}
