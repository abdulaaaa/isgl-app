import { Group, Path, Rect, LinearGradient, vec } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';

import { useBlendedColor, type ColorPair } from './blend';

type Props = {
  width: number;
  height: number;
  fade: SharedValue<number>;
  background: ColorPair;
  silhouette: ColorPair;
  line: ColorPair;
};

/** Low gentle hills across the bottom. */
export function hillsPath(w: number, h: number): string {
  const base = h * 0.8;
  return (
    `M 0 ${h} L 0 ${base} ` +
    `C ${w * 0.2} ${base - h * 0.05}, ${w * 0.4} ${base + h * 0.01}, ${w * 0.6} ${base - h * 0.02} ` +
    `S ${w * 0.9} ${base - h * 0.04}, ${w} ${base - h * 0.01} L ${w} ${h} Z`
  );
}

/** Faint band of eight-point stars (two overlapping squares) along the horizon. */
export function girihPath(w: number, y: number, size: number): string {
  const step = size * 1.6;
  const segs: string[] = [];
  const r = size / 2;
  for (let cx = step / 2; cx < w; cx += step) {
    const sq = (rot: number) => {
      const pts = [0, 1, 2, 3].map((i) => {
        const a = rot + (i * Math.PI) / 2;
        return `${(cx + Math.cos(a) * r).toFixed(2)} ${(y + Math.sin(a) * r).toFixed(2)}`;
      });
      return `M ${pts[0]} L ${pts[1]} L ${pts[2]} L ${pts[3]} Z`;
    };
    segs.push(sq(Math.PI / 4), sq(0));
  }
  return segs.join(' ');
}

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
