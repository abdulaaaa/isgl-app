// Web: Skia's CanvasKit (public/canvaskit.wasm) must load before any Skia view renders,
// so the router entry is required only after it resolves (kept in the same bundle).
import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';

LoadSkiaWeb({ locateFile: (file) => `/${file}` }).then(() => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('expo-router/entry');
});
