import { useEffect, useState, type ComponentProps } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { useReducedMotion } from '../motion/reducedMotion';
import { motion } from '../theme';
import type { Sky } from './Sky';
import { importSkia } from './skyChunks';

type SkyComponent = typeof Sky;

let loaded: SkyComponent | null = null;
let loading: Promise<SkyComponent> | null = null;

/**
 * Fetches the Skia sky and then CanvasKit, once for the whole app. The import is dynamic
 * (skyChunks) so that no Skia code is part of the first download, and Sky is only evaluated once
 * CanvasKit is there. A failed load is forgotten, so the next sky to mount tries again.
 */
function loadSky(): Promise<SkyComponent> {
  loading ??= (async () => {
    const { LoadSkiaWeb, getSky } = await importSkia();
    await LoadSkiaWeb({ locateFile: (file) => `/${file}` });
    loaded = getSky();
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
  // Only a sky that arrives after the gradient was shown fades in.
  const [late] = useState(() => loaded === null);

  useEffect(() => {
    if (Skia) return;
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
  }, [Skia]);

  // A CSS property that react-native-web passes through; React Native's types don't list it.
  const gradient = {
    backgroundImage: `linear-gradient(${palette.skyTop}, ${palette.skyBottom})`,
  } as ViewStyle;

  return (
    <View testID="sky-gradient" style={[StyleSheet.absoluteFill, { width, height }, gradient]}>
      {Skia ? (
        <View testID="sky-skia" style={late && !reduced ? styles.fadeIn : null}>
          <Skia {...props} />
        </View>
      ) : null}
    </View>
  );
}

// react-native-web turns keyframes into CSS only inside StyleSheet.create.
const styles = StyleSheet.create({
  fadeIn: {
    animationKeyframes: { from: { opacity: 0 }, to: { opacity: 1 } },
    animationDuration: `${motion.duration.slow}ms`,
    animationTimingFunction: 'ease-out',
  } as ViewStyle,
});
