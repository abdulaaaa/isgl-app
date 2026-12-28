import { Group, Path, Rect, LinearGradient, vec } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';

import { useBlendedColor, type ColorPair } from './blend';
import { girihPath, hillsPath } from './shapes';

type Props = {
  width: number;
  height: number;
  fade: SharedValue<number>;
  background: ColorPair;
  silhouette: ColorPair;
  line: ColorPair;
};

export function Horizon({ width, height, fade, background, silhouette, line }: Props) {
  const bg = useBlendedColor(fade, background.from, background.to);
  const bgClear = useBlendedColor(fade, background.from, background.to, '00');
  const sil = useBlendedColor(fade, silhouette.from, silhouette.to);
  const lineColor = useBlendedColor(fade, line.from, line.to);
  const gradient = useDerivedValue(() => [bgClear.value, bg.value]);
  const hills = useMemo(() => hillsPath(width, height), [width, height]);
  const girih = useMemo(() => girihPath(width, height * 0.8 + 10, 10), [width, height]);
  return (
    <Group>
      {/* fade the sky into the content below */}
      <Rect x={0} y={height * 0.55} width={width} height={height * 0.45}>
        <LinearGradient start={vec(0, height * 0.55)} end={vec(0, height)} colors={gradient} />
      </Rect>
      <Path path={girih} style="stroke" strokeWidth={0.75} color={lineColor} opacity={0.06} />
      <Path path={hills} color={bg} />
      <Path path={hills} style="stroke" strokeWidth={1} color={sil} opacity={0.1} />
    </Group>
  );
}
