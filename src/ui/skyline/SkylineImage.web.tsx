import { Image } from 'react-native';

/** Web: an ordinary image, so it shows at once and needs no Skia. */
export function SkylineImage({
  svg,
  width,
  height,
}: {
  svg: string;
  width: number;
  height: number;
}) {
  return (
    <Image
      source={{ uri: `data:image/svg+xml,${encodeURIComponent(svg)}` }}
      style={{ width, height }}
    />
  );
}
