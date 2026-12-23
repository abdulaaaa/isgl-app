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

/** Generic masjid: a dome with a finial, a lower hall, and one minaret. Not a real building. */
export function masjidPath(x: number, baseY: number, s: number): string {
  const p = (dx: number, dy: number) => `${x + dx * s} ${baseY + dy * s}`;
  return [
    `M ${p(0, 0)}`,
    `L ${p(0, -14)} L ${p(8, -14)}`,
    // dome
    `C ${p(8, -26)}, ${p(34, -26)}, ${p(34, -14)}`,
    `L ${p(34, -14)} L ${p(42, -14)} L ${p(42, 0)} Z`,
    // finial
    `M ${p(20.6, -21)} L ${p(21, -29)} L ${p(21.4, -21)} Z`,
    // minaret: shaft, balcony, cap
    `M ${p(48, 0)} L ${p(48, -34)} L ${p(46, -34)} L ${p(46, -37)} L ${p(52, -37)} L ${p(52, -34)} L ${p(50, -34)}`,
    `L ${p(50, 0)} Z`,
    `M ${p(47, -37)} L ${p(49, -46)} L ${p(51, -37)} Z`,
  ].join(' ');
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
  const masjid = useMemo(() => masjidPath(width * 0.06, height * 0.8, 1.1), [width, height]);
  return (
    <Group>
      {/* fade the sky into the content below */}
      <Rect x={0} y={height * 0.55} width={width} height={height * 0.45}>
        <LinearGradient start={vec(0, height * 0.55)} end={vec(0, height)} colors={gradient} />
      </Rect>
      <Path path={girih} style="stroke" strokeWidth={0.75} color={lineColor} opacity={0.06} />
      <Path path={masjid} color={sil} opacity={0.16} />
      <Path path={hills} color={bg} />
      <Path path={hills} style="stroke" strokeWidth={1} color={sil} opacity={0.1} />
    </Group>
  );
}
