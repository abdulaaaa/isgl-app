import { useEffect, useState, type ComponentProps } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { motion } from '../theme';
import type { Sky } from './Sky';
import { importCanvasKit, importSky } from './skyChunks';

type SkyComponent = typeof Sky;

let loaded: SkyComponent | null = null;
let loading: Promise<SkyComponent> | null = null;

/**
 * Fetches CanvasKit and then the Skia sky, once for the whole app. Both imports are dynamic
 * (skyChunks) so that no Skia code is part of the first download, and Sky is only evaluated once
 * CanvasKit is there. A failed load is forgotten, so the next sky to mount tries again.
 */
function loadSky(): Promise<SkyComponent> {
  loading ??= (async () => {
    const { LoadSkiaWeb } = await importCanvasKit();
    await LoadSkiaWeb({ locateFile: (file) => `/${file}` });
    loaded = (await importSky()).Sky;
    return loaded;
  })().catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}

/** For tests: start again as if nothing had been loaded. */
export function forgetSky() {
  loaded = null;
  loading = null;
}

/** The sky on web: its colours as a CSS gradient at once, the Skia sky faded in when ready. */
export function LazySky(props: ComponentProps<SkyComponent>) {
  const { palette, width, height } = props;
  const reduced = useReducedMotion();
  const [Skia, setSkia] = useState(() => loaded);
  const opacity = useSharedValue(loaded || reduced ? 1 : 0);

  useEffect(() => {
    if (Skia) {
      if (opacity.value !== 1) {
        opacity.value = withTiming(1, { duration: motion.duration.slow });
      }
      return;
    }
    let mounted = true;
    let timer: ReturnType<typeof setTimeout>;
    // A frame and then a timeout: the gradient has been painted before the download starts.
    const frame = requestAnimationFrame(() => {
      timer = setTimeout(() => {
        loadSky().then(
          (sky) => mounted && setSkia(() => sky),
          () => {}, // The gradient stays.
        );
      }, 0);
    });
    return () => {
      mounted = false;
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [Skia, opacity]);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));

  // A CSS property that react-native-web passes through; React Native's types don't list it.
  const gradient = {
    backgroundImage: `linear-gradient(${palette.skyTop}, ${palette.skyBottom})`,
  } as ViewStyle;

  return (
    <View testID="sky-gradient" style={[StyleSheet.absoluteFill, { width, height }, gradient]}>
      {Skia ? (
        <Animated.View style={fade}>
          <Skia {...props} />
        </Animated.View>
      ) : null}
    </View>
  );
}
