// Everything that needs Skia or Reanimated on the web, as one late chunk. If they were two, what
// they share would land in the first download. The sky is only evaluated once CanvasKit is there,
// so it is required on demand.
export { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';
// eslint-disable-next-line @typescript-eslint/no-require-imports
export const getSky = () => (require('./Sky') as typeof import('./Sky')).Sky;
