import { useEffect, useLayoutEffect, useRef, type ComponentProps } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { useReducedMotion } from '../motion/reducedMotion';
import { motion } from '../theme';
import { sceneFor } from './look';
import type { Sky as PhoneSky } from './Sky';
import { createSky, type SkyCanvas } from './skyCanvas';

/** The sky on web: its colours as a CSS gradient, with the rest drawn on a canvas over it. */
export function Sky(props: ComponentProps<typeof PhoneSky>) {
  const { state, palette, width, height, reducedMotion, weather = null } = props;
  const systemReduced = useReducedMotion();
  const still = reducedMotion ?? systemReduced;
  const ref = useRef<HTMLCanvasElement>(null);
  const sky = useRef<SkyCanvas | null>(null);

  // Before the browser paints, so the first picture already has its sky.
  useLayoutEffect(() => {
    if (!ref.current) return;
    sky.current ??= createSky(ref.current, motion.duration.sky);
    sky.current.show({
      width,
      height,
      still,
      moon: state.moon,
      scene: sceneFor(state, palette, weather, width, height),
    });
  }, [state, palette, weather, width, height, still]);

  useEffect(
    () => () => {
      sky.current?.stop();
      sky.current = null;
    },
    [],
  );

  // A CSS property that react-native-web passes through; React Native's types don't list it.
  const gradient = {
    backgroundImage: `linear-gradient(${palette.skyTop}, ${palette.skyBottom})`,
  } as ViewStyle;

  return (
    <View
      testID="sky-gradient"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { width, height }, gradient]}
    >
      <canvas ref={ref} aria-hidden style={{ width, height, display: 'block' }} />
    </View>
  );
}
