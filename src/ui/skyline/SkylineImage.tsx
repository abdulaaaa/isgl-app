import { Canvas, ImageSVG, Skia } from '@shopify/react-native-skia';
import { useMemo } from 'react';

/** Phone apps: Skia is already there for the sky, and draws the SVG once. */
export function SkylineImage({
  svg,
  width,
  height,
}: {
  svg: string;
  width: number;
  height: number;
}) {
  const picture = useMemo(() => Skia.SVG.MakeFromString(svg), [svg]);
  if (!picture) return null;
  return (
    <Canvas style={{ width, height }}>
      <ImageSVG svg={picture} x={0} y={0} width={width} height={height} />
    </Canvas>
  );
}
